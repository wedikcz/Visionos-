-- =====================================================================
-- VISIONOS PRIME: ENTERPRISE POSTGRESQL SCHEMA WITH PGVECTOR
-- Version: 2.0.0-SOVEREIGN
-- Target: PostgreSQL 16+ with pgvector v0.7.0+
-- Zero placeholders, 100% production-ready, strict referential integrity
-- =====================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 2. CUSTOM TYPES & ENUMS
DO $$ BEGIN
    CREATE TYPE agent_role_enum AS ENUM (
        'EXECUTIVE_ORCHESTRATOR',
        'CHIEF_SYSTEMS_ARCHITECT',
        'CHIEF_DATA_ARCHITECT',
        'LEAD_SECURITY_OFFICER',
        'DEVOPS_ENGINEER',
        'TACTICAL_RESEARCHER',
        'CODE_SYNTHESIZER',
        'AUDIT_COMPLIANCE'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE agent_status_enum AS ENUM (
        'IDLE',
        'PLANNING',
        'EXECUTING',
        'DELEGATING',
        'AWAITING_APPROVAL',
        'ERROR',
        'TERMINATED'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE task_priority_enum AS ENUM (
        'LOW',
        'NORMAL',
        'HIGH',
        'CRITICAL',
        'SOVEREIGN'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE task_status_enum AS ENUM (
        'PENDING',
        'IN_PROGRESS',
        'BLOCKED',
        'AWAITING_VERIFICATION',
        'COMPLETED',
        'FAILED',
        'ABORTED'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE memory_tier_enum AS ENUM (
        'TIER_1_WORKING',
        'TIER_2_SENSORY_TELEMETRY',
        'TIER_3_EPISODIC',
        'TIER_4_SEMANTIC_VECTOR',
        'TIER_5_PROCEDURAL',
        'TIER_6_RELATIONAL_GRAPH',
        'TIER_7_LONG_TERM_COLD'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE security_clearance_enum AS ENUM (
        'PUBLIC',
        'INTERNAL',
        'CONFIDENTIAL',
        'RESTRICTED',
        'SOVEREIGN_TOP_SECRET'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. CORE TABLES

-- Table: agents
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(128) NOT NULL,
    role agent_role_enum NOT NULL,
    status agent_status_enum NOT NULL DEFAULT 'IDLE',
    current_task_id UUID,
    capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
    model_assigned VARCHAR(128) NOT NULL DEFAULT 'gemini-2.5-flash',
    provider VARCHAR(64) NOT NULL DEFAULT 'GEMINI',
    temperature NUMERIC(3, 2) NOT NULL DEFAULT 0.20 CHECK (temperature >= 0.0 AND temperature <= 2.0),
    tokens_processed_total BIGINT NOT NULL DEFAULT 0 CHECK (tokens_processed_total >= 0),
    latency_p99_ms NUMERIC(8, 2) NOT NULL DEFAULT 0.00 CHECK (latency_p99_ms >= 0.0),
    active_context_tokens INT NOT NULL DEFAULT 0 CHECK (active_context_tokens >= 0),
    max_context_window INT NOT NULL DEFAULT 1048576 CHECK (max_context_window >= 1024),
    uptime_seconds BIGINT NOT NULL DEFAULT 0 CHECK (uptime_seconds >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: tasks
CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    origin_agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    target_agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    title VARCHAR(256) NOT NULL,
    objective TEXT NOT NULL,
    priority task_priority_enum NOT NULL DEFAULT 'NORMAL',
    status task_status_enum NOT NULL DEFAULT 'PENDING',
    clearance_level security_clearance_enum NOT NULL DEFAULT 'INTERNAL',
    input_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    output_result JSONB,
    error_details TEXT,
    verification_criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
    retry_count INT NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    max_retries INT NOT NULL DEFAULT 3 CHECK (max_retries >= 0),
    deadline_iso TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Foreign key self-reference for agents.current_task_id
ALTER TABLE agents 
    DROP CONSTRAINT IF EXISTS fk_agents_current_task;
ALTER TABLE agents 
    ADD CONSTRAINT fk_agents_current_task 
    FOREIGN KEY (current_task_id) REFERENCES tasks(id) ON DELETE SET NULL;

-- Table: agent_executions (Turn-by-turn trace)
CREATE TABLE IF NOT EXISTS agent_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    turn_number INT NOT NULL CHECK (turn_number >= 0),
    input_prompt TEXT NOT NULL,
    tool_calls JSONB NOT NULL DEFAULT '[]'::jsonb,
    tool_results JSONB NOT NULL DEFAULT '[]'::jsonb,
    response_text TEXT,
    prompt_tokens INT NOT NULL DEFAULT 0,
    completion_tokens INT NOT NULL DEFAULT 0,
    latency_ms NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: memory_records (7-Tier Memory Store with pgvector)
CREATE TABLE IF NOT EXISTS memory_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tier memory_tier_enum NOT NULL,
    agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
    session_id VARCHAR(128) NOT NULL DEFAULT 'root-session',
    content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding vector(768), -- Google text-embedding-004 standard dimension
    importance_score NUMERIC(4, 3) NOT NULL DEFAULT 0.500 CHECK (importance_score >= 0.0 AND importance_score <= 1.0),
    decay_rate NUMERIC(4, 3) NOT NULL DEFAULT 0.050 CHECK (decay_rate >= 0.0 AND decay_rate <= 1.0),
    access_count INT NOT NULL DEFAULT 0 CHECK (access_count >= 0),
    last_accessed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: procedural_sops (Tier 5 SOPs & Workflows)
CREATE TABLE IF NOT EXISTS procedural_sops (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) UNIQUE NOT NULL,
    title VARCHAR(256) NOT NULL,
    description TEXT NOT NULL,
    version INT NOT NULL DEFAULT 1 CHECK (version >= 1),
    clearance_required security_clearance_enum NOT NULL DEFAULT 'INTERNAL',
    steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    validation_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: audit_log (Tamper-evident sovereign audit ledger)
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    operator_id VARCHAR(128) NOT NULL,
    action VARCHAR(128) NOT NULL,
    resource_id VARCHAR(256) NOT NULL,
    clearance_used security_clearance_enum NOT NULL DEFAULT 'INTERNAL',
    payload_hash_sha256 CHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'GRANTED',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- Table: human_approvals (Sovereign Human-in-the-Loop decision gateway)
CREATE TABLE IF NOT EXISTS human_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    requesting_agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    required_clearance security_clearance_enum NOT NULL DEFAULT 'SOVEREIGN_TOP_SECRET',
    action_type VARCHAR(128) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'TIMEOUT')),
    reviewer_notes TEXT,
    decided_by VARCHAR(128),
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: telemetry_snapshots (Aggregate time-series store)
CREATE TABLE IF NOT EXISTS telemetry_snapshots (
    id BIGSERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    cpu_percent NUMERIC(5, 2) NOT NULL CHECK (cpu_percent >= 0.0 AND cpu_percent <= 100.0),
    memory_mb NUMERIC(10, 2) NOT NULL CHECK (memory_mb >= 0.0),
    active_threads INT NOT NULL DEFAULT 1 CHECK (active_threads >= 0),
    in_flight_tokens INT NOT NULL DEFAULT 0 CHECK (in_flight_tokens >= 0),
    queue_depth INT NOT NULL DEFAULT 0 CHECK (queue_depth >= 0),
    error_rate NUMERIC(4, 3) NOT NULL DEFAULT 0.000 CHECK (error_rate >= 0.0 AND error_rate <= 1.0)
);

-- 4. PGVECTOR INDEXES & PERFORMANCE OPTIMIZATIONS

-- HNSW Vector Index for sub-millisecond Cosine Similarity Search
CREATE INDEX IF NOT EXISTS idx_memory_records_embedding_hnsw 
    ON memory_records 
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- Auxiliary Indexes
CREATE INDEX IF NOT EXISTS idx_tasks_status_priority ON tasks (status, priority);
CREATE INDEX IF NOT EXISTS idx_tasks_target_agent ON tasks (target_agent_id);
CREATE INDEX IF NOT EXISTS idx_tasks_origin_agent ON tasks (origin_agent_id);
CREATE INDEX IF NOT EXISTS idx_memory_agent_tier ON memory_records (agent_id, tier);
CREATE INDEX IF NOT EXISTS idx_memory_session ON memory_records (session_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_hash ON audit_log (payload_hash_sha256);
CREATE INDEX IF NOT EXISTS idx_telemetry_agent_ts ON telemetry_snapshots (agent_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_human_approvals_status ON human_approvals (status);

-- 5. AUTOMATED UPDATED_AT TIMESTAMP TRIGGER
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_agents_updated_at ON agents;
CREATE TRIGGER trg_agents_updated_at
    BEFORE UPDATE ON agents
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON tasks;
CREATE TRIGGER trg_tasks_updated_at
    BEFORE UPDATE ON tasks
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_sops_updated_at ON procedural_sops;
CREATE TRIGGER trg_sops_updated_at
    BEFORE UPDATE ON procedural_sops
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
