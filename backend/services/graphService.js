const crypto = require('crypto');
const { driver } = require('../db/neo4j');

/**
 * Graph Database Service
 * 
 * Concept Explanations for Interview:
 * - Nodes: Represent entities (e.g., User, Skill, Job, Company).
 * - Relationships: Directed connections between nodes (e.g., HAS_SKILL, POSTED, REQUIRES)
 *   which can hold properties (e.g., since, roles).
 * - Parameterized Queries: Neo4j caches execution plans for queries. By using parameters 
 *   ($paramName) instead of string concatenation, Neo4j can reuse the query plans, which 
 *   vastly improves performance and prevents Cypher Injection attacks.
 */

// 1. Create a User node
const createUser = async (name, email) => {
    const session = driver.session();
    try {
        const userId = crypto.randomUUID();
        // Cypher: MERGE ensures we don't create duplicate emails if already present, 
        // or CREATE can be used. MERGE is safer to prevent duplicates.
        const query = `
            MERGE (u:User {email: $email})
            ON CREATE SET u.id = $id, u.name = $name
            RETURN u { .id, .name, .email } AS user
        `;
        const result = await session.run(query, { id: userId, name, email });
        return result.records[0].get('user');
    } finally {
        await session.close();
    }
};

// 2. Create a Skill node
const createSkill = async (name) => {
    const session = driver.session();
    try {
        // Normalize name to lowercase or trim to ensure skill matching works well
        const normalizedName = name.trim().toLowerCase();
        const query = `
            MERGE (s:Skill {name: $name})
            RETURN s { .name } AS skill
        `;
        const result = await session.run(query, { name: normalizedName });
        return result.records[0].get('skill');
    } finally {
        await session.close();
    }
};

// 3. Create a Job node
const createJob = async (title) => {
    const session = driver.session();
    try {
        const jobId = crypto.randomUUID();
        const query = `
            CREATE (j:Job {id: $id, title: $title})
            RETURN j { .id, .title } AS job
        `;
        const result = await session.run(query, { id: jobId, title });
        return result.records[0].get('job');
    } finally {
        await session.close();
    }
};

// 4. Create a Company node
const createCompany = async (name) => {
    const session = driver.session();
    try {
        const companyId = crypto.randomUUID();
        const query = `
            MERGE (c:Company {name: $name})
            ON CREATE SET c.id = $id
            RETURN c { .id, .name } AS company
        `;
        const result = await session.run(query, { id: companyId, name });
        return result.records[0].get('company');
    } finally {
        await session.close();
    }
};

// 5. Create Relationship: User HAS_SKILL Skill
const connectUserToSkill = async (userId, skillName) => {
    const session = driver.session();
    try {
        const normalizedSkillName = skillName.trim().toLowerCase();
        // Cypher: MATCH matches existing User and Skill nodes. 
        // MERGE creates the relationship only if it does not already exist.
        const query = `
            MATCH (u:User {id: $userId})
            MATCH (s:Skill {name: $skillName})
            MERGE (u)-[r:HAS_SKILL]->(s)
            RETURN u { .id, .name } AS user, s { .name } AS skill
        `;
        const result = await session.run(query, { userId, skillName: normalizedSkillName });
        
        if (result.records.length === 0) {
            throw new Error(`User with ID '${userId}' or Skill '${normalizedSkillName}' not found.`);
        }
        
        return {
            user: result.records[0].get('user'),
            skill: result.records[0].get('skill'),
            relationship: 'HAS_SKILL'
        };
    } finally {
        await session.close();
    }
};

// 6. Create Relationship: Company POSTED Job
const connectCompanyToJob = async (companyId, jobId) => {
    const session = driver.session();
    try {
        const query = `
            MATCH (c:Company {id: $companyId})
            MATCH (j:Job {id: $jobId})
            MERGE (c)-[r:POSTED]->(j)
            RETURN c { .id, .name } AS company, j { .id, .title } AS job
        `;
        const result = await session.run(query, { companyId, jobId });
        
        if (result.records.length === 0) {
            throw new Error('Company or Job not found.');
        }
        
        return {
            company: result.records[0].get('company'),
            job: result.records[0].get('job'),
            relationship: 'POSTED'
        };
    } finally {
        await session.close();
    }
};

// 7. Create Relationship: Job REQUIRES Skill
const connectJobToSkill = async (jobId, skillName) => {
    const session = driver.session();
    try {
        const normalizedSkillName = skillName.trim().toLowerCase();
        const query = `
            MATCH (j:Job {id: $jobId})
            MATCH (s:Skill {name: $skillName})
            MERGE (j)-[r:REQUIRES]->(s)
            RETURN j { .id, .title } AS job, s { .name } AS skill
        `;
        const result = await session.run(query, { jobId, skillName: normalizedSkillName });
        
        if (result.records.length === 0) {
            throw new Error('Job or Skill not found.');
        }
        
        return {
            job: result.records[0].get('job'),
            skill: result.records[0].get('skill'),
            relationship: 'REQUIRES'
        };
    } finally {
        await session.close();
    }
};

/**
 * 8. Multi-hop query: Finds users who possess skills required by a specific Job.
 * 
 * Concept Explanations for Interview:
 * - What is Multi-Hop Traversal?
 *   Multi-hop traversal refers to traversing across multiple nodes and relationships in a single path
 *   (e.g., User -> Skill -> Job). Instead of executing multiple separate relational joins, we define
 *   the entire path of connections we want to follow in one query.
 * 
 * - Why Graph DBs are highly efficient for this:
 *   In traditional relational databases (SQL), a query like this requires joining multiple tables
 *   (Users, UserSkills, Skills, JobSkills, Jobs) using primary/foreign keys. As the data grows, index
 *   lookups during joins become very expensive.
 *   In Neo4j, relationships are stored as direct pointers on the physical disk/memory (Index-free Adjacency).
 *   Traversing relationships is a simple pointer-chase operation (O(1) complexity per hop), making multi-hop 
 *   queries execute at near-constant speed regardless of overall database size.
 */
const getUsersMatchingJob = async (jobTitle) => {
    const session = driver.session();
    try {
        const query = `
            MATCH (j:Job)
            WHERE toLower(j.title) = toLower($jobTitle)
            MATCH (u:User)-[:HAS_SKILL]->(s:Skill)<-[:REQUIRES]-(j)
            RETURN 
                u.name AS userName, 
                j.title AS jobTitle, 
                collect(DISTINCT s.name) AS matchingSkills, 
                count(DISTINCT s) AS skillCount
            ORDER BY skillCount DESC
        `;
        const result = await session.run(query, { jobTitle });
        
        return result.records.map(record => ({
            userName: record.get('userName'),
            jobTitle: record.get('jobTitle'),
            matchingSkills: record.get('matchingSkills'),
            skillCount: record.get('skillCount').toNumber() // Convert Neo4j Integer to JS number
        }));
    } finally {
        await session.close();
    }
};

// 9. Connect User to User via REFERS relationship
const connectUserReferral = async (referrerId, refereeId) => {
    const session = driver.session();
    try {
        const query = `
            MATCH (r1:User {id: $referrerId})
            MATCH (r2:User {id: $refereeId})
            MERGE (r1)-[rel:REFERS]->(r2)
            RETURN r1 { .id, .name } AS referrer, r2 { .id, .name } AS referee
        `;
        const result = await session.run(query, { referrerId, refereeId });
        if (result.records.length === 0) {
            throw new Error('One or both users not found.');
        }
        return {
            referrer: result.records[0].get('referrer'),
            referee: result.records[0].get('referee'),
            relationship: 'REFERS'
        };
    } finally {
        await session.close();
    }
};

// 10. Get shortest referral path between two users by name (multi-hop pathfinding)
/**
 * Variable-Length Traversal Explanation:
 * - The Cypher expression `[:REFERS*1..3]` denotes a variable-length path traversal.
 * - This instructs Neo4j to traverse between 1 and 3 hops of the `REFERS` relationship.
 * - It evaluates all potential paths within the hop-range limits and `shortestPath()` filters 
 *   to find the path containing the fewest hops. This is highly efficient in graph databases 
 *   as it avoids multiple SQL table self-joins.
 */
const getReferralPath = async (fromName, toName) => {
    // Handle edge case: Same User
    if (fromName.trim().toLowerCase() === toName.trim().toLowerCase()) {
        return {
            names: [fromName],
            length: 0
        };
    }

    const session = driver.session();
    try {
        const query = `
            MATCH path = shortestPath(
                (u1:User {name: $from})-[:REFERS*1..3]->(u2:User {name: $to})
            )
            RETURN [node in nodes(path) | node.name] AS names, length(path) AS length
        `;
        const result = await session.run(query, { from: fromName, to: toName });
        
        // Handle edge case: No Path found
        if (result.records.length === 0) {
            return {
                names: [],
                length: 0
            };
        }
        
        const record = result.records[0];
        return {
            names: record.get('names'),
            length: record.get('length').toNumber() // Convert Neo4j Integer to JS number
        };
    } finally {
        await session.close();
    }
};

module.exports = {
    createUser,
    createSkill,
    createJob,
    createCompany,
    connectUserToSkill,
    connectCompanyToJob,
    connectJobToSkill,
    getUsersMatchingJob,
    connectUserReferral,
    getReferralPath
};
