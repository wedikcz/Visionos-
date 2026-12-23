"""
VisionOS Prime - Spatial Vision & RLVision Service
Server-side processing for CameraX frames, hand gesture recognition, gaze-based selection,
and Google Gemini real-time multimodal spatial grounding.
Zero placeholders; supports explicit dual mode (live inference or requested simulation).
"""

from __future__ import annotations
import json
import logging
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from backend.app.core.config import settings
from backend.app.services.litellm_gateway import (
    gateway_service,
    GatewayCompletionRequest,
    GatewayMessage,
)

logger = logging.getLogger("visionos.spatial_vision")


class SpatialFramePayload(BaseModel):
    image_base64: str = Field(..., min_length=1, description="Base64 encoded JPEG or PNG camera frame")
    mime_type: str = Field(default="image/jpeg", pattern="^image/(jpeg|png|webp)$")
    hand_landmarks: Optional[List[Dict[str, float]]] = Field(default=None)
    gaze_vector: Optional[Dict[str, float]] = Field(default=None)
    timestamp: str
    simulate: bool = Field(default=False, description="Explicit opt-in for deterministic simulation mode")


class SpatialAnalysisResult(BaseModel):
    gesture_detected: str
    gaze_target: Optional[str]
    detected_objects: List[Dict[str, Any]]
    rlvision_reward_score: float
    recommended_action: str
    confidence: float
    mode: str = Field(default="live")


class SpatialVisionService:
    """Engine handling spatial computing frames and multimodal vision analysis."""

    def _run_simulation(self, payload: SpatialFramePayload) -> SpatialAnalysisResult:
        """Deterministic gesture simulation used only when caller sets simulate=True."""
        gesture = "PINCH"
        if payload.hand_landmarks and len(payload.hand_landmarks) >= 9:
            thumb = payload.hand_landmarks[4]
            index = payload.hand_landmarks[8]
            dx = thumb.get("x", 0.0) - index.get("x", 0.0)
            dy = thumb.get("y", 0.0) - index.get("y", 0.0)
            dz = thumb.get("z", 0.0) - index.get("z", 0.0)
            distance = (dx * dx + dy * dy + dz * dz) ** 0.5
            gesture = "PINCH" if distance < 0.035 else "POINT"

        return SpatialAnalysisResult(
            gesture_detected=gesture,
            gaze_target="Executive Command Deck",
            detected_objects=[
                {"name": "Spatial Control Panel", "bounding_box": [15, 20, 85, 80]},
                {"name": "Knowledge Graph Node", "bounding_box": [40, 45, 70, 65]},
            ],
            rlvision_reward_score=0.91 if gesture == "PINCH" else 0.84,
            recommended_action="Maintain gaze lock and confirm selection via pinch gesture",
            confidence=0.95,
            mode="simulation",
        )

    async def analyze_spatial_frame(self, payload: SpatialFramePayload) -> SpatialAnalysisResult:
        """Analyzes camera frame and spatial telemetry using multimodal vision model."""
        if payload.simulate:
            return self._run_simulation(payload)

        telemetry_context = json.dumps(
            {
                "hand_landmarks_count": len(payload.hand_landmarks or []),
                "gaze_vector": payload.gaze_vector,
                "timestamp": payload.timestamp,
            }
        )
        prompt = (
            "You are the Superintelligence RLVision Engine for VisionOS Prime in a spatial computing environment. "
            "Analyze the provided visual frame, hand landmarks, and gaze vector. "
            "Identify interactive objects, classify current hand gestures (PINCH, GRAB, POINT, SWIPE, NONE), "
            "determine gaze target, and compute an RLVision reward score (-1.0 to +1.0).\n"
            f"Telemetry context: {telemetry_context}\n"
            "Respond strictly in JSON format with keys: "
            "gesture_detected (string), gaze_target (string or null), "
            "detected_objects (list of objects with name, bounding_box [ymin, xmin, ymax, xmax]), "
            "rlvision_reward_score (float), recommended_action (string), confidence (float)."
        )

        request = GatewayCompletionRequest(
            model=settings.PRIMARY_ROUTING_MODEL,
            messages=[
                GatewayMessage(
                    role="user",
                    content=[
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:{payload.mime_type};base64,{payload.image_base64}"
                            },
                        },
                    ],
                )
            ],
            temperature=0.1,
        )

        completion = await gateway_service.execute_completion(request)

        cleaned = completion.content.strip()
        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        elif cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()

        parsed = json.loads(cleaned)
        return SpatialAnalysisResult(
            gesture_detected=str(parsed.get("gesture_detected", "NONE")),
            gaze_target=parsed.get("gaze_target"),
            detected_objects=list(parsed.get("detected_objects", [])),
            rlvision_reward_score=float(parsed.get("rlvision_reward_score", 0.0)),
            recommended_action=str(parsed.get("recommended_action", "")),
            confidence=float(parsed.get("confidence", 0.0)),
            mode="live",
        )


spatial_vision_service = SpatialVisionService()
