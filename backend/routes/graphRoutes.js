const express = require('express');
const router = express.Router();
const graphService = require('../services/graphService');

// POST /user - Create a User node
router.post('/user', async (req, res) => {
    const { name, email } = req.body;
    if (!name || !email) {
        return res.status(400).json({ error: 'Name and email are required.' });
    }
    try {
        const user = await graphService.createUser(name, email);
        res.status(201).json({ message: 'User created successfully', data: user });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /skill - Create a Skill node
router.post('/skill', async (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ error: 'Skill name is required.' });
    }
    try {
        const skill = await graphService.createSkill(name);
        res.status(201).json({ message: 'Skill created successfully', data: skill });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /job - Create a Job node
router.post('/job', async (req, res) => {
    const { title } = req.body;
    if (!title) {
        return res.status(400).json({ error: 'Job title is required.' });
    }
    try {
        const job = await graphService.createJob(title);
        res.status(201).json({ message: 'Job created successfully', data: job });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /company - Create a Company node
router.post('/company', async (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ error: 'Company name is required.' });
    }
    try {
        const company = await graphService.createCompany(name);
        res.status(201).json({ message: 'Company created successfully', data: company });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /user/:userId/skill/:skillName - Connect user to a skill
router.post('/user/:userId/skill/:skillName', async (req, res) => {
    const { userId, skillName } = req.params;
    try {
        const connection = await graphService.connectUserToSkill(userId, skillName);
        res.status(200).json({
            message: 'User successfully connected to Skill',
            data: connection
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /seed - Seeds the graph database with sample data.
 * Seeds:
 *  - 2 Users (Alice, Bob)
 *  - 3 Skills (Node.js, Neo4j, React)
 *  - 1 Company (Tech Corp)
 *  - 2 Jobs (Backend Engineer, Fullstack Engineer)
 * Makes relationships:
 *  - Alice HAS_SKILL Node.js, Neo4j
 *  - Bob HAS_SKILL React, Node.js
 *  - Tech Corp POSTED Backend Engineer & Fullstack Engineer
 *  - Backend Engineer REQUIRES Node.js & Neo4j
 *  - Fullstack Engineer REQUIRES React
 */
router.get('/seed', async (req, res) => {
    console.log('GET /seed route hit!');
    try {
        console.log('Seeding database with initial sample data...');

        // 1. Create Users
        const user1 = await graphService.createUser('Alice Dev', 'alice@example.com');
        const user2 = await graphService.createUser('Bob Builder', 'bob@example.com');
        const user3 = await graphService.createUser('Charlie Manager', 'charlie@example.com');

        // 2. Create Skills
        const skill1 = await graphService.createSkill('Node.js');
        const skill2 = await graphService.createSkill('Neo4j');
        const skill3 = await graphService.createSkill('React');

        // 3. Create Company
        const company = await graphService.createCompany('Tech Corp');

        // 4. Create Jobs
        const job1 = await graphService.createJob('Backend Engineer');
        const job2 = await graphService.createJob('Fullstack Engineer');

        // 5. Build relationships
        // User -> Skill
        await graphService.connectUserToSkill(user1.id, skill1.name);
        await graphService.connectUserToSkill(user1.id, skill2.name);
        await graphService.connectUserToSkill(user2.id, skill3.name);
        await graphService.connectUserToSkill(user2.id, skill1.name);
        await graphService.connectUserToSkill(user3.id, skill3.name);

        // Company -> Job
        await graphService.connectCompanyToJob(company.id, job1.id);
        await graphService.connectCompanyToJob(company.id, job2.id);

        // Job -> Skill
        await graphService.connectJobToSkill(job1.id, skill1.name);
        await graphService.connectJobToSkill(job1.id, skill2.name);
        await graphService.connectJobToSkill(job2.id, skill3.name);

        // User -> User (Referral Chain)
        // Alice Dev -> Bob Builder -> Charlie Manager
        await graphService.connectUserReferral(user1.id, user2.id);
        await graphService.connectUserReferral(user2.id, user3.id);

        res.status(200).json({
            message: 'Database seeded successfully!',
            seededData: {
                users: [user1, user2, user3],
                skills: [skill1, skill2, skill3],
                company,
                jobs: [job1, job2]
            }
        });
    } catch (error) {
        console.error('Error seeding database:', error);
        res.status(500).json({
            error: 'Failed to seed database.',
            details: error.message
        });
    }
});

// GET /referral - Find referral path between two users by name
router.get('/referral', async (req, res) => {
    const { from, to } = req.query;
    console.log(`Referral path route hit: from '${from}' to '${to}'`);
    if (!from || !to) {
        return res.status(400).json({ error: "Parameters 'from' and 'to' (user names) are required." });
    }
    try {
        const { names, length } = await graphService.getReferralPath(from, to);
        res.status(200).json({
            message: `Found referral path from '${from}' to '${to}'`,
            names: names,
            length: length
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// GET /match/test - Static test route to verify /match route prefix matches correctly
router.get('/match/test', (req, res) => {
    console.log("Match test route hit!");
    res.status(200).json({
        message: "Match route prefix is working correctly."
    });
});

// GET /match/:jobTitle - Find users matching a job based on skills (multi-hop traversal)
/**
 * Route parameter explanation:
 * - `:jobTitle` acts as a dynamic route parameter captured via Express's router routing engine.
 * - Inside the handler, it is accessible via `req.params.jobTitle`.
 * 
 * Multi-hop query purpose:
 * - This endpoint allows retrieving all Users who have one or more Skills required by a specific Job.
 * - It performs a multi-hop traversal: (User)-[HAS_SKILL]->(Skill)<-[REQUIRES]-(Job) to map demand directly to supply.
 */
router.get('/match/:jobTitle', async (req, res) => {
    const { jobTitle } = req.params;
    console.log("Match route hit:", jobTitle);
    
    try {
        const matches = await graphService.getUsersMatchingJob(jobTitle);
        
        // Return proper JSON response. If no matches/job are found, matches is an empty array [].
        res.status(200).json({
            message: `Found users matching skills for job: '${jobTitle}'`,
            matches: matches || []
        });
    } catch (error) {
        // Proper error handling if there's a database failure
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
