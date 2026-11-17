# VisionOS Prime — Redis Key Space & Stream Architecture
## Technical Reference Specification | Release: v2.0-SOVEREIGN | Phase: 2

---

## 1. Architecture Overview

Redis 7.2+ functions as the high-throughput nervous system for **VisionOS Prime**, serving two primary tiers in the 7-Tier Memory Fabric:
1. **Tier 1 (Working Memory)**: Sub-millisecond volatile scratchpads, active context windows, and distributed concurrency locks.
2. **Tier 2 (Sensory Telemetry)**: High-frequency streaming event logs via Redis Streams with consumer groups for real-time telemetry and auditing.
3. **Live Broadcast Bus**: Pub/Sub channels feeding the FastAPI Server-Sent Events (SSE) and WebSocket gateways.

---

## 2. Key Space Directory & Data Structures

| Key Pattern | Redis Type | TTL / Retention | Purpose & Schema |
|---|---|---|---|
| `visionos:agent:{agent_id}:working_memory` | `HASH` | 7,200s (Rolling) | Agent scratchpad, active hypothesis, temporary tool outputs. Fields: `scratchpad`, `active_goal`, `scratchpad_version`, `last_touched`. |
| `visionos:agent:{agent_id}:context_window` | `LIST` | 7,200s (Rolling) | FIFO list of recent turn IDs and raw token count snapshots. |
| `visionos:session:{session_id}:state` | `HASH` | 86,400s (24h) | Session-level orchestrator metadata, active agent roster, delegation lock flags. |
| `visionos:lock:task:{task_id}` | `STRING` | 45,000ms (`PX`) | Distributed Redlock ensuring single-agent task execution exclusivity. |
| `visionos:lock:agent:{agent_id}` | `STRING` | 30,000ms (`PX`) | Distributed lock preventing concurrent turn execution for the same agent. |
| `visionos:queue:tasks:{priority}` | `ZSET` | Persistent | Priority queues (`sovereign`, `critical`, `high`, `normal`, `low`). Score: `epoch_ms * weight_multiplier`. Member: `task_id`. |
| `visionos:stream:telemetry:sensory` | `STREAM` | `MAXLEN ~ 50,000` | High-frequency telemetry stream (CPU%, memory, in-flight tokens, queue depth, error rate). |
| `visionos:stream:audit:events` | `STREAM` | `MAXLEN ~ 100,000` | Cryptographic audit ledger stream before batch flushing to PostgreSQL `audit_log`. |
| `visionos:stream:agent:heartbeats` | `STREAM` | `MAXLEN ~ 10,000` | Health check heartbeats for agent liveness detection (5-second cadence). |

---

## 3. Real-Time Pub/Sub Channel Specifications

| Channel | Payload Schema (JSON) | Intended Consumers |
|---|---|---|
| `visionos:pubsub:agent:status` | `{"agent_id": str, "status": str, "task_id": str, "timestamp": str}` | WebSocket bridge, Cytoscape graph animator |
| `visionos:pubsub:telemetry:tick` | `{"agent_id": str, "cpu_percent": float, "memory_mb": float, "tokens": int}` | Dashboard live telemetry charts |
| `visionos:pubsub:tasks:updates` | `{"task_id": str, "status": str, "assignee": str, "progress_pct": int}` | Kanban board, Executive Gantt view |
| `visionos:pubsub:approvals:requests`| `{"approval_id": str, "task_id": str, "action": str, "clearance": str}` | Sovereign HITL Approval Modal |
| `visionos:pubsub:security:alerts` | `{"alert_id": str, "severity": str, "agent_id": str, "reason": str}` | Security HUD, SecOps notification desk |

---

## 4. Redis Stream Consumption Pattern

### 4.1 Telemetry Aggregator Consumer Group
```bash
# Initialize consumer group at root
XGROUP CREATE visionos:stream:telemetry:sensory grp_telemetry_aggregator 0-0 MKSTREAM

# Consumer read loop
XREADGROUP GROUP grp_telemetry_aggregator worker_telemetry_1 BLOCK 2000 COUNT 50 STREAMS visionos:stream:telemetry:sensory >
```

### 4.2 Stream Eviction & Memory Governance
```conf
# Recommended redis.conf directives
maxmemory 4gb
maxmemory-policy volatile-lru
appendonly yes
appendfsync everysec
auto-aof-rewrite-percentage 100
auto-aof-rewrite-min-size 64mb
```
