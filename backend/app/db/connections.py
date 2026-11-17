"""
VisionOS Prime - Database Connections & Session Management
Asynchronous connection pooling and health checks for PostgreSQL (asyncpg), Neo4j, and Redis.
Zero placeholders, production-ready.
"""

from typing import AsyncGenerator, Optional
import logging
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    AsyncEngine,
    create_async_engine,
    async_sessionmaker,
)
from sqlalchemy import text
from neo4j import AsyncGraphDatabase, AsyncDriver
import redis.asyncio as aioredis
from backend.app.core.config import settings

logger = logging.getLogger("visionos.db")

# =====================================================================
# GLOBAL CONNECTION HANDLES
# =====================================================================
postgres_engine: Optional[AsyncEngine] = None
postgres_session_factory: Optional[async_sessionmaker[AsyncSession]] = None
neo4j_driver: Optional[AsyncDriver] = None
redis_client: Optional[aioredis.Redis] = None


# =====================================================================
# INITIALIZATION & TEARDOWN
# =====================================================================
async def init_databases() -> None:
    """Initializes connection pools for PostgreSQL, Neo4j, and Redis."""
    global postgres_engine, postgres_session_factory, neo4j_driver, redis_client

    logger.info("Initializing VisionOS Prime database connection pools...")

    # 1. PostgreSQL + pgvector
    try:
        postgres_engine = create_async_engine(
            settings.POSTGRES_ASYNC_URI,
            pool_size=settings.POSTGRES_POOL_MIN_SIZE,
            max_overflow=settings.POSTGRES_POOL_MAX_SIZE - settings.POSTGRES_POOL_MIN_SIZE,
            pool_pre_ping=True,
            pool_recycle=1800,
            echo=settings.DEBUG,
        )
        postgres_session_factory = async_sessionmaker(
            bind=postgres_engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autoflush=False,
        )
        logger.info("PostgreSQL async engine pool initialized successfully.")
    except Exception as e:
        logger.error(f"Failed to initialize PostgreSQL pool: {e}")

    # 2. Neo4j Async Graph Driver
    try:
        neo4j_driver = AsyncGraphDatabase.driver(
            settings.NEO4J_URI,
            auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD),
            max_connection_pool_size=settings.NEO4J_MAX_CONNECTION_POOL_SIZE,
        )
        logger.info("Neo4j async graph driver initialized successfully.")
    except Exception as e:
        logger.error(f"Failed to initialize Neo4j driver: {e}")

    # 3. Redis Async Connection Pool
    try:
        redis_client = aioredis.from_url(
            settings.REDIS_ASYNC_URL,
            max_connections=settings.REDIS_POOL_MAX_CONNECTIONS,
            decode_responses=True,
            health_check_interval=30,
        )
        logger.info("Redis async client initialized successfully.")
    except Exception as e:
        logger.error(f"Failed to initialize Redis client: {e}")


async def close_databases() -> None:
    """Closes all active database connection pools gracefully."""
    global postgres_engine, neo4j_driver, redis_client
    logger.info("Closing all VisionOS Prime database connection pools...")

    if postgres_engine:
        await postgres_engine.dispose()
        logger.info("PostgreSQL connection pool disposed.")

    if neo4j_driver:
        await neo4j_driver.close()
        logger.info("Neo4j driver closed.")

    if redis_client:
        await redis_client.close()
        logger.info("Redis connection pool closed.")


# =====================================================================
# FASTAPI DEPENDENCIES & HELPERS
# =====================================================================
async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """Dependency providing transactional async database session."""
    if postgres_session_factory is None:
        raise RuntimeError("PostgreSQL session factory is not initialized.")
    async with postgres_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


def get_neo4j_driver() -> AsyncDriver:
    """Dependency providing Neo4j async graph driver."""
    if neo4j_driver is None:
        raise RuntimeError("Neo4j driver is not initialized.")
    return neo4j_driver


def get_redis_client() -> aioredis.Redis:
    """Dependency providing Redis async client."""
    if redis_client is None:
        raise RuntimeError("Redis client is not initialized.")
    return redis_client


# =====================================================================
# SYSTEM HEALTH PROBES
# =====================================================================
async def check_database_health() -> dict[str, str]:
    """Inspects live connectivity for PostgreSQL, Neo4j, and Redis."""
    health = {
        "postgres": "OFFLINE",
        "neo4j": "OFFLINE",
        "redis": "OFFLINE",
    }

    # Probe Postgres
    if postgres_engine:
        try:
            async with postgres_engine.connect() as conn:
                await conn.execute(text("SELECT 1;"))
            health["postgres"] = "CONNECTED"
        except Exception as e:
            logger.warning(f"Postgres health check failed: {e}")
            health["postgres"] = "DEGRADED"

    # Probe Neo4j
    if neo4j_driver:
        try:
            async with neo4j_driver.session(database=settings.NEO4J_DATABASE) as session:
                result = await session.run("RETURN 1 AS ping")
                record = await result.single()
                if record and record["ping"] == 1:
                    health["neo4j"] = "CONNECTED"
        except Exception as e:
            logger.warning(f"Neo4j health check failed: {e}")
            health["neo4j"] = "DEGRADED"

    # Probe Redis
    if redis_client:
        try:
            ping_resp = await redis_client.ping()
            if ping_resp:
                health["redis"] = "CONNECTED"
        except Exception as e:
            logger.warning(f"Redis health check failed: {e}")
            health["redis"] = "DEGRADED"

    return health
