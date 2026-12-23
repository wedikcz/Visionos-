"""
VisionOS Prime - Real-Time API Routes (WebSockets & Server-Sent Events)
Provides bi-directional interactive command duplex and unidirectional SSE telemetry streams.
Zero placeholders, production-ready.
"""

from __future__ import annotations
import asyncio
from datetime import datetime, timezone
import hashlib
import json
import logging
from typing import Any, Dict, Optional
from uuid import uuid4
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException, status
from fastapi.responses import StreamingResponse
from backend.app.core.redis_keys import STREAM_TELEMETRY_SENSORY
from backend.app.realtime.websocket_manager import ws_manager
from backend.app.db.connections import check_database_health, get_redis_client
from backend.app.services.litellm_gateway import gateway_service
from backend.app.agents.orchestrator import visionos_agent_graph

logger = logging.getLogger("visionos.realtime.endpoints")
router = APIRouter(prefix="/realtime", tags=["Real-Time Engine"])


# =====================================================================
# WEBSOCKET FULL-DUPLEX COMMAND & TELEMETRY DECK
# =====================================================================

@router.websocket("/ws/executive")
async def websocket_executive_endpoint(websocket: WebSocket, client_id: Optional[str] = None):
    """Full-duplex WebSocket connection for executive operations and telemetry."""
    cid = client_id or str(uuid4())
    await ws_manager.connect(websocket, cid)

    # By default enroll in core telemetry and task updates
    ws_manager.subscribe_to_room(cid, "telemetry")
    ws_manager.subscribe_to_room(cid, "tasks")
    ws_manager.subscribe_to_room(cid, "approvals")

    try:
        # Send initial handshake packet
        await ws_manager.send_personal_message(
            {
                "type": "CONNECTION_ESTABLISHED",
                "client_id": cid,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "subscribed_rooms": ["telemetry", "tasks", "approvals"],
            },
            cid,
        )

        while True:
            raw_text = await websocket.receive_text()
            try:
                msg = json.loads(raw_text)
            except Exception:
                await ws_manager.send_personal_message(
                    {"type": "ERROR", "message": "Malformed JSON payload"}, cid
                )
                continue

            action = msg.get("action", "").upper()

            if action == "PING":
                await ws_manager.send_personal_message(
                    {"type": "PONG", "timestamp": datetime.now(timezone.utc).isoformat()}, cid
                )

            elif action == "SUBSCRIBE":
                room = msg.get("room", "")
                if ws_manager.subscribe_to_room(cid, room):
                    await ws_manager.send_personal_message(
                        {"type": "SUBSCRIBED", "room": room}, cid
                    )

            elif action == "UNSUBSCRIBE":
                room = msg.get("room", "")
                ws_manager.unsubscribe_from_room(cid, room)
                await ws_manager.send_personal_message(
                    {"type": "UNSUBSCRIBED", "room": room}, cid
                )

            elif action == "TRIGGER_TASK":
                # Asynchronously trigger LangGraph orchestrator with correlation ID
                task_data = msg.get("payload", {})
                task_id = str(task_data.get("task_id") or uuid4())
                asyncio.create_task(
                    _execute_agent_task_async(task_data, cid, task_id)
                )
                await ws_manager.send_personal_message(
                    {
                        "type": "TASK_INITIATED",
                        "task_id": task_id,
                        "client_task_id": task_data.get("client_task_id"),
                        "title": task_data.get("title", "Autonomous Task"),
                    },
                    cid,
                )

            elif action == "APPROVE_SOVEREIGN":
                approval_id = msg.get("approval_id")
                decision = msg.get("decision", "APPROVED")
                decided_at = datetime.now(timezone.utc).isoformat()
                canonical = json.dumps(
                    {
                        "approval_id": approval_id,
                        "decision": decision,
                        "decided_at": decided_at,
                        "client_id": cid,
                    },
                    sort_keys=True,
                )
                signature_sha256 = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
                logger.info(f"Sovereign decision received for {approval_id}: {decision}")
                await ws_manager.broadcast_to_room(
                    "approvals",
                    {
                        "type": "APPROVAL_RESOLVED",
                        "approval_id": approval_id,
                        "decision": decision,
                        "decided_at": decided_at,
                        "signature_sha256": signature_sha256,
                    },
                )

            else:
                await ws_manager.send_personal_message(
                    {"type": "UNKNOWN_ACTION", "action": action}, cid
                )

    except WebSocketDisconnect:
        ws_manager.disconnect(cid)
    except Exception as e:
        logger.error(f"WebSocket session error for {cid}: {e}", exc_info=True)
        ws_manager.disconnect(cid)


async def _execute_agent_task_async(
    task_payload: Dict[str, Any],
    client_id: str,
    task_id: Optional[str] = None,
) -> None:
    """Spawns LangGraph execution and broadcasts updates via WebSocket."""
    resolved_task_id = task_id or str(uuid4())
    initial_state = {
        "task_id": resolved_task_id,
        "title": task_payload.get("title", "Autonomous Directive"),
        "objective": task_payload.get("objective", "Execute high-level strategic directive."),
        "priority": task_payload.get("priority", "NORMAL"),
        "clearance": task_payload.get("clearance", "INTERNAL"),
        "verification_criteria": task_payload.get("verification_criteria", ["Produce verified operational artifacts"]),
        "active_agent": "EXECUTIVE_ORCHESTRATOR",
        "messages": [],
        "scratchpad": "",
        "intermediate_results": {},
        "requires_human_approval": False,
        "approval_status": "NONE",
        "verification_passed": False,
        "verification_critique": "",
        "iteration_count": 0,
        "max_iterations": 3,
        "final_output": None,
        "error": None,
    }

    try:
        await ws_manager.send_personal_message(
            {"type": "TASK_PROGRESS", "status": "PLANNING", "task_id": initial_state["task_id"]},
            client_id,
        )

        final_state = await visionos_agent_graph.ainvoke(
            initial_state,
            config={"configurable": {"thread_id": initial_state["task_id"]}},
        )

        await ws_manager.send_personal_message(
            {
                "type": "TASK_COMPLETED",
                "task_id": initial_state["task_id"],
                "deliverable": final_state.get("final_output"),
            },
            client_id,
        )
    except Exception as exc:
        logger.error(f"Async LangGraph execution error: {exc}", exc_info=True)
        await ws_manager.send_personal_message(
            {"type": "TASK_FAILED", "task_id": initial_state["task_id"], "error": str(exc)},
            client_id,
        )


# =====================================================================
# SERVER-SENT EVENTS (SSE) STREAMING ROUTES
# =====================================================================

@router.get("/sse/telemetry/stream", summary="Stream real-time system metrics via SSE")
async def sse_telemetry_stream():
    """Unidirectional event stream broadcasting continuous live metrics at 1Hz."""
    async def event_generator():
        try:
            while True:
                now_iso = datetime.now(timezone.utc).isoformat()
                try:
                    redis = get_redis_client()
                    entries = await redis.xrevrange(STREAM_TELEMETRY_SENSORY, count=1)
                    if entries:
                        entry_id, fields = entries[0]
                        metric_tick = {
                            "stream_id": entry_id,
                            "timestamp": fields.get("timestamp", now_iso),
                            "agent_id": fields.get("agent_id", "cluster"),
                            "cpu_usage_pct": float(fields.get("cpu_percent", 0.0)),
                            "memory_mb": float(fields.get("memory_mb", 0.0)),
                            "active_threads": int(fields.get("active_threads", 0)),
                            "token_velocity_per_sec": int(fields.get("in_flight_tokens", 0)),
                            "queue_depth": int(fields.get("queue_depth", 0)),
                            "error_rate": float(fields.get("error_rate", 0.0)),
                            "source": "redis_stream",
                        }
                    else:
                        metric_tick = {
                            "timestamp": now_iso,
                            "agent_id": "cluster",
                            "cpu_usage_pct": 0.0,
                            "memory_mb": 0.0,
                            "active_threads": 0,
                            "token_velocity_per_sec": 0,
                            "queue_depth": 0,
                            "error_rate": 0.0,
                            "source": "stream_empty",
                        }
                except Exception as redis_err:
                    logger.debug(f"Telemetry SSE Redis read unavailable: {redis_err}")
                    metric_tick = {
                        "timestamp": now_iso,
                        "source": "redis_unavailable",
                        "error": str(redis_err),
                    }
                yield f"event: telemetry\ndata: {json.dumps(metric_tick)}\n\n"
                await asyncio.sleep(1.0)
        except asyncio.CancelledError:
            pass

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/sse/system/health", summary="Continuous system health ticker via SSE")
async def sse_system_health():
    """SSE channel providing health and circuit breaker diagnostic pulse every 3 seconds."""
    async def health_generator():
        try:
            while True:
                db_health = await check_database_health()
                cb = gateway_service.circuit_breaker
                payload = {
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "databases": db_health,
                    "circuit_breaker": {
                        "open": cb.is_open,
                        "failure_count": cb.failure_count,
                    },
                    "status": "ONLINE" if not cb.is_open else "DEGRADED",
                }
                yield f"event: health_pulse\ndata: {json.dumps(payload)}\n\n"
                await asyncio.sleep(3.0)
        except asyncio.CancelledError:
            pass

    return StreamingResponse(
        health_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
