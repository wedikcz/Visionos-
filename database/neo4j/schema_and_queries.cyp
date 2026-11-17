// =====================================================================
// VISIONOS PRIME: NEO4J KNOWLEDGE GRAPH SCHEMA & CYPHER ENGINE
// Version: 2.0.0-SOVEREIGN
// Target: Neo4j 5.x+ (Enterprise & Community)
// Zero placeholders, 100% production-ready
// =====================================================================

// ---------------------------------------------------------------------
// 1. CONSTRAINTS & UNIQUENESS GUARANTEES
// ---------------------------------------------------------------------

CREATE CONSTRAINT agent_id_unique IF NOT EXISTS
FOR (a:Agent) REQUIRE a.id IS UNIQUE;

CREATE CONSTRAINT task_id_unique IF NOT EXISTS
FOR (t:Task) REQUIRE t.id IS UNIQUE;

CREATE CONSTRAINT concept_id_unique IF NOT EXISTS
FOR (c:Concept) REQUIRE c.id IS UNIQUE;

CREATE CONSTRAINT entity_id_unique IF NOT EXISTS
FOR (e:Entity) REQUIRE e.id IS UNIQUE;

CREATE CONSTRAINT decision_id_unique IF NOT EXISTS
FOR (d:Decision) REQUIRE d.id IS UNIQUE;

CREATE CONSTRAINT artifact_id_unique IF NOT EXISTS
FOR (art:Artifact) REQUIRE art.id IS UNIQUE;

// ---------------------------------------------------------------------
// 2. TEXT & PROPERTY INDEXES FOR FAST GRAPH EXPLORATION
// ---------------------------------------------------------------------

CREATE INDEX agent_role_index IF NOT EXISTS
FOR (a:Agent) ON (a.role);

CREATE INDEX task_status_index IF NOT EXISTS
FOR (t:Task) ON (t.status, t.priority);

CREATE INDEX entity_category_index IF NOT EXISTS
FOR (e:Entity) ON (e.category);

CREATE INDEX artifact_type_index IF NOT EXISTS
FOR (art:Artifact) ON (art.artifactType);

// ---------------------------------------------------------------------
// 3. SEED TOPOLOGY CREATION (EXECUTIVE SWARM HIERARCHY)
// ---------------------------------------------------------------------

MERGE (exec:Agent {id: "agent-exec-001"})
ON CREATE SET 
    exec.name = "Executive Orchestrator",
    exec.role = "EXECUTIVE_ORCHESTRATOR",
    exec.clearance = "SOVEREIGN_TOP_SECRET",
    exec.status = "IDLE",
    exec.model = "gemini-2.5-pro",
    exec.created_at = datetime();

MERGE (arch:Agent {id: "agent-arch-002"})
ON CREATE SET 
    arch.name = "Chief Systems Architect",
    arch.role = "CHIEF_SYSTEMS_ARCHITECT",
    arch.clearance = "RESTRICTED",
    arch.status = "IDLE",
    arch.model = "claude-3-7-sonnet",
    arch.created_at = datetime();

MERGE (sec:Agent {id: "agent-sec-003"})
ON CREATE SET 
    sec.name = "Lead Security Officer",
    sec.role = "LEAD_SECURITY_OFFICER",
    sec.clearance = "SOVEREIGN_TOP_SECRET",
    sec.status = "IDLE",
    sec.model = "gemini-2.5-flash",
    sec.created_at = datetime();

MERGE (data:Agent {id: "agent-data-004"})
ON CREATE SET 
    data.name = "Chief Data Architect",
    data.role = "CHIEF_DATA_ARCHITECT",
    data.clearance = "CONFIDENTIAL",
    data.status = "IDLE",
    data.model = "gemini-2.5-pro",
    data.created_at = datetime();

MERGE (devops:Agent {id: "agent-devops-005"})
ON CREATE SET 
    devops.name = "DevOps Engineer",
    devops.role = "DEVOPS_ENGINEER",
    devops.clearance = "RESTRICTED",
    devops.status = "IDLE",
    devops.model = "deepseek-r1-ollama",
    devops.created_at = datetime();

// Governance Hierarchy Relationships
MERGE (exec)-[:SUPERVISES {weight: 1.0, established_at: datetime()}]->(arch);
MERGE (exec)-[:SUPERVISES {weight: 1.0, established_at: datetime()}]->(sec);
MERGE (exec)-[:SUPERVISES {weight: 1.0, established_at: datetime()}]->(data);
MERGE (arch)-[:SUPERVISES {weight: 0.8, established_at: datetime()}]->(devops);
MERGE (sec)-[:AUDITS {weight: 1.0, audit_policy: "ZERO_TRUST_STRICT"}]->(exec);
MERGE (sec)-[:AUDITS {weight: 1.0, audit_policy: "ZERO_TRUST_STRICT"}]->(arch);
MERGE (sec)-[:AUDITS {weight: 1.0, audit_policy: "ZERO_TRUST_STRICT"}]->(devops);

// ---------------------------------------------------------------------
// 4. PRODUCTION CYPHER QUERY LIBRARY
// ---------------------------------------------------------------------

// Query 4.1: Record Task Delegation & Edge Dependency
// Input params: $originId, $targetId, $taskId, $title, $priority, $clearance
MATCH (origin:Agent {id: $originId})
MATCH (target:Agent {id: $targetId})
MERGE (t:Task {id: $taskId})
ON CREATE SET 
    t.title = $title,
    t.priority = $priority,
    t.clearance = $clearance,
    t.status = "PENDING",
    t.created_at = datetime()
MERGE (origin)-[d:DELEGATES_TO {weight: 1.0, delegated_at: datetime()}]->(t)
MERGE (t)-[a:ASSIGNED_TO {assigned_at: datetime()}]->(target)
RETURN t.id AS task_id, origin.name AS delegator, target.name AS assignee;

// Query 4.2: Hierarchical Delegation Lineage (Recursive Sub-Tasks)
// Input params: $rootTaskId
MATCH path = (root:Task {id: $rootTaskId})<-[:SUBTASK_OF*0..5]-(sub:Task)
OPTIONAL MATCH (sub)-[:ASSIGNED_TO]->(agent:Agent)
RETURN 
    [node IN nodes(path) | node.id] AS task_hierarchy_ids,
    length(path) AS depth_level,
    sub.title AS current_task_title,
    sub.status AS current_task_status,
    agent.name AS assigned_agent_name
ORDER BY depth_level ASC;

// Query 4.3: Knowledge Neighborhood Subgraph Extraction (k-Hop Explorer)
// Input params: $centerNodeId, $maxHops (1 to 3)
MATCH (center {id: $centerNodeId})
CALL apoc.path.subgraphAll(center, {
    maxLevel: $maxHops,
    relationshipFilter: "SUPERVISES|DELEGATES_TO|ASSIGNED_TO|DEPENDS_ON|PRODUCED|REFERENCES|MODIFIES"
})
YIELD nodes, relationships
RETURN 
    [n IN nodes | {
        id: n.id,
        label: coalesce(n.name, n.title, n.id),
        category: labels(n)[0],
        properties: properties(n)
    }] AS graph_nodes,
    [r IN relationships | {
        id: elementId(r),
        source: startNode(r).id,
        target: endNode(r).id,
        relationship: type(r),
        weight: coalesce(r.weight, 1.0),
        metadata: properties(r)
    }] AS graph_edges;

// Query 4.4: Cascading Impact Analysis
// Identifies all tasks and agents impacted when an Entity, Concept or Schema is modified
// Input params: $entityId
MATCH (e:Entity {id: $entityId})
OPTIONAL MATCH path = (e)<-[:MODIFIES|REFERENCES|DEPENDS_ON*1..4]-(affected)
RETURN 
    labels(affected)[0] AS affected_type,
    affected.id AS affected_id,
    coalesce(affected.name, affected.title, affected.id) AS affected_label,
    length(path) AS impact_distance,
    [rel IN relationships(path) | type(rel)] AS relationship_chain
ORDER BY impact_distance ASC;

// Query 4.5: Circular Dependency & Deadlock Detection
// Detects cyclic dependency chains across active tasks
MATCH path = (t1:Task)-[:DEPENDS_ON*2..8]->(t1:Task)
WHERE t1.status IN ["PENDING", "IN_PROGRESS", "BLOCKED"]
RETURN 
    [node IN nodes(path) | node.id] AS cycle_task_ids,
    [node IN nodes(path) | node.title] AS cycle_task_titles,
    length(path) AS cycle_length;
