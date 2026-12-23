# VisionOS Prime — Phase 2: Data Flow Specifications, API Integration Contracts & State Management Strategy
## Document Release: v2.0-SOVEREIGN | Phase: 2 | Baseline: Verified Against Repository State

---

## 1. Detailed Data Flow Specifications

All data flows across VisionOS Prime adhere to three invariants:
1. **Strict Envelope Typing**: Payloads are validated by Pydantic v2 on the FastAPI side (`backend/app/domain/models.py`, `backend/app/protocols/a2a.py`) and mirrored 1:1 by TypeScript enums/interfaces (`src/types/domain.ts`).
2. **Traceability & Integrity**: Every HTTP response attaches `X-Process-Time-Ms` and `X-VisionOS-Trace-Id` (`backend/app/main.py`). Every LLM prompt batch, tool output, and A2A envelope produces a deterministic SHA-256 digest.
3. **Resilient Degradation**: Upstream LLM dispatch fails over through a stateful circuit breaker (`CLOSED` → `OPEN` → `HALF-OPEN`) to local Ollama (`ollama/deepseek-r1:32b`).

---

### 1.1 Flow A — Autonomous Strategic Directive & LangGraph Execution Loop

**Actors**: Executive UI (`CommandDeck.tsx`) → `useRealtimeStream` → FastAPI WebSocket (`realtime.py`) → `visionos_agent_graph` (`orchestrator.py`) → `skill_registry` → `gateway_service` → 7-Tier Memory Engine.

```mermaid
sequenceDiagram
    autonumber
    actor Exec as Executive Operator
    participant UI as CommandDeck / Zustand
    participant WS as /api/v1/realtime/ws/executive
    participant LG as LangGraph StateGraph
    participant T1 as Redis (Tier 1 Working)
    participant MCP as SkillRegistry (RBAC)
    participant GW as LiteLLMGateway + CB
    participant T3 as PostgreSQL (Tier 3 Episodic)
    participant T4 as pgvector (Tier 4 Semantic)

    Exec->>UI: Submit directive (title, objective, priority, clearance, criteria)
    UI->>UI: Optimistic addTask(TaskStatus.IN_PROGRESS)
    UI->>WS: { action: "TRIGGER_TASK", payload: {...} }
    WS-->>UI: { type: "TASK_INITIATED", title }
    WS->>LG: asyncio.create_task(_execute_agent_task_async)
    WS-->>UI: { type: "TASK_PROGRESS", status: "PLANNING", task_id }

    LG->>LG: supervisor_planning_node (role routing by objective keywords)
    LG->>T1: HSET visionos:agent:{role}:working_memory (TTL 7200s)
    LG->>MCP: export_to_openai_tools(clearance_enum)
    LG->>GW: execute_completion(messages, priority, tools)
    alt Primary Provider Healthy
        GW-->>LG: GatewayCompletionResponse (tokens, latency_ms, sha256)
    else Upstream Error / Timeout
        GW->>GW: circuit_breaker.record_failure()
        GW-->>LG: Fallback response from ollama/deepseek-r1:32b (fallback_triggered: true)
    end
    LG->>T3: INSERT INTO agent_executions (turn trace, tokens, latency)

    alt Clearance == SOVEREIGN_TOP_SECRET or HITL requested
        LG->>LG: human_in_the_loop_gate_node
        Note right of LG: Pauses if approval_status != "APPROVED"
    end

    LG->>GW: verification_critique_node (JSON pass/fail + critique)
    alt Not passed and iteration_count < max_iterations (3)
        LG->>LG: Loop back to agent_execution_node with critique
    else Passed or max_iterations reached
        LG->>T4: store_semantic_memory (768-dim embedding, importance=0.9)
        LG-->>WS: final_output
        WS-->>UI: { type: "TASK_COMPLETED", task_id, deliverable }
    end
```

**State Mutation Guarantees**:
- Checkpointing uses LangGraph `MemorySaver` keyed by `thread_id = task_id` (in-memory per backend worker; production target is PostgreSQL checkpointer for multi-replica HA).
- Distributed lock keys are defined in `backend/app/core/redis_keys.py`: `visionos:lock:task:{task_id}` (`45000ms` PX TTL) and `visionos:lock:agent:{agent_id}` (`30000ms` PX TTL).

---

### 1.2 Flow B — Real-Time Telemetry & Redis Pub/Sub Fan-Out

**Actors**: Agents/Workers → `memory_engine.record_sensory_telemetry` → Redis Stream + Pub/Sub → `WebSocketConnectionManager._listen_redis_pubsub` → Topic Rooms → Browser.

```mermaid
flowchart LR
    P["Agent Telemetry Producer\n(TelemetryMetricPoint)"]
    XADD["Redis Stream\nvisionos:stream:telemetry:sensory\n(MAXLEN ~ 50,000)"]
    PUB["Redis Pub/Sub Channels\ntelemetry | status | tasks |\napprovals | alerts"]
    BRIDGE["WebSocketConnectionManager\n_listen_redis_pubsub()"]
    ROOM_T["Room: telemetry"]
    ROOM_A["Room: agents"]
    ROOM_K["Room: tasks"]
    ROOM_H["Room: approvals"]
    ROOM_S["Room: alerts"]
    CLIENT["Browser Hook\nuseRealtimeStream.ts"]
    STORE["Zustand Store\n(20-pt ring buffer)"]

    P --> XADD
    P --> PUB
    PUB --> BRIDGE
    BRIDGE --> ROOM_T
    BRIDGE --> ROOM_A
    BRIDGE --> ROOM_K
    BRIDGE --> ROOM_H
    BRIDGE --> ROOM_S
    ROOM_T & ROOM_A & ROOM_K & ROOM_H & ROOM_S --> CLIENT
    CLIENT --> STORE
```

**Redis Channel-to-Room Routing Matrix** (`backend/app/realtime/websocket_manager.py`):

| Redis Pub/Sub Channel | WebSocket Room | Default Auto-Subscribed on Connect |
| :--- | :--- | :--- |
| `visionos:pubsub:telemetry:tick` | `telemetry` | Yes |
| `visionos:pubsub:tasks:updates` | `tasks` | Yes |
| `visionos:pubsub:approvals:requests` | `approvals` | Yes |
| `visionos:pubsub:agent:status` | `agents` | No (explicit `SUBSCRIBE` required) |
| `visionos:pubsub:security:alerts` | `alerts` | No (explicit `SUBSCRIBE` required) |

**Wire Envelope**:
```json
{
  "channel": "visionos:pubsub:telemetry:tick",
  "data": {
    "agent_id": "agent-exec-001",
    "timestamp": "2026-12-22T09:14:00Z",
    "cpu_percent": 18.4,
    "memory_mb": 612.0,
    "active_threads": 5,
    "in_flight_tokens": 420,
    "queue_depth": 1,
    "error_rate": 0.0
  }
}
```

**Backpressure & Dead-Socket Handling**:
- On send failure (`send_json` / `send_text`), the manager collects dead `client_id`s and calls `disconnect()`, removing them from `active_connections` and all room sets.
- If the Redis Pub/Sub listener errors, it sleeps `3.0s` and re-subscribes inside a `while self._running` loop.
- On the client, socket disconnect schedules a reconnect after `5000ms` (note: currently fixed delay, not exponential backoff despite comment).

---

### 1.3 Flow C — Sovereign Human-in-the-Loop (HITL) Decision Gate

```mermaid
sequenceDiagram
    autonumber
    participant Agent as Agent / Tool Registry
    participant Gate as HITL Gate / Store
    participant Modal as SovereignApprovalModal
    participant WS as /ws/executive
    participant Audit as Audit Ledger (audit_log)

    Agent->>Gate: Request action requiring RESTRICTED / SOVEREIGN_TOP_SECRET
    Gate->>Modal: Render approval card (taskTitle, actionType, impactAssessment, payload)
    Note over Modal: Operator reviews payload & impact
    alt Operator clicks AUTHORIZE
        Modal->>Gate: resolveApproval(id, 'APPROVED')
        Modal->>Audit: addAuditLog(status='GRANTED', sha256 digest)
        Note over Modal,WS: Target contract: also send WS action APPROVE_SOVEREIGN
    else Operator clicks DENY
        Modal->>Gate: resolveApproval(id, 'REJECTED')
        Modal->>Audit: addAuditLog(status='DENIED', sha256 digest)
    end
```

---

### 1.4 Flow D — LiteLLM Gateway Routing & Circuit Breaker State Machine

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> CLOSED : Success (failure_count = 0)
    CLOSED --> CLOSED : Failure < threshold (3)
    CLOSED --> OPEN : Failure >= threshold (3)
    OPEN --> OPEN : Request within reset_timeout (60s)\n→ Route directly to ollama/deepseek-r1:32b
    OPEN --> HALF_OPEN : Elapsed > 60s (allow_request() = true)
    HALF_OPEN --> CLOSED : Canary probe succeeds (failure_count = 0)
    HALF_OPEN --> OPEN : Canary probe fails (resets last_failure_time)
```

**Priority Routing Rules** (`_determine_target_model`):
1. If circuit breaker rejects request (`is_open` and elapsed `<= 60.0s`) → `settings.FALLBACK_LOCAL_MODEL` (`ollama/deepseek-r1:32b`), `fallback_triggered = true`.
2. Else if explicit `request.model` is provided → `request.model`.
3. Else if `priority` ∈ `{"CRITICAL", "SOVEREIGN"}` → `settings.PRIMARY_EXECUTIVE_MODEL` (`gemini/gemini-2.5-pro`).
4. Else → `settings.PRIMARY_ROUTING_MODEL` (`gemini/gemini-2.5-flash`).

**Timeout & Hash**:
- Primary calls are wrapped in `asyncio.wait_for(..., timeout=25.0)` (`GATEWAY_TIMEOUT_SECONDS`).
- `payload_hash_sha256` is computed via SHA-256 over canonical JSON (`json.dumps([m.model_dump() for m in messages], sort_keys=True)`).

---

### 1.5 Flow E — Semantic Vector Search & Ebbinghaus Retention Decay (Tier 4)

```mermaid
flowchart LR
    Q["Query Text"] --> EMB["POST /api/v1/gateway/embeddings\n(768-dim vector)"]
    EMB --> HNSW["PostgreSQL pgvector HNSW\n(m=16, ef_construction=64)\n1 - (embedding <=> :vector) >= min_sim"]
    HNSW --> POOL["Candidate Pool\nLIMIT top_k * 2"]
    POOL --> DECAY["Ebbinghaus Decay Scoring\nretention = exp(-decay_rate * Δhours / 24)\nscore = (0.7 * sim + 0.3 * imp) * retention"]
    DECAY --> SORT["Sort DESC by weighted_score\nSlice [:top_k]"]
```

---

### 1.6 Flow F — Spatial Vision / CameraX & RLVision Pipeline

1. **Ingest**: CameraX / spatial client posts `SpatialFramePayload` (`image_base64`, optional 21-joint `hand_landmarks`, optional `gaze_vector`, ISO `timestamp`) to `POST /api/v1/spatial/analyze`.
2. **Inference (Target Flow)**: Server invokes multimodal vision model to classify gesture (`PINCH | GRAB | POINT | SWIPE | NONE`), identify `gaze_target`, localize 3D/2D `detected_objects` (`bounding_box: [ymin, xmin, ymax, xmax]`), compute `rlvision_reward_score` (`[-1.0, +1.0]`), and return `recommended_action` + `confidence`.
3. **Feedback Loop**: UI renders bounding boxes, gaze reticle, and RLVision reward gauge; audio feedback plays synthesized Web Audio tones (`880Hz` sine for `PINCH`, `440Hz` triangle for other gestures).

---

## 2. API Integration Contracts

### 2.1 Global HTTP Conventions
- **Base Prefix**: `/api/v1` (except root `/` and `/health`).
- **Response Headers** (injected by middleware in `backend/app/main.py`):
  - `X-Process-Time-Ms`: float string (`"12.34"`)
  - `X-VisionOS-Trace-Id`: UUIDv4 request correlation ID
- **Standard Unhandled Error Envelope** (`500`):
  ```json
  {
    "error": "Internal Server Error",
    "message": "An unexpected error occurred during execution.",
    "trace_id": "550e8400-e29b-41d4-a716-446655440000"
  }
  ```
- **HTTP Exception Envelope** (`4xx / 5xx`): `{ "detail": "<string>" }`.

---

### 2.2 Implemented REST Endpoints

| Method | Path | Request Schema | Response Schema | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | — | `{ system, version, classification, status }` | `200` |
| `GET` | `/health` | — | `{ status: "HEALTHY"\|"DEGRADED"\|"UNHEALTHY", app_name, version, environment, databases: { postgres, neo4j, redis }, gateway: { status, circuit_breaker_open, failure_count, primary_model, fallback_model } }` | `200` |
| `POST` | `/api/v1/gateway/chat/completions` | `GatewayCompletionRequest` | `GatewayCompletionResponse` | `200`, `422`, `502` |
| `POST` | `/api/v1/gateway/chat/stream` | `GatewayCompletionRequest` | `text/event-stream` (`data: <chunk>\n\n`, terminal `data: [DONE]\n\n` or `data: [ERROR: ...]\n\n`) | `200`, `422` |
| `POST` | `/api/v1/gateway/embeddings` | `{ text: string (minLen 1) }` | `{ model: string, dimensions: number, embedding: number[] }` | `200`, `422`, `500` |
| `GET` | `/api/v1/gateway/status` | — | `GatewayStatusResponse` | `200` |
| `POST` | `/api/v1/spatial/analyze` | `SpatialFramePayload` | `SpatialAnalysisResult` | `200`, `422`, `500` |

#### Contract Details: `GatewayCompletionRequest` & `GatewayCompletionResponse`
```typescript
interface GatewayMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string; // minLength: 1
  name?: string;
}

interface GatewayCompletionRequest {
  model?: string;
  messages: GatewayMessage[]; // minLength: 1
  temperature?: number; // default: 0.2, range: [0.0, 2.0]
  max_tokens?: number;  // default: 4096, min: 1
  stream?: boolean;     // default: false
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL' | 'SOVEREIGN';
  tools?: Array<Record<string, unknown>>;
  metadata?: Record<string, unknown>;
}

interface GatewayCompletionResponse {
  model_used: string;
  provider: string;
  content: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  latency_ms: number;
  fallback_triggered: boolean;
  payload_hash_sha256: string; // 64 hex chars
}
```

#### Contract Details: `GatewayStatusResponse`
```typescript
interface GatewayStatusResponse {
  status: 'ONLINE' | 'DEGRADED';
  circuit_breaker_open: boolean;
  failure_count: number;
  primary_model: string;
  fallback_model: string;
  embedding_model: string;
  providers_configured: {
    gemini: boolean;
    anthropic: boolean;
    openai: boolean;
    ollama_local: boolean;
  };
}
```

#### Contract Details: `SpatialFramePayload` & `SpatialAnalysisResult`
```typescript
interface SpatialFramePayload {
  image_base64: string;
  hand_landmarks?: Array<Record<string, number>>;
  gaze_vector?: Record<string, number>;
  timestamp: string;
}

interface SpatialAnalysisResult {
  gesture_detected: string;
  gaze_target: string | null;
  detected_objects: Array<Record<string, unknown>>;
  rlvision_reward_score: number;
  recommended_action: string;
  confidence: number;
}
```

---

### 2.3 Implemented SSE Streaming Contracts

| Method | Path | Event Name | Cadence | Payload Schema |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/realtime/sse/telemetry/stream` | `telemetry` | `1.0s` | `{ timestamp, active_agents, token_velocity_per_sec, avg_latency_ms, cpu_usage_pct, memory_mb, queue_depth }` |
| `GET` | `/api/v1/realtime/sse/system/health` | `health_pulse` | `3.0s` | `{ timestamp, databases: { postgres, neo4j, redis }, circuit_breaker: { open, failure_count }, status: "ONLINE"\|"DEGRADED" }` |

Required SSE Response Headers: `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`.

---

### 2.4 Implemented WebSocket Duplex Contract

**Endpoint**: `WS /api/v1/realtime/ws/executive?client_id=<optional_uuid>`

**Client → Server Actions**:

| `action` | Payload Fields | Server Response |
| :--- | :--- | :--- |
| `PING` | `{}` | `{ type: "PONG", timestamp }` (personal) |
| `SUBSCRIBE` | `{ room: string }` | `{ type: "SUBSCRIBED", room }` (personal) |
| `UNSUBSCRIBE` | `{ room: string }` | `{ type: "UNSUBSCRIBED", room }` (personal) |
| `TRIGGER_TASK` | `{ payload: { title, objective, priority?, clearance?, verification_criteria? } }` | `{ type: "TASK_INITIATED", title }` then async `TASK_PROGRESS` → `TASK_COMPLETED` / `TASK_FAILED` (personal) |
| `APPROVE_SOVEREIGN` | `{ approval_id: string, decision: "APPROVED" \| "REJECTED" }` | `{ type: "APPROVAL_RESOLVED", approval_id, decision, decided_at }` (broadcast to `approvals` room) |
| *(unknown)* | any | `{ type: "UNKNOWN_ACTION", action }` (personal) |
| *(bad JSON)* | raw text | `{ type: "ERROR", message: "Malformed JSON payload" }` (personal) |

**Server → Client Push Events**:
- `CONNECTION_ESTABLISHED`: `{ type, client_id, timestamp, subscribed_rooms }`
- Redis-bridged envelope: `{ channel, data }` (see Section 1.2)
- Task lifecycle: `TASK_INITIATED`, `TASK_PROGRESS`, `TASK_COMPLETED`, `TASK_FAILED`
- Approval resolution: `APPROVAL_RESOLVED`

---

### 2.5 Internal A2A Cryptographic Envelope Contract (`backend/app/protocols/a2a.py`)

```typescript
type A2AMessageType =
  | 'HANDSHAKE_SYN' | 'HANDSHAKE_ACK'
  | 'TASK_DELEGATION' | 'TASK_ACCEPT' | 'TASK_REJECT'
  | 'TASK_PROGRESS' | 'TASK_VERIFY_REQUEST' | 'TASK_VERIFY_RESULT'
  | 'TASK_COMPLETED' | 'ESCALATION_REQUEST' | 'HUMAN_APPROVAL_REQUIRED';

interface A2AEnvelope {
  id: string;                 // UUID
  timestamp: string;          // ISO-8601 UTC
  origin_agent_id: string;    // UUID
  target_agent_id: string;    // UUID
  message_type: A2AMessageType;
  clearance: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED' | 'SOVEREIGN_TOP_SECRET';
  correlation_id: string;     // UUID
  signature_sha256: string;   // SHA-256(id:origin:target:type:corr_id:sorted_json_payload:salt)
  payload: Record<string, unknown>; // Strictly validated per payload schema (extra="forbid")
}
```

---

### 2.6 Target Expansion Contracts (Proposed — Not Yet Mounted in `main.py`)

To move all UI panels off local seed state onto full backend persistence, the following endpoints are specified as the next API expansion tier:
- `GET /api/v1/agents` & `GET /api/v1/agents/{agent_id}` — hydrate Swarm Matrix from `agents` table.
- `GET /api/v1/tasks` & `POST /api/v1/tasks` & `GET /api/v1/tasks/{task_id}/executions` — persist and query task DAG & episodic traces.
- `POST /api/v1/memory/semantic/search` — invoke `memory_engine.query_semantic_memories(query, top_k, min_similarity)`.
- `GET /api/v1/memory/tiers/stats` — aggregate live counts across Redis/Postgres/Neo4j/Cold Archive.
- `GET /api/v1/graph/subgraph?center_node_id=&max_hops=2` — invoke `memory_engine.get_subgraph_snapshot`.
- `GET /api/v1/audit/logs?clearance=&limit=100` — query tamper-evident `audit_log`.
- `GET /api/v1/approvals?status=PENDING` & `POST /api/v1/approvals/{id}/decide` — persist HITL decisions and resume LangGraph checkpointed threads.

---

## 3. State Management Strategy

### 3.1 Dual-Layer Architecture (Client State vs. Server Cache)

| Layer | Technology | Responsibility | Current Status |
| :--- | :--- | :--- | :--- |
| **Ephemeral & UI State** | Zustand (`useVisionOSStore`) | `activeView`, `selectedAgentId`, `activeTaskId`, `isStreamConnected`, `lastHeartbeat`, modal visibility | **Implemented** |
| **Real-Time Stream Slice** | Zustand + `useRealtimeStream` | Ring-buffered `telemetryHistory` (capped at 20 points via `.slice(-19)`), `latestTelemetry`, live status patches | **Implemented** (with simulated fallback ticker) |
| **Server-State Cache** | TanStack Query (`@tanstack/react-query`) | REST fetches (`/health`, `/gateway/status`, `/memory/*`, `/audit/*`, `/graph/*`), caching, stale-while-revalidate, retry backoff, request deduplication | **Installed, Provider Pending** (`QueryClientProvider` not yet mounted in `src/main.tsx`) |
| **Session & Workflow State** | LangGraph Checkpointer | Per-`task_id` agent graph state (`AgentGraphState`) | **Implemented** (`MemorySaver`; upgrade to Postgres checkpointer for multi-replica HA) |
| **Durable System of Record** | 7-Tier Memory Fabric | Redis KV/Streams (T1–T2), PostgreSQL/pgvector/JSONB (T3–T5), Neo4j (T6), Parquet/S3 (T7) | **Schemas & Engine Implemented** |

---

### 3.2 Recommended Zustand Slice Partitioning & Selector Rules
Currently `useVisionOSStore` lives in a single flat store (`src/store/visionosStore.ts`). As telemetry frequency increases toward 1Hz+, isolate re-renders with atomic selectors (and split into slices when adding backend sync):

```ts
// Good: component re-renders only when pending count changes
const pendingCount = useVisionOSStore(
  (s) => s.pendingApprovals.filter((a) => a.status === 'PENDING').length
);

// Avoid: destructuring entire store in layout components
const { agents, tasks, telemetryHistory } = useVisionOSStore();
```

**Planned Slice Boundaries**:
1. `navigationSlice`: `activeView`, `selectedAgentId`, `activeTaskId`, command palette open state.
2. `streamSlice`: `isStreamConnected`, `lastHeartbeat`, `latestTelemetry`, bounded `telemetryHistory` (max 60 samples for 1Hz charts).
3. `swarmSlice`: `agents`, `tasks`, optimistic directive queue (`clientCorrelationId` → server `task_id` reconciliation map).
4. `governanceSlice`: `pendingApprovals`, `auditLogs` (max 500 in-memory tail; full history paged via TanStack Query).
5. `graphSlice`: `graphSnapshot` with timestamp watermark to discard out-of-order updates.

---

### 3.3 Reconciliation, Optimistic Updates & Concurrency Policy

1. **Optimistic Task Dispatch**:
   - Assign a temporary `client_id` + `TaskStatus.PENDING`, insert into `tasks` slice.
   - Emit `TRIGGER_TASK` over WebSocket (or `POST /api/v1/tasks`).
   - Reconcile on `TASK_INITIATED` / `TASK_PROGRESS` using `correlation_id`; on `TASK_FAILED` or timeout (`10s`), mark `FAILED` and expose retry action (never drop silently).
2. **Event Deduplication & Ordering**:
   - Attach monotonic sequence numbers (`seq`) or ISO UTC timestamps on Redis Pub/Sub payloads; drop stale frames where `incoming.timestamp < current.updatedAt`.
3. **Sovereign Approval Consistency**:
   - Decisions must write to backend first (`APPROVE_SOVEREIGN` / `POST /api/v1/approvals/{id}/decide`), wait for `APPROVAL_RESOLVED`, and only then seal local audit state; roll back optimistic UI if authorization fails.
4. **Memory Budgets & Eviction**:
   - `telemetryHistory`: capped ring buffer (20 points currently; recommend 60).
   - Terminal logs (`LiveTelemetryConsole`): capped at 50 records (`prev.slice(-49)`).
   - Redis Streams: `MAXLEN ~ 50,000` (sensory), `MAXLEN ~ 100,000` (audit).
   - Redis KV working memory: rolling `7200s` TTL; session state: `86400s` TTL.

---

## 4. Verified Contract Audit & Implementation Gap Matrix

Audited directly against the repository source files on disk:

| Severity | File | Verified Finding | Required Remediation |
| :--- | :--- | :--- | :--- |
| **High** | `backend/app/services/spatial_vision_service.py` | Lines 68 & 71 use `__import__(..., fromselect=[...])` (invalid Python kwarg; Python expects `fromlist`). Line 53 builds multimodal `image_url` `messages`, but lines 70–75 discard it and send only a byte-count string. Line 100 catches all errors and returns hardcoded mock data (`PINCH`, `0.91`). | Replace with proper top-level imports, add multimodal content support to `GatewayMessage`, and propagate errors cleanly instead of returning hardcoded outputs. |
| **High** | `backend/app/memory/engine.py` | Line 327 interpolates `{relationship}` directly into Cypher (`MERGE (s)-[r:{relationship}]->(t)`). Line 392 uses `INTERVAL ':days days'` where `:days` is inside single quotes and will not bind in PostgreSQL/SQLAlchemy. | Validate `relationship` against `GraphRelationType` enum allowlist; replace line 392 with `NOW() - make_interval(days => :days)`. |
| **High** | `backend/app/api/v1/endpoints/realtime.py` | `sse_telemetry_stream()` (lines 181–189) emits static hardcoded metrics rather than reading `STREAM_TELEMETRY_SENSORY`. | Read live metrics via `XREAD` / Redis Pub/Sub subscriber with clean heartbeat fallback. |
| **Medium** | `src/hooks/useRealtimeStream.ts` | Client checks `msg.type === 'APPROVAL_REQUEST'`, while server emits `APPROVAL_RESOLVED` (and Redis bridge wraps events as `{ channel, data }`). Reconnect uses fixed `5000ms` delay rather than exponential backoff. Fallback `setInterval` ticker always overwrites `latestTelemetry` every 3s even when WS is connected. | Unify event discriminator map, implement jittered exponential backoff (`1s → 2s → 4s → max 30s`), and gate simulated ticker strictly off when WS is `OPEN`. |
| **Medium** | `src/components/layout/Header.tsx` & `src/components/deck/CommandDeck.tsx` | Pending HITL counter uses `pendingApprovals.length` instead of filtering `a.status === 'PENDING'`, so resolved approvals stay counted as pending. | Derive `pendingCount = pendingApprovals.filter(a => a.status === 'PENDING').length`. |
| **Medium** | `src/components/modals/SovereignApprovalModal.tsx` | Line 33 writes a hardcoded constant SHA-256 string (`9f86d081...`) instead of hashing the decision payload. Does not transmit `APPROVE_SOVEREIGN` over WebSocket. | Compute digest using Web Crypto `crypto.subtle.digest('SHA-256', ...)` and dispatch `sendCommand('APPROVE_SOVEREIGN', ...)`. |
| **Medium** | `src/main.tsx` & `vite.config.ts` | `@tanstack/react-query` is installed in `package.json` but `QueryClientProvider` is not mounted. `vite.config.ts` has no `/api` or `/health` proxy to FastAPI port `8000`. | Wrap `<App />` in `QueryClientProvider` and add dev proxy rules (`ws: true` for `/api/v1/realtime/ws`). |
| **Medium** | `backend/app/core/config.py` & `backend/app/protocols/a2a.py` | Default hardcoded `SECRET_KEY` and `secret_salt` fallbacks exist, and no JWT/RBAC auth dependency is currently attached to `/api/v1/*` routes. Also `ALLOWED_ORIGINS` contains `"*"` alongside `allow_credentials=True`. | Enforce env-injected secrets in production, restrict CORS origins when credentials are enabled, and attach FastAPI JWT + clearance dependency guards to protected routes. |
