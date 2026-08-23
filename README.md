# Smart Job Referral Network
### High-Performance Talent Matchmaking & Referral Pathfinding Powered by Graph Databases

A professional Node.js Express backend and lightweight frontend dashboard leveraging **Neo4j** (`neo4j-driver`) to solve the challenge of talent matchmaking and referral routing. The application demonstrates the core advantages of graph structures over traditional relational models when querying highly interconnected datasets.

---

## 1. Project Overview
In modern recruiting, matching candidates to roles requires mapping complex, multi-layered relationships: candidate skills, job skill requirements, and personal referral networks. This project implements:
- **Skill-Based Job Matchmaking**: Connects candidates to jobs they qualify for by matching candidate skills directly to job skill requirements.
- **Shortest referral path routing**: Traces the fastest warm introduction path (up to 3 hops) between any two professionals in the network.

---

## 2. Why Graph Database?
Traditional relational databases (RDBMS) struggle with highly connected networks due to structural design:

- **The Relational Approach (Expensive Joins)**:
  To find candidates matching a job's skill requirements, an RDBMS must perform multiple nested joins across tables: `Users` ➔ `UserSkills` ➔ `Skills` ➔ `JobSkills` ➔ `Jobs`. As the tables scale, index scanning overhead ($O(\log N)$ per join) degrades performance exponentially.
- **The Graph Approach (Index-Free Adjacency)**:
  In a graph database, connections are stored as direct memory pointers. Querying relationships is a pointer-chase operation ($O(1)$ complexity per hop) that completes at near-constant speed, regardless of how large the overall database grows.
- **Path Traversal**:
  Tracing relationships of unknown lengths (e.g., finding referral chains) in SQL requires complex, recursive CTEs. In Cypher, this is expressed declaratively in a single line.

> **Key Insight**: While relational databases excel at transactional records, graph databases are built for relationships. When the connection between data points is as important as the data itself, a graph model is the optimal choice.

---

## 3. Data Model
The property graph is modeled using a clean, horizontal architecture:

```mermaid
graph LR
    User[User] -->|HAS_SKILL| Skill[Skill]
    Job[Job] -->|REQUIRES| Skill
    Company[Company] -->|POSTED| Job
    User -->|REFERS| User
```

- **Nodes**:
  - `User` (`id`, `name`, `email`)
  - `Skill` (`name`)
  - `Job` (`id`, `title`)
  - `Company` (`id`, `name`)
- **Relationships**:
  - `(User)-[:HAS_SKILL]->(Skill)`
  - `(Company)-[:POSTED]->(Job)`
  - `(Job)-[:REQUIRES]->(Skill)`
  - `(User)-[:REFERS]->(User)` (Self-referencing relationship representing network connections)

---

## 4. Features
- **Deterministic Multi-Hop Matching**: Traverses from job nodes to candidate nodes via shared skill nodes.
- **Shortest Referral Path Engine**: Tracks exact connection paths and returns a sequential array of user names alongside the hop count.
- **Same-User & No-Path Edge Case Handling**: Safely returns custom status codes and empty data structures rather than failing on edge requests.
- **Interactive UI**: Minimal, responsive dashboard for operations testing.

---

## 5. Core Queries

### Multi-Hop Job Matching
This query finds candidates qualified for a job by identifying users who share the required skills, aggregating matching skills, and ordering by highest match count:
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

### Referral Path Traversal (Variable-Length Path)
This query traces the shortest referral chain between two users in the network up to 3 hops away:
```cypher
MATCH path = shortestPath(
    (u1:User {name: $from})-[:REFERS*1..3]->(u2:User {name: $to})
)
RETURN [node in nodes(path) | node.name] AS names, length(path) AS length
```

---

## 6. UI Overview
The application hosts a static web UI served directly via Express (`express.static`). It lets users interact with the backend APIs:
- **Seed Database**: Emits `/seed` to populate the graph with users, skills, companies, jobs, and referral connections.
- **Find Matches**: Queries `/match/:jobTitle` and displays matched candidates, their matching skills list, and the counts.
- **Find Referral Path**: Queries `/referral?from=X&to=Y` and outputs the connection path chain.

---

## 7. API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/test` | Basic status check verifying the backend API is online. |
| `GET` | `/test-db` | Verifies Neo4j database authentication and network connectivity. |
| `GET` | `/seed` | Resets and seeds the graph database with pre-configured mock nodes and connections. |
| `GET` | `/match/:jobTitle` | Finds qualified candidates matching the job title via skills. |
| `GET` | `/referral` | Finds shortest referral path between two users (`?from=Name&to=Name`). |
| `POST` | `/user` | Creates a new `User` node. |
| `POST` | `/skill` | Creates a new `Skill` node. |
| `POST` | `/job` | Creates a new `Job` node. |
| `POST` | `/company` | Creates a new `Company` node. |
| `POST` | `/user/:userId/skill/:skillName` | Connects a user node to a skill node. |

---

## 8. Setup Instructions

### Prerequisites
- Node.js (v16+)
- A Neo4j database instance (AuraDB, local instance, or CognoDB)

### Configuration
1. Clone the repository and navigate to the project directory:
   ```bash
   cd cognodb-app/backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file in the `backend` folder:
   ```env
   PORT=3000
   DB_URI=bolt+s://<your-database-endpoint>
   DB_USER=cognodb
   DB_PASS=<your-database-password>
   ```

### Execution
Start the server:
```bash
npm start
```
Access the application dashboard at **`http://localhost:3000/`**.

---

## 9. Demo Section
*Below is a visual outline of what the frontend output looks like when querying the seeded database:*

```json
// GET /referral?from=Alice Dev&to=Charlie Manager
{
  "message": "Found referral path from 'Alice Dev' to 'Charlie Manager'",
  "names": [
    "Alice Dev",
    "Bob Builder",
    "Charlie Manager"
  ],
  "length": 2
}
```

---

## 10. Sample Workflow
1. Start the server and navigate to `http://localhost:3000/`.
2. Click **Seed Database** to reset and populate the Neo4j instance.
3. In the match section, type `Backend Engineer` and click **Find Matches** to view matching users and skills.
4. In the referral section, input `Alice Dev` as the sender and `Charlie Manager` as the target, then click **Find Referral Path** to see the referral chain.

---

## 11. Engineering Highlights
- **Connection Reuse**: The application instantiates a single `driver` instance on startup. The driver acts as a thread-safe connection pool, reusing socket connections across all requests.
- **Resource Discipline**: Every route strictly closes its Neo4j `Session` inside a `finally` block to prevent resource leaks.
- **Graceful Shutdown**: Intercepts process termination signals (`SIGINT`, `SIGTERM`) to cleanly close both the Express HTTP server and the database driver connection pool.

---

## 12. Future Improvements
- **Weighted Graph Matches**: Factor in experience years or skill mastery levels on the `HAS_SKILL` relationships.
- **Graph Algorithm Integrations**: Implement PageRank or Closeness Centrality algorithms to identify key connectors in the referral network.

---

## 13. Author
Developed as a demonstration of high-performance graph database architecture.

---

## 14. Final Note
This project demonstrates how aligning system data structures with graph structures simplifies backend routing logic, accelerates query execution, and offers clear business value when querying networks.
