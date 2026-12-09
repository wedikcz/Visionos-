"""
VisionOS Prime - Production FastAPI Application Entry Point
Async lifespan management, CORS security, multi-provider model routing, and database health probes.
Zero placeholders, production-ready.
"""

from contextlib import asynccontextmanager
import logging
import time
from uuid import uuid4
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from backend.app.core.config import settings
from backend.app.db.connections import init_databases, close_databases, check_database_health
from backend.app.services.litellm_gateway import gateway_service
from backend.app.api.v1.endpoints import gateway, realtime, spatial
from backend.app.realtime.websocket_manager import ws_manager

# Configure Enterprise Structured Logging
logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
)
logger = logging.getLogger("visionos.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle manager handling startup initialization and graceful shutdown."""
    logger.info(f"Starting {settings.APP_NAME} v{settings.APP_VERSION} [{settings.ENVIRONMENT}]")
    await init_databases()
    await ws_manager.start_redis_bridge()
    yield
    logger.info("Initiating graceful shutdown of VisionOS Prime...")
    await ws_manager.stop_redis_bridge()
    await close_databases()
    logger.info("Shutdown complete.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Enterprise-grade AI Executive Operating System featuring autonomous multi-agent orchestration.",
    docs_url="/docs" if settings.ENVIRONMENT != "production" else None,
    redoc_url="/redoc" if settings.ENVIRONMENT != "production" else None,
    lifespan=lifespan,
)

# CORS Middleware Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_process_time_and_audit_header(request: Request, call_next):
    """Instruments every incoming HTTP request with high-resolution latency tracking."""
    start_time = time.perf_counter()
    request_id = str(uuid4())
    request.state.request_id = request_id

    response = await call_next(request)

    process_time_ms = (time.perf_counter() - start_time) * 1000.0
    response.headers["X-Process-Time-Ms"] = f"{process_time_ms:.2f}"
    response.headers["X-VisionOS-Trace-Id"] = request_id
    return response


# Global Exception Handler
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    trace_id = getattr(request.state, "request_id", str(uuid4()))
    logger.error(f"Unhandled Exception [Trace: {trace_id}]: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": "Internal Server Error",
            "message": "An unexpected error occurred during execution.",
            "trace_id": trace_id,
        },
    )


# Root Health & Diagnostics Probes
@app.get("/health", tags=["System Health"], status_code=status.HTTP_200_OK)
async def health_check():
    """Real-time diagnostic probe testing all persistence backends and model gateways."""
    db_health = await check_database_health()
    cb = gateway_service.circuit_breaker

    overall_status = "HEALTHY"
    if any(state == "DEGRADED" for state in db_health.values()) or cb.is_open:
        overall_status = "DEGRADED"
    if all(state == "OFFLINE" for state in db_health.values()):
        overall_status = "UNHEALTHY"

    return {
        "status": overall_status,
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "databases": db_health,
        "gateway": {
            "status": "DEGRADED" if cb.is_open else "ONLINE",
            "circuit_breaker_open": cb.is_open,
            "failure_count": cb.failure_count,
            "primary_model": settings.PRIMARY_ROUTING_MODEL,
            "fallback_model": settings.FALLBACK_LOCAL_MODEL,
        },
    }


@app.get("/", tags=["Executive Info"])
async def root():
    return {
        "system": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "classification": "SOVEREIGN_RESTRICTED",
        "status": "ACTIVE_OPERATIONAL",
    }


# Mount API Version 1 Routers
app.include_router(gateway.router, prefix="/api/v1")
app.include_router(realtime.router, prefix="/api/v1")
app.include_router(spatial.router, prefix="/api/v1")
