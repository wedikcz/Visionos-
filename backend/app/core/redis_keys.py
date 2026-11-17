"""
VisionOS Prime - Redis Keyspace Registry & Topology
Centralized key generator, naming conventions, stream channels, and TTL definitions.
Zero placeholders, production-ready.
"""

from typing import Final


# =====================================================================
# NAMESPACE PREFIX
# =====================================================================
PREFIX: Final[str] = "visionos"


# =====================================================================
# TIER 1: WORKING MEMORY & CONTEXT BUFFERS (HASH / STRING / LIST)
# =====================================================================
def key_agent_working_memory(agent_id: str) -> str:
    """Hash: Holds volatile scratchpad, working hypotheses, active variables."""
    return f"{PREFIX}:agent:{agent_id}:working_memory"

def key_agent_context_window(agent_id: str) -> str:
    """List: In-flight prompt turn buffers and token allocation tallies."""
    return f"{PREFIX}:agent:{agent_id}:context_window"

def key_session_state(session_id: str) -> str:
    """Hash: High-level executive session coordinator state."""
    return f"{PREFIX}:session:{session_id}:state"

TTL_WORKING_MEMORY_SECONDS: Final[int] = 7200  # 2 Hours rolling TTL
TTL_SESSION_STATE_SECONDS: Final[int] = 86400  # 24 Hours rolling TTL


# =====================================================================
# DISTRIBUTED CONCURRENCY LOCKS (STRING NX/PX)
# =====================================================================
def key_lock_task(task_id: str) -> str:
    """String: Distributed Redlock to prevent duplicate agent execution."""
    return f"{PREFIX}:lock:task:{task_id}"

def key_lock_agent(agent_id: str) -> str:
    """String: Lock to enforce strict single-turn serialization per agent."""
    return f"{PREFIX}:lock:agent:{agent_id}"

TTL_LOCK_TASK_MS: Final[int] = 45000    # 45 Seconds auto-release
TTL_LOCK_AGENT_MS: Final[int] = 30000   # 30 Seconds auto-release


# =====================================================================
# AGENT QUEUES (SORTED SETS)
# =====================================================================
def key_task_priority_queue(priority: str) -> str:
    """Sorted Set: Score = priority score + timestamp, Member = task_id."""
    return f"{PREFIX}:queue:tasks:{priority.lower()}"

KEY_GLOBAL_TASK_QUEUE: Final[str] = f"{PREFIX}:queue:tasks:all"


# =====================================================================
# TIER 2: SENSORY TELEMETRY & AUDIT (REDIS STREAMS)
# =====================================================================
STREAM_TELEMETRY_SENSORY: Final[str] = f"{PREFIX}:stream:telemetry:sensory"
STREAM_AUDIT_EVENTS: Final[str] = f"{PREFIX}:stream:audit:events"
STREAM_AGENT_HEARTBEATS: Final[str] = f"{PREFIX}:stream:agent:heartbeats"

STREAM_MAX_LEN_SENSORY: Final[int] = 50000
STREAM_MAX_LEN_AUDIT: Final[int] = 100000

CONSUMER_GROUP_TELEMETRY: Final[str] = "grp_telemetry_aggregator"
CONSUMER_GROUP_AUDIT: Final[str] = "grp_audit_archiver"


# =====================================================================
# REAL-TIME PUB/SUB BROADCAST CHANNELS (WEBSOCKETS & SSE)
# =====================================================================
CHANNEL_AGENT_STATUS: Final[str] = f"{PREFIX}:pubsub:agent:status"
CHANNEL_TELEMETRY_TICK: Final[str] = f"{PREFIX}:pubsub:telemetry:tick"
CHANNEL_TASK_UPDATES: Final[str] = f"{PREFIX}:pubsub:tasks:updates"
CHANNEL_APPROVAL_REQUESTS: Final[str] = f"{PREFIX}:pubsub:approvals:requests"
CHANNEL_SECURITY_ALERTS: Final[str] = f"{PREFIX}:pubsub:security:alerts"
