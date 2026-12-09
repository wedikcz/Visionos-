"""
VisionOS Prime - Spatial Vision API Endpoints
REST endpoints for CameraX frame analysis, gesture recognition, and RLVision evaluations.
Zero placeholders, production-ready.
"""

from fastapi import APIRouter, HTTPException, status
from backend.app.services.spatial_vision_service import (
    spatial_vision_service,
    SpatialFramePayload,
    SpatialAnalysisResult,
)

router = APIRouter(prefix="/spatial", tags=["Spatial Vision & RLVision"])


@router.post(
    "/analyze",
    response_model=SpatialAnalysisResult,
    status_code=status.HTTP_200_OK,
    summary="Analyze CameraX frame and spatial interactions via RLVision",
)
async def analyze_spatial_interaction(payload: SpatialFramePayload) -> SpatialAnalysisResult:
    try:
        return await spatial_vision_service.analyze_spatial_frame(payload)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Spatial vision analysis failed: {str(exc)}",
        )
