# Smart Job Referral Network (Graph DB using CognoDB)

An intelligent recruiting and referral application built using **Node.js**, **Express**, and **Neo4j** (via the `neo4j-driver`). This application demonstrates how graph databases model complex relational webs—such as skills, user relationships, and job listings—more efficiently and naturally than traditional relational databases.

---

## 1. Project Overview

The **Smart Job Referral Network** is designed to map job opportunities to qualified candidates and identify organic referral paths. Instead of matching candidates to jobs simply by text search, it leverages the network density of skills and connections to:
- Dynamically match users to jobs based on shared skill nodes (Multi-hop mapping).
- Identify referral paths that allow users to leverage their professional network to get warm introductions to companies listing open jobs.

---

## 2. Why Graph Database?

For network-heavy datasets, a Graph Database offers massive benefits over a Relational Database (RDBMS):

- **Performance (Index-Free Adjacency):** 
  In an RDBMS, querying relationships (e.g., finding candidates who have skills required by a job) requires joining multiple tables (`Users` ↔ `UserSkills` ↔ `Skills` ↔ `JobSkills` ↔ `Jobs`). Joins require scanning table indices, which grow logarithmically with database size ($O(\log N)$). 
  In a graph database, relationships are stored as direct physical pointers on disk/memory. Traversal is a pointer-chase operation ($O(1)$ complexity per hop) that remains near-constant speed regardless of overall dataset size.
  
- **Expressive Traversal (Multi-Hop):**
  Writing multi-hop pathfinding queries (like "find friends of friends who work at Company X") is highly complex in SQL, requiring recursive CTEs and nested joins. In Cypher, it is represented as a clean, intuitive ASCII-art path: `(u:User)-[:REFERS*1..3]->(ref:User)`.

- **Flexible Schema:**
  Graph nodes and relationships can hold dynamic attributes. Adding new nodes (e.g., a `Certification` node) doesn't require complex migrations or schema redesigns.

---

## 3. Data Model

The application models a property graph composed of four main Node Labels and four distinct Relationship Types:

```mermaid
graph TD
    User((User))
    Skill((Skill))
    Job((Job))
    Company((Company))

    User -- "HAS_SKILL" --> Skill
    Job -- "REQUIRES" --> Skill
    Company -- "POSTED" --> Job
    User -- "REFERS" --> User
```

### Nodes
- **User**: Represents a professional (`id`, `name`, `email`).
- **Skill**: Represents a professional capability (`name`).
- **Job**: Represents an opening (`id`, `title`).
- **Company**: Represents an employing entity (`id`, `name`).

### Relationships
- `(User)-[:HAS_SKILL]->(Skill)`: Tracks skills possessed by users.
- `(Company)-[:POSTED]->(Job)`: Tracks jobs published by companies.
- `(Job)-[:REQUIRES]->(Skill)`: Tracks skills required to apply for a job.
- `(User)-[:REFERS]->(User)`: Represents a professional referral link.

---

## 4. Key Features

- **User-Job Matching (Multi-hop Traversal):** 
  Automatically maps the demand side (Job requires Skill) to the supply side (User has Skill) via shared skill nodes.
- **Referral Path Discovery (Variable-length Relationships):**
  Traverses referral trees up to a defined depth (e.g., 1 to 3 hops) to find a warm introduction chain from an applicant to an employee working at the target hiring company.

---

## 5. Core Queries Explained

### Multi-Hop Match Query
Finds users matching a job based on unique skills required:
```cypher
MATCH (j:Job)
WHERE toLower(j.title) = toLower($jobTitle)
MATCH (u:User)-[:HAS_SKILL]->(s:Skill)<-[:REQUIRES]-(j)
RETURN 
    u.name AS userName, 
    j.title AS jobTitle, 
    collect(DISTINCT s.name) AS matchingSkills, 
    count(DISTINCT s) AS skillCount
ORDER BY skillCount DESC
```
* **Why it works**: It isolates the target `Job` node, traverses back through the `REQUIRES` relationship to all required `Skill` nodes, then traverses forward through `HAS_SKILL` to locate qualified `User` nodes.

### Referral Path Query (Variable-Length Path)
Identifies a chain of referrals between an applicant and an target company employee:
```cypher
MATCH (applicant:User {id: $applicantId})
MATCH (employee:User)-[:WORKS_AT]->(c:Company {id: $companyId})
MATCH path = shortestPath((applicant)-[:REFERS*1..4]->(employee))
RETURN path
```
* **Why it works**: Using `shortestPath` with a variable-length relationship operator (`*1..4`) allows Neo4j to find the fastest network connection path dynamically.

---

## 6. Setup Instructions

### Prerequisites
- Node.js (v16+)
- Neo4j Database instance (local, AuraDB, or CognoDB)

### Installation
1. Clone this repository to your local machine:
   ```bash
   git clone <repository-url>
   cd cognodb-app/backend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Configure your local environment variables. Create a `.env` file inside the `backend` directory:
   ```env
   PORT=3000
   DB_URI=bolt+s://<your-cognodb-endpoint>
   DB_USER=cognodb
   DB_PASS=<your-database-password>
   ```
4. Start the development server:
   ```bash
   npm start
   ```

---

## 7. API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/test-db` | Verifies connection status with the Neo4j instance. |
| `GET` | `/seed` | Seeds the database with 2 Users, 3 Skills, 1 Company, and 2 Jobs, connecting all relationships. |
| `POST` | `/user` | Creates a new `User` node. |
| `POST` | `/skill` | Creates a new `Skill` node. |
| `POST` | `/job` | Creates a new `Job` node. |
| `POST` | `/company` | Creates a new `Company` node. |
| `POST` | `/user/:userId/skill/:skillName` | Connects a user node to a skill node (`HAS_SKILL`). |
| `GET` | `/match/:jobTitle` | Performs multi-hop matching to fetch users qualified for a given job title. |

---

## 8. Screenshots Placeholder
> *Add screenshots showing graph visualizations in Neo4j Bloom or Browser to showcase relationships in action.*

---

## 9. Future Improvements
- **Weighted Match Scoring:** Incorporate relationship properties (e.g., years of experience on `HAS_SKILL`) to calculate matching scores.
- **Directional Referrals:** Enhance the referral algorithm to suggest the highest-strength connection path using graph metrics.
