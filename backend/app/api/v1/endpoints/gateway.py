"""
VisionOS Prime - Gateway API Endpoints
REST and SSE streaming interfaces for the LiteLLM Gateway and circuit breaker.
Zero placeholders, production-ready.
"""

from typing import Any, Dict, List
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from backend.app.services.litellm_gateway import (
    gateway_service,
    GatewayCompletionRequest,
    GatewayCompletionResponse,
)
from backend.app.core.config import settings

router = APIRouter(prefix="/gateway", tags=["LiteLLM Gateway"])


class EmbeddingRequest(BaseModel):
    text: str = Field(..., min_length=1)


class EmbeddingResponse(BaseModel):
    model: str
    dimensions: int
    embedding: List[float]


class GatewayStatusResponse(BaseModel):
    status: str
    circuit_breaker_open: bool
    failure_count: int
    primary_model: str
    fallback_model: str
    embedding_model: str
    providers_configured: Dict[str, bool]


@router.post(
    "/chat/completions",
    response_model=GatewayCompletionResponse,
    status_code=status.HTTP_200_OK,
    summary="Execute multi-provider chat completion with sovereign fallback",
)
async def create_chat_completion(request: GatewayCompletionRequest) -> GatewayCompletionResponse:
    try:
        return await gateway_service.execute_completion(request)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"LiteLLM Gateway dispatch failed: {str(exc)}",
        )


@router.post(
    "/chat/stream",
    summary="Stream tokens via Server-Sent Events (SSE) with sovereign fallback",
)
async def stream_chat_completion(request: GatewayCompletionRequest):
    async def sse_event_generator():
        try:
            async for token_chunk in gateway_service.execute_streaming_completion(request):
                yield f"data: {token_chunk}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: [ERROR: {str(e)}]\n\n"

    return StreamingResponse(
        sse_event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/embeddings",
    response_model=EmbeddingResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate dense semantic vector embeddings",
)
async def create_embedding(request: EmbeddingRequest) -> EmbeddingResponse:
    try:
        vector = await gateway_service.generate_vector_embedding(request.text)
        return EmbeddingResponse(
            model=settings.EMBEDDING_MODEL,
            dimensions=len(vector),
            embedding=vector,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Embedding generation failed: {str(exc)}",
        )


@router.get(
    "/status",
    response_model=GatewayStatusResponse,
    status_code=status.HTTP_200_OK,
    summary="Inspect model gateway routing and circuit breaker status",
)
async def get_gateway_status() -> GatewayStatusResponse:
    cb = gateway_service.circuit_breaker
    return GatewayStatusResponse(
        status="DEGRADED" if cb.is_open else "ONLINE",
        circuit_breaker_open=cb.is_open,
        failure_count=cb.failure_count,
        primary_model=settings.PRIMARY_ROUTING_MODEL,
        fallback_model=settings.FALLBACK_LOCAL_MODEL,
        embedding_model=settings.EMBEDDING_MODEL,
        providers_configured={
            "gemini": bool(settings.GEMINI_API_KEY),
            "anthropic": bool(settings.ANTHROPIC_API_KEY),
            "openai": bool(settings.OPENAI_API_KEY),
            "ollama_local": bool(settings.OLLAMA_BASE_URL),
        },
    )
