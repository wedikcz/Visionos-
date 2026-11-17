"""
VisionOS Prime - Core Domain Models (Python 3.12+ / Pydantic v2)
Complete enterprise definitions for Agents, 7-Tier Memory, Tasks, Telemetry, and A2A Protocols.
Zero placeholders, strictly typed, production-ready.
"""

from __future__ import annotations
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4
from pydantic import BaseModel, Field, field_validator, ConfigDict


# =====================================================================
# ENUMERATIONS
# =====================================================================

class AgentRole(str, Enum):
    EXECUTIVE_ORCHESTRATOR = "EXECUTIVE_ORCHESTRATOR"
    CHIEF_SYSTEMS_ARCHITECT = "CHIEF_SYSTEMS_ARCHITECT"
    CHIEF_DATA_ARCHITECT = "CHIEF_DATA_ARCHITECT"
    LEAD_SECURITY_OFFICER = "LEAD_SECURITY_OFFICER"
    DEVOPS_ENGINEER = "DEVOPS_ENGINEER"
    TACTICAL_RESEARCHER = "TACTICAL_RESEARCHER"
    CODE_SYNTHESIZER = "CODE_SYNTHESIZER"
    AUDIT_COMPLIANCE = "AUDIT_COMPLIANCE"


class AgentStatus(str, Enum):
    IDLE = "IDLE"
    PLANNING = "PLANNING"
    EXECUTING = "EXECUTING"
    DELEGATING = "DELEGATING"
    AWAITING_APPROVAL = "AWAITING_APPROVAL"
    ERROR = "ERROR"
    TERMINATED = "TERMINATED"


class TaskPriority(str, Enum):
    LOW = "LOW"
    NORMAL = "NORMAL"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"
    SOVEREIGN = "SOVEREIGN"


class TaskStatus(str, Enum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    BLOCKED = "BLOCKED"
    AWAITING_VERIFICATION = "AWAITING_VERIFICATION"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    ABORTED = "ABORTED"


class MemoryTier(str, Enum):
    TIER_1_WORKING = "TIER_1_WORKING"              # Redis Fast KV & volatile scratchpad
    TIER_2_SENSORY_TELEMETRY = "TIER_2_SENSORY_TELEMETRY"  # Redis Streams real-time telemetry
    TIER_3_EPISODIC = "TIER_3_EPISODIC"            # PostgreSQL structured interaction logs
    TIER_4_SEMANTIC_VECTOR = "TIER_4_SEMANTIC_VECTOR"      # pgvector embedding index
    TIER_5_PROCEDURAL = "TIER_5_PROCEDURAL"        # Standard Operating Procedures & workflows
    TIER_6_RELATIONAL_GRAPH = "TIER_6_RELATIONAL_GRAPH"    # Neo4j knowledge graph topology
    TIER_7_LONG_TERM_COLD = "TIER_7_LONG_TERM_COLD"        # Immutable cold archive store


class ModelProvider(str, Enum):
    GEMINI = "GEMINI"
    ANTHROPIC = "ANTHROPIC"
    OPENAI = "OPENAI"
    OLLAMA_LOCAL = "OLLAMA_LOCAL"
    VLLM_LOCAL = "VLLM_LOCAL"


class SecurityClearance(str, Enum):
    PUBLIC = "PUBLIC"
    INTERNAL = "INTERNAL"
    CONFIDENTIAL = "CONFIDENTIAL"
    RESTRICTED = "RESTRICTED"
    SOVEREIGN_TOP_SECRET = "SOVEREIGN_TOP_SECRET"


class GraphNodeType(str, Enum):
    AGENT = "AGENT"
    TASK = "TASK"
    ENTITY = "ENTITY"
    CONCEPT = "CONCEPT"
    DECISION = "DECISION"
    ARTIFACT = "ARTIFACT"


class GraphRelationType(str, Enum):
    DELEGATES_TO = "DELEGATES_TO"
    DEPENDS_ON = "DEPENDS_ON"
    MODIFIES = "MODIFIES"
    PRODUCED = "PRODUCED"
    REFERENCES = "REFERENCES"
    SUPERVISES = "SUPERVISES"


# =====================================================================
# PYDANTIC DOMAIN MODELS
# =====================================================================

class BaseDomainModel(BaseModel):
    model_config = ConfigDict(
        use_enum_values=True,
        validate_assignment=True,
        arbitrary_types_allowed=True,
        populate_by_name=True,
    )


class VectorEmbedding(BaseDomainModel):
    model: str = Field(..., description="Embedding model name, e.g. text-embedding-004")
    dimensions: int = Field(default=768, ge=64, le=4096)
    values: List[float] = Field(..., min_length=1)


class AgentCapability(BaseDomainModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: str = Field(..., max_length=1000)
    parameters_schema: Dict[str, Any] = Field(default_factory=dict)
    requires_approval: bool = Field(default=False)
    clearance_required: SecurityClearance = Field(default=SecurityClearance.INTERNAL)


class AgentNode(BaseDomainModel):
    id: UUID = Field(default_factory=uuid4)
    name: str = Field(..., min_length=2, max_length=128)
    role: AgentRole
    status: AgentStatus = Field(default=AgentStatus.IDLE)
    current_task_id: Optional[UUID] = None
    capabilities: List[AgentCapability] = Field(default_factory=list)
    model_assigned: str = Field(default="gemini-2.5-flash")
    provider: ModelProvider = Field(default=ModelProvider.GEMINI)
    temperature: float = Field(default=0.2, ge=0.0, le=2.0)
    tokens_processed_total: int = Field(default=0, ge=0)
    latency_p99_ms: float = Field(default=0.0, ge=0.0)
    active_context_tokens: int = Field(default=0, ge=0)
    max_context_window: int = Field(default=1048576, ge=1024)
    uptime_seconds: int = Field(default=0, ge=0)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class MemoryRecord(BaseDomainModel):
    id: UUID = Field(default_factory=uuid4)
    tier: MemoryTier
    agent_id: Optional[UUID] = None
    session_id: str = Field(default="root-session", min_length=1, max_length=128)
    content: str = Field(..., min_length=1)
    metadata: Dict[str, Any] = Field(default_factory=dict)
    embedding: Optional[List[float]] = None
    importance_score: float = Field(default=0.5, ge=0.0, le=1.0)
    decay_rate: float = Field(default=0.05, ge=0.0, le=1.0)
    access_count: int = Field(default=0, ge=0)
    last_accessed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TaskDelegationPacket(BaseDomainModel):
    id: UUID = Field(default_factory=uuid4)
    parent_task_id: Optional[UUID] = None
    origin_agent_id: UUID
    target_agent_id: UUID
    title: str = Field(..., min_length=3, max_length=256)
    objective: str = Field(..., min_length=10)
    priority: TaskPriority = Field(default=TaskPriority.NORMAL)
    status: TaskStatus = Field(default=TaskStatus.PENDING)
    clearance_level: SecurityClearance = Field(default=SecurityClearance.INTERNAL)
    input_payload: Dict[str, Any] = Field(default_factory=dict)
    output_result: Optional[Dict[str, Any]] = None
    error_details: Optional[str] = None
    verification_criteria: List[str] = Field(default_factory=list)
    retry_count: int = Field(default=0, ge=0)
    max_retries: int = Field(default=3, ge=0)
    deadline_iso: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @field_validator("verification_criteria")
    @classmethod
    def ensure_valid_criteria(cls, v: List[str]) -> List[str]:
        return [c.strip() for c in v if c.strip()]


class TelemetryMetricPoint(BaseDomainModel):
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    agent_id: UUID
    cpu_percent: float = Field(default=0.0, ge=0.0, le=100.0)
    memory_mb: float = Field(default=0.0, ge=0.0)
    active_threads: int = Field(default=1, ge=0)
    in_flight_tokens: int = Field(default=0, ge=0)
    queue_depth: int = Field(default=0, ge=0)
    error_rate: float = Field(default=0.0, ge=0.0, le=1.0)


class KnowledgeGraphNode(BaseDomainModel):
    id: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1, max_length=256)
    category: GraphNodeType
    properties: Dict[str, Any] = Field(default_factory=dict)


class KnowledgeGraphEdge(BaseDomainModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    source: str = Field(..., min_length=1)
    target: str = Field(..., min_length=1)
    relationship: GraphRelationType
    weight: float = Field(default=1.0, ge=0.0)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class KnowledgeGraphSnapshot(BaseDomainModel):
    nodes: List[KnowledgeGraphNode] = Field(default_factory=list)
    edges: List[KnowledgeGraphEdge] = Field(default_factory=list)
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class AuditLogEntry(BaseDomainModel):
    id: UUID = Field(default_factory=uuid4)
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    operator_id: str = Field(..., min_length=1)
    action: str = Field(..., min_length=1)
    resource_id: str = Field(..., min_length=1)
    clearance_used: SecurityClearance = Field(default=SecurityClearance.INTERNAL)
    payload_hash_sha256: str = Field(..., min_length=64, max_length=64)
    status: str = Field(default="GRANTED")
    metadata: Dict[str, Any] = Field(default_factory=dict)


class SystemHealthState(BaseDomainModel):
    version: str = Field(default="2.0.0-sovereign")
    environment: str = Field(default="production")
    uptime_seconds: int = Field(default=0, ge=0)
    gateway_status: str = Field(default="ONLINE")
    postgres_status: str = Field(default="CONNECTED")
    neo4j_status: str = Field(default="CONNECTED")
    redis_status: str = Field(default="CONNECTED")
    active_agents_count: int = Field(default=0, ge=0)
    tasks_queued_count: int = Field(default=0, ge=0)
    total_tokens_burned: int = Field(default=0, ge=0)
