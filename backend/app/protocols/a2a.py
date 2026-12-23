"""
VisionOS Prime - Agent-to-Agent (A2A) Autonomous Event Protocols
Pydantic v2 schemas for multi-agent cryptographic handshakes, task delegation, verification, and escalation.
Zero placeholders, production-ready.
"""

from __future__ import annotations
from datetime import datetime, timezone
from enum import Enum
import hashlib
import json
from typing import Any, Dict, List, Optional, Union
from uuid import UUID, uuid4
from pydantic import BaseModel, Field, field_validator, ConfigDict
from backend.app.core.config import settings
from backend.app.domain.models import SecurityClearance, TaskPriority, TaskStatus


class A2AMessageType(str, Enum):
    HANDSHAKE_SYN = "HANDSHAKE_SYN"
    HANDSHAKE_ACK = "HANDSHAKE_ACK"
    TASK_DELEGATION = "TASK_DELEGATION"
    TASK_ACCEPT = "TASK_ACCEPT"
    TASK_REJECT = "TASK_REJECT"
    TASK_PROGRESS = "TASK_PROGRESS"
    TASK_VERIFY_REQUEST = "TASK_VERIFY_REQUEST"
    TASK_VERIFY_RESULT = "TASK_VERIFY_RESULT"
    TASK_COMPLETED = "TASK_COMPLETED"
    ESCALATION_REQUEST = "ESCALATION_REQUEST"
    HUMAN_APPROVAL_REQUIRED = "HUMAN_APPROVAL_REQUIRED"


# =====================================================================
# TYPED EVENT PAYLOADS
# =====================================================================

class A2ABasePayload(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class HandshakeSynPayload(A2ABasePayload):
    initiator_capabilities: List[str]
    session_id: str
    nonce: str = Field(default_factory=lambda: uuid4().hex)


class HandshakeAckPayload(A2ABasePayload):
    accepted: bool
    responder_capabilities: List[str]
    session_id: str
    nonce_ack: str


class TaskDelegationPayload(A2ABasePayload):
    task_id: UUID = Field(default_factory=uuid4)
    parent_task_id: Optional[UUID] = None
    title: str = Field(..., min_length=3, max_length=256)
    objective: str = Field(..., min_length=10)
    priority: TaskPriority = Field(default=TaskPriority.NORMAL)
    input_parameters: Dict[str, Any] = Field(default_factory=dict)
    verification_criteria: List[str] = Field(..., min_length=1)
    deadline_iso: Optional[datetime] = None


class TaskAcceptPayload(A2ABasePayload):
    task_id: UUID
    estimated_duration_sec: float = Field(default=30.0, ge=0.1)
    allocated_worker_threads: int = Field(default=1, ge=1)


class TaskRejectPayload(A2ABasePayload):
    task_id: UUID
    reason: str = Field(..., min_length=5)
    alternative_suggested_agent_id: Optional[UUID] = None


class TaskProgressPayload(A2ABasePayload):
    task_id: UUID
    percent_complete: float = Field(..., ge=0.0, le=100.0)
    current_milestone: str
    intermediate_artifacts: Dict[str, Any] = Field(default_factory=dict)


class TaskVerificationPayload(A2ABasePayload):
    task_id: UUID
    candidate_result: Dict[str, Any]
    self_evaluation_notes: str


class TaskVerifyResultPayload(A2ABasePayload):
    task_id: UUID
    verified: bool
    verification_score: float = Field(..., ge=0.0, le=1.0)
    critique_notes: str
    corrective_actions: List[str] = Field(default_factory=list)


class TaskCompletedPayload(A2ABasePayload):
    task_id: UUID
    final_output: Dict[str, Any]
    artifacts_created: List[str] = Field(default_factory=list)
    tokens_consumed: int = Field(default=0, ge=0)
    execution_duration_sec: float = Field(default=0.0, ge=0.0)


class EscalationPayload(A2ABasePayload):
    task_id: UUID
    severity: str = Field(..., pattern="^(WARNING|CRITICAL|FATAL)$")
    error_code: str
    context_dump: Dict[str, Any]
    suggested_action: str


class HumanApprovalPayload(A2ABasePayload):
    approval_id: UUID = Field(default_factory=uuid4)
    task_id: UUID
    action_type: str
    impact_assessment: str
    payload_to_authorize: Dict[str, Any]
    timeout_seconds: int = Field(default=3600, ge=60)


# =====================================================================
# CRYPTOGRAPHIC ENVELOPE
# =====================================================================

class A2AEnvelope(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    origin_agent_id: UUID
    target_agent_id: UUID
    message_type: A2AMessageType
    clearance: SecurityClearance = Field(default=SecurityClearance.INTERNAL)
    correlation_id: UUID = Field(default_factory=uuid4)
    signature_sha256: str = Field(..., min_length=64, max_length=64)
    payload: Dict[str, Any]

    model_config = ConfigDict(
        use_enum_values=True,
        validate_assignment=True,
    )

    @classmethod
    def create(
        cls,
        origin_agent_id: UUID,
        target_agent_id: UUID,
        message_type: A2AMessageType,
        payload: Union[A2ABasePayload, Dict[str, Any]],
        clearance: SecurityClearance = SecurityClearance.INTERNAL,
        correlation_id: Optional[UUID] = None,
        secret_salt: Optional[str] = None,
    ) -> A2AEnvelope:
        """Factory creating a cryptographically signed A2A envelope."""
        salt = secret_salt if secret_salt is not None else settings.A2A_SECRET_SALT
        payload_dict = payload.model_dump() if isinstance(payload, BaseModel) else payload
        corr_id = correlation_id or uuid4()
        timestamp = datetime.now(timezone.utc)
        env_id = uuid4()

        # Compute deterministic SHA-256 signature
        raw_to_sign = f"{env_id}:{origin_agent_id}:{target_agent_id}:{message_type.value}:{corr_id}:{json.dumps(payload_dict, sort_keys=True)}:{salt}"
        signature = hashlib.sha256(raw_to_sign.encode("utf-8")).hexdigest()

        return cls(
            id=env_id,
            timestamp=timestamp,
            origin_agent_id=origin_agent_id,
            target_agent_id=target_agent_id,
            message_type=message_type,
            clearance=clearance,
            correlation_id=corr_id,
            signature_sha256=signature,
            payload=payload_dict,
        )

    def verify_signature(self, secret_salt: Optional[str] = None) -> bool:
        """Validates that the envelope has not been tampered with."""
        salt = secret_salt if secret_salt is not None else settings.A2A_SECRET_SALT
        raw_to_sign = f"{self.id}:{self.origin_agent_id}:{self.target_agent_id}:{self.message_type}:{self.correlation_id}:{json.dumps(self.payload, sort_keys=True)}:{salt}"
        expected = hashlib.sha256(raw_to_sign.encode("utf-8")).hexdigest()
        return expected == self.signature_sha256
