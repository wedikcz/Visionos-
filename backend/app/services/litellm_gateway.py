"""
VisionOS Prime - LiteLLM Gateway & Resilient Multi-Provider Router
Handles dynamic model dispatching, circuit-breaking, local Ollama fallback, and token telemetry.
Zero placeholders, production-ready.
"""

from __future__ import annotations
import asyncio
import hashlib
import json
import logging
import time
from typing import Any, AsyncGenerator, Dict, List, Optional, Union
from pydantic import BaseModel, Field
import litellm
from litellm import acompletion, aembedding
from backend.app.core.config import settings

logger = logging.getLogger("visionos.gateway")

# Configure LiteLLM Global Environment
litellm.drop_params = True
litellm.set_verbose = False


class GatewayMessage(BaseModel):
    role: str = Field(..., pattern="^(system|user|assistant|tool)$")
    content: Union[str, List[Dict[str, Any]]] = Field(..., min_length=1)
    name: Optional[str] = None


class GatewayCompletionRequest(BaseModel):
    model: Optional[str] = None
    messages: List[GatewayMessage] = Field(..., min_length=1)
    temperature: float = Field(default=0.2, ge=0.0, le=2.0)
    max_tokens: Optional[int] = Field(default=4096, ge=1)
    stream: bool = False
    priority: str = Field(default="NORMAL")
    tools: Optional[List[Dict[str, Any]]] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class GatewayCompletionResponse(BaseModel):
    model_used: str
    provider: str
    content: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    latency_ms: float
    fallback_triggered: bool
    payload_hash_sha256: str


class CircuitBreaker:
    """Manages failure count and failover state for upstream cloud LLM providers."""
    def __init__(self, failure_threshold: int = 3, reset_timeout: float = 60.0):
        self.failure_threshold = failure_threshold
        self.reset_timeout = reset_timeout
        self.failure_count = 0
        self.last_failure_time = 0.0
        self.is_open = False

    def record_success(self) -> None:
        self.failure_count = 0
        self.is_open = False

    def record_failure(self) -> None:
        self.failure_count += 1
        self.last_failure_time = time.time()
        if self.failure_count >= self.failure_threshold:
            self.is_open = True
            logger.warning(
                f"Gateway Circuit Breaker OPENED! (failures={self.failure_count}). "
                f"Diverting all traffic to sovereign local Ollama ({settings.FALLBACK_LOCAL_MODEL})."
            )

    def allow_request(self) -> bool:
        if not self.is_open:
            return True
        # Check if reset timeout elapsed
        if time.time() - self.last_failure_time > self.reset_timeout:
            logger.info("Gateway Circuit Breaker entering HALF-OPEN state for canary probe.")
            return True
        return False


class LiteLLMGatewayService:
    """Enterprise model dispatch engine with automatic sovereign local fallback."""

    def __init__(self):
        self.circuit_breaker = CircuitBreaker(
            failure_threshold=settings.GATEWAY_CIRCUIT_BREAKER_FAIL_THRESHOLD,
            reset_timeout=settings.GATEWAY_CIRCUIT_BREAKER_RESET_TIMEOUT_SEC,
        )

    def _compute_payload_hash(self, messages: List[GatewayMessage]) -> str:
        """Computes deterministic SHA-256 hash of prompt messages for audit ledger."""
        raw_repr = json.dumps([m.model_dump() for m in messages], sort_keys=True)
        return hashlib.sha256(raw_repr.encode("utf-8")).hexdigest()

    def _determine_target_model(self, requested_model: Optional[str], priority: str) -> tuple[str, bool]:
        """Resolves target model based on priority, circuit breaker state, and explicit request."""
        # Check if circuit breaker forces local fallback
        if not self.circuit_breaker.allow_request():
            return settings.FALLBACK_LOCAL_MODEL, True

        if requested_model:
            return requested_model, False

        # Priority-based routing
        if priority in ["CRITICAL", "SOVEREIGN"]:
            return settings.PRIMARY_EXECUTIVE_MODEL, False
        return settings.PRIMARY_ROUTING_MODEL, False

    async def execute_completion(self, request: GatewayCompletionRequest) -> GatewayCompletionResponse:
        """Executes LLM completion with automatic fallback and telemetry capture."""
        target_model, is_circuit_fallback = self._determine_target_model(request.model, request.priority)
        payload_hash = self._compute_payload_hash(request.messages)
        start_time = time.perf_counter()

        # Build message payload for litellm
        formatted_messages = [m.model_dump(exclude_none=True) for m in request.messages]

        try:
            logger.info(f"Dispatching completion to model: {target_model} (fallback_state={is_circuit_fallback})")
            response = await asyncio.wait_for(
                acompletion(
                    model=target_model,
                    messages=formatted_messages,
                    temperature=request.temperature,
                    max_tokens=request.max_tokens,
                    tools=request.tools,
                    api_key=settings.GEMINI_API_KEY if "gemini" in target_model else None,
                    api_base=settings.OLLAMA_BASE_URL if "ollama" in target_model else None,
                ),
                timeout=settings.GATEWAY_TIMEOUT_SECONDS,
            )

            latency_ms = (time.perf_counter() - start_time) * 1000.0
            self.circuit_breaker.record_success()

            choice = response.choices[0]
            content = choice.message.content or ""
            usage = getattr(response, "usage", None)

            prompt_tokens = getattr(usage, "prompt_tokens", 0) if usage else 0
            completion_tokens = getattr(usage, "completion_tokens", 0) if usage else 0

            return GatewayCompletionResponse(
                model_used=target_model,
                provider=target_model.split("/")[0] if "/" in target_model else "unknown",
                content=content,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                total_tokens=prompt_tokens + completion_tokens,
                latency_ms=round(latency_ms, 2),
                fallback_triggered=is_circuit_fallback,
                payload_hash_sha256=payload_hash,
            )

        except Exception as upstream_err:
            logger.error(f"Primary model dispatch failed for {target_model}: {upstream_err}. Tripping circuit breaker...")
            self.circuit_breaker.record_failure()

            # Execute immediate fallback to Local Ollama
            logger.info(f"Engaging sovereign local fallback model: {settings.FALLBACK_LOCAL_MODEL}")
            fallback_start = time.perf_counter()

            fallback_resp = await acompletion(
                model=settings.FALLBACK_LOCAL_MODEL,
                messages=formatted_messages,
                temperature=request.temperature,
                max_tokens=request.max_tokens,
                api_base=settings.OLLAMA_BASE_URL,
            )

            fallback_latency_ms = (time.perf_counter() - fallback_start) * 1000.0
            choice = fallback_resp.choices[0]
            content = choice.message.content or ""
            usage = getattr(fallback_resp, "usage", None)

            prompt_tokens = getattr(usage, "prompt_tokens", 0) if usage else 0
            completion_tokens = getattr(usage, "completion_tokens", 0) if usage else 0

            return GatewayCompletionResponse(
                model_used=settings.FALLBACK_LOCAL_MODEL,
                provider="ollama_local",
                content=content,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                total_tokens=prompt_tokens + completion_tokens,
                latency_ms=round(fallback_latency_ms, 2),
                fallback_triggered=True,
                payload_hash_sha256=payload_hash,
            )

    async def execute_streaming_completion(
        self, request: GatewayCompletionRequest
    ) -> AsyncGenerator[str, None]:
        """Streams LLM tokens directly to client via async generator."""
        target_model, _ = self._determine_target_model(request.model, request.priority)
        formatted_messages = [m.model_dump(exclude_none=True) for m in request.messages]

        response_stream = await acompletion(
            model=target_model,
            messages=formatted_messages,
            temperature=request.temperature,
            max_tokens=request.max_tokens,
            stream=True,
            api_key=settings.GEMINI_API_KEY if "gemini" in target_model else None,
            api_base=settings.OLLAMA_BASE_URL if "ollama" in target_model else None,
        )

        async for chunk in response_stream:
            delta = chunk.choices[0].delta.content or ""
            if delta:
                yield delta

    async def generate_vector_embedding(self, text: str) -> List[float]:
        """Generates dense vector embeddings using configured embedding model."""
        response = await aembedding(
            model=settings.EMBEDDING_MODEL,
            input=[text],
            api_key=settings.GEMINI_API_KEY if "gemini" in settings.EMBEDDING_MODEL else None,
        )
        return response.data[0]["embedding"]


# Global Gateway Singleton
gateway_service = LiteLLMGatewayService()
