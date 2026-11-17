# VisionOS Prime — Final Source Code Tree Directory Layout
## Comprehensive Production Manifest | Release: v2.0-SOVEREIGN

```
/
├── .env.example                               # Production environment variables specification
├── docker-compose.yml                         # Multi-service production Docker Compose definition
├── index.html                                 # HTML5 entry point synced with metadata.json
├── metadata.json                              # App metadata & major capabilities
├── package.json                               # React 19, Tailwind CSS v4, Zustand, Cytoscape
├── tsconfig.json                              # TypeScript strict configuration
├── vite.config.ts                             # Vite configuration with Tailwind CSS v4 plugin
│
├── backend/                                   # Production FastAPI Backend Runtime
│   └── app/
│       ├── main.py                            # FastAPI lifespan manager, CORS & health probes
│       ├── core/
│       │   ├── config.py                      # Pydantic Settings v2 configuration management
│       │   └── redis_keys.py                  # Redis keyspace, stream definitions & TTLs
│       ├── db/
│       │   └── connections.py                 # Async pools for Postgres (asyncpg), Neo4j & Redis
│       ├── domain/
│       │   └── models.py                      # Pydantic v2 core domain models & enums
│       ├── protocols/
│       │   └── a2a.py                         # Agent-to-Agent cryptographic protocol envelopes
│       ├── memory/
│       │   └── engine.py                      # 7-Tier Cognitive Memory Engine coordinator
│       ├── services/
│       │   └── litellm_gateway.py             # LiteLLM gateway with sovereign Ollama circuit breaker
│       ├── agents/
│       │   ├── orchestrator.py                # LangGraph StateGraph multi-agent orchestrator
│       │   └── tools/
│       │       └── registry.py                # MCP-compatible skill registry & clearance checks
│       ├── realtime/
│       │   └── websocket_manager.py           # WebSocket room manager & Redis Pub/Sub bridge
│       └── api/
│           └── v1/
│               └── endpoints/
│                   ├── gateway.py             # Chat completions, SSE streams & embeddings
│                   └── realtime.py            # WebSockets & SSE telemetry broadcast routes
│
├── database/                                  # Database Schemas & Queries
│   ├── postgres/
│   │   └── init_schema.sql                    # PostgreSQL 16 schema with pgvector HNSW index
│   ├── neo4j/
│   │   └── schema_and_queries.cyp             # Neo4j Cypher constraints, seeds & APOC queries
│   └── redis/
│       └── keyspace_design.md                 # Redis keyspace directory, streams & eviction rules
│
├── src/                                       # React 19 Executive Operating System Frontend
│   ├── main.tsx                               # Application bootstrap & DOM mount
│   ├── App.tsx                                # Main application shell, views & modal coordinator
│   ├── index.css                              # Tailwind CSS v4 global styling
│   ├── types/
│   │   └── domain.ts                          # TypeScript domain models (1:1 with Pydantic)
│   ├── store/
│   │   └── visionosStore.ts                   # Zustand global state store & simulated seeds
│   ├── api/
│   │   └── client.ts                          # Strongly-typed HTTP API client
│   ├── hooks/
│   │   └── useRealtimeStream.ts               # WebSocket / SSE real-time stream connector
│   └── components/
│       ├── layout/
│       │   ├── Header.tsx                     # Top executive banner, status pills & search button
│       │   └── Sidebar.tsx                    # Navigation links & active swarm monitor
│       ├── deck/
│       │   └── CommandDeck.tsx                # Primary executive KPIs & directive dispatcher
│       ├── graph/
│       │   └── CytoscapeGraphExplorer.tsx     # Interactive Cytoscape.js canvas & inspector
│       ├── telemetry/
│       │   └── LiveTelemetryConsole.tsx       # Live terminal stream & circuit breaker override
│       ├── modals/
│       │   ├── SovereignApprovalModal.tsx     # Human-in-the-Loop high-clearance approval gate
│       │   └── GlobalSearchModal.tsx          # Omnisearch modal triggered via Ctrl+K / Cmd+K
│       └── views/
│           ├── GraphExplorerView.tsx          # Graph explorer view wrapper
│           ├── SwarmMatrixView.tsx            # Agent swarm contract & model roster view
│           ├── MemoryFabricView.tsx           # 7-Tier cognitive memory navigator
│           ├── AuditLedgerView.tsx            # Cryptographic SHA-256 audit ledger
│           └── SystemHealthView.tsx           # Live telemetry & circuit breaker view
│
├── deploy/                                    # Deployment & Infrastructure
│   └── kubernetes/
│       └── visionos-prime.yaml                # Kubernetes manifests (Deployments, Services, Config)
│
├── scripts/                                   # Operational Scripts
│   └── launch.sh                              # Master cluster launch & bootstrap script
│
└── docs/                                      # Architecture & Phase Documentation
    ├── PHASE_1_PRD_AND_ARCHITECTURE.md        # PRD, stakeholder personas & Mermaid architecture
    └── FINAL_SOURCE_TREE.md                   # Complete source code tree & module registry
```
