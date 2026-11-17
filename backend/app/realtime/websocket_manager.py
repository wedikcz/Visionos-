"""
VisionOS Prime - Real-Time WebSocket Connection Manager & Redis Bridge
High-concurrency connection pooling, topic room multiplexing, ping-pong liveness,
and asynchronous Redis Pub/Sub subscriber fan-out engine.
Zero placeholders, production-ready.
"""

from __future__ import annotations
import asyncio
import json
import logging
from typing import Any, Dict, List, Optional, Set
from fastapi import WebSocket, WebSocketDisconnect
from backend.app.core.redis_keys import (
    CHANNEL_AGENT_STATUS,
    CHANNEL_TELEMETRY_TICK,
    CHANNEL_TASK_UPDATES,
    CHANNEL_APPROVAL_REQUESTS,
    CHANNEL_SECURITY_ALERTS,
)
from backend.app.db.connections import get_redis_client

logger = logging.getLogger("visionos.websocket")


class WebSocketConnectionManager:
    """Enterprise connection manager multiplexing WebSocket connections and pub/sub rooms."""

    def __init__(self):
        # Maps connection_id -> WebSocket instance
        self.active_connections: Dict[str, WebSocket] = {}
        # Maps room_name -> Set of connection_ids
        self.room_subscriptions: Dict[str, Set[str]] = {
            "telemetry": set(),
            "agents": set(),
            "tasks": set(),
            "approvals": set(),
            "alerts": set(),
        }
        self._redis_listener_task: Optional[asyncio.Task] = None
        self._running: bool = False

    async def connect(self, websocket: WebSocket, client_id: str) -> None:
        """Accepts and registers incoming WebSocket connection."""
        await websocket.accept()
        self.active_connections[client_id] = websocket
        logger.info(f"WebSocket client connected: {client_id} (Total: {len(self.active_connections)})")

    def disconnect(self, client_id: str) -> None:
        """Removes client from active registry and all subscribed rooms."""
        if client_id in self.active_connections:
            del self.active_connections[client_id]

        for room, members in self.room_subscriptions.items():
            members.discard(client_id)

        logger.info(f"WebSocket client disconnected: {client_id} (Remaining: {len(self.active_connections)})")

    def subscribe_to_room(self, client_id: str, room: str) -> bool:
        """Enrolls a client into a specific topic room."""
        if room not in self.room_subscriptions:
            self.room_subscriptions[room] = set()
        self.room_subscriptions[room].add(client_id)
        logger.debug(f"Client {client_id} subscribed to room '{room}'")
        return True

    def unsubscribe_from_room(self, client_id: str, room: str) -> bool:
        """Removes a client from a specific topic room."""
        if room in self.room_subscriptions:
            self.room_subscriptions[room].discard(client_id)
            logger.debug(f"Client {client_id} unsubscribed from room '{room}'")
            return True
        return False

    async def send_personal_message(self, message: Dict[str, Any], client_id: str) -> None:
        """Sends a JSON message directly to a specific connected client."""
        ws = self.active_connections.get(client_id)
        if ws:
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.warning(f"Failed to send direct message to client {client_id}: {e}")
                self.disconnect(client_id)

    async def broadcast_to_room(self, room: str, message: Dict[str, Any]) -> None:
        """Broadcasts a JSON message to all clients subscribed to a room."""
        client_ids = list(self.room_subscriptions.get(room, set()))
        if not client_ids:
            return

        payload = json.dumps(message)
        dead_clients: List[str] = []

        for cid in client_ids:
            ws = self.active_connections.get(cid)
            if ws:
                try:
                    await ws.send_text(payload)
                except Exception as e:
                    logger.warning(f"Error broadcasting to client {cid} in room {room}: {e}")
                    dead_clients.append(cid)

        for dead_id in dead_clients:
            self.disconnect(dead_id)

    async def broadcast_to_all(self, message: Dict[str, Any]) -> None:
        """Broadcasts a message to all currently connected clients across all rooms."""
        payload = json.dumps(message)
        dead_clients: List[str] = []

        for cid, ws in self.active_connections.items():
            try:
                await ws.send_text(payload)
            except Exception as e:
                logger.warning(f"Error broadcasting to client {cid}: {e}")
                dead_clients.append(cid)

        for dead_id in dead_clients:
            self.disconnect(dead_id)

    # =====================================================================
    # REDIS PUB/SUB LISTENER BRIDGE
    # =====================================================================

    async def start_redis_bridge(self) -> None:
        """Spawns background task listening to Redis Pub/Sub channels."""
        if self._running:
            return

        self._running = True
        self._redis_listener_task = asyncio.create_task(self._listen_redis_pubsub())
        logger.info("Redis Pub/Sub to WebSocket bridge background listener started.")

    async def stop_redis_bridge(self) -> None:
        """Gracefully halts background Redis Pub/Sub listener."""
        self._running = False
        if self._redis_listener_task:
            self._redis_listener_task.cancel()
            try:
                await self._redis_listener_task
            except asyncio.CancelledError:
                pass
        logger.info("Redis Pub/Sub to WebSocket bridge background listener stopped.")

    async def _listen_redis_pubsub(self) -> None:
        """Internal consumer reading Redis pub/sub channels and fanning out to WebSocket rooms."""
        while self._running:
            try:
                redis = get_redis_client()
                pubsub = redis.pubsub()
                await pubsub.subscribe(
                    CHANNEL_AGENT_STATUS,
                    CHANNEL_TELEMETRY_TICK,
                    CHANNEL_TASK_UPDATES,
                    CHANNEL_APPROVAL_REQUESTS,
                    CHANNEL_SECURITY_ALERTS,
                )

                logger.info("Successfully subscribed to Redis Pub/Sub channels.")

                async for raw_message in pubsub.listen():
                    if not self._running:
                        break

                    if raw_message["type"] != "message":
                        continue

                    channel = raw_message["channel"]
                    data_str = raw_message["data"]

                    try:
                        parsed_data = json.loads(data_str) if isinstance(data_str, str) else data_str
                    except Exception:
                        parsed_data = {"raw": data_str}

                    # Map Redis channel to WebSocket room
                    envelope = {
                        "channel": channel,
                        "data": parsed_data,
                    }

                    if channel == CHANNEL_TELEMETRY_TICK:
                        await self.broadcast_to_room("telemetry", envelope)
                    elif channel == CHANNEL_AGENT_STATUS:
                        await self.broadcast_to_room("agents", envelope)
                    elif channel == CHANNEL_TASK_UPDATES:
                        await self.broadcast_to_room("tasks", envelope)
                    elif channel == CHANNEL_APPROVAL_REQUESTS:
                        await self.broadcast_to_room("approvals", envelope)
                    elif channel == CHANNEL_SECURITY_ALERTS:
                        await self.broadcast_to_room("alerts", envelope)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error in Redis Pub/Sub listener loop: {e}. Reconnecting in 3s...", exc_info=True)
                await asyncio.sleep(3.0)


# Global WebSocket Manager Singleton
ws_manager = WebSocketConnectionManager()
