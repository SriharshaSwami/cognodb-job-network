const express = require('express');
// Import the database driver and the cleanup utility from our db connection file.
const path = require('path');
const { driver, closeDriver } = require('./db/neo4j');

const graphRoutes = require('./routes/graphRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse incoming JSON payloads.
app.use(express.json());

/**
 * Static File Serving in Express:
 * - `express.static()` is a built-in middleware function in Express.
 * - It serves static assets such as HTML, CSS, client-side JS, and images from a designated directory.
 * - We place this middleware BEFORE any dynamic API routes. In Express, routes are evaluated in
 *   the order they are defined. By placing static serving first, Express immediately responds with
 *   matching files (like index.html on requesting '/') without hitting down-stream API handlers.
 * - Crucially, we must not define a separate `app.get("/")` JSON handler, as it would intercept
 *   requests to the home path and prevent `index.html` from loading.
 */
app.use(express.static(path.join(__dirname, 'public')));

// Mount the graph database functionality routes
app.use('/', graphRoutes);

// Add the test route
app.get('/api/test', (req, res) => {
    res.json({ message: "API working" });
});

/**
 * REST Endpoint `/test-db` to verify connectivity and execute a simple Cypher query.
 * 
 * Session Lifecycle & Management (Crucial for Interviews):
 * 1. ALWAYS create a session from the driver instance for each request transaction.
 *    - Sessions are lightweight and cheap to create.
 *    - They are not thread-safe, so they shouldn't be shared across concurrent requests.
 * 2. Execute queries inside the session.
 * 3. ALWAYS close the session in a finally block to return the connection back to the pool.
 */
app.get('/test-db', async (req, res) => {
    // 1. Create a session from the driver connection pool.
    const session = driver.session();

    try {
        // 2. Run a simple cypher query that does not mutate or require database data
        // to verify that the query engine is fully operational.
        const result = await session.run(
            'RETURN "DB Connected" AS message'
        );

        // Extract the result from the records returned by Neo4j
        const message = result.records[0].get('message');

        res.status(200).json({
            status: 'connected',
            message: message
        });
    } catch (error) {
        console.error('Error connecting to Neo4j / executing test query:', error);
        
        // Proper error handling if DB is unreachable or authentication fails
        res.status(500).json({
            status: 'error',
            message: 'Database is unreachable or query failed.',
            error: error.message
        });
    } finally {
        // 3. Critically important: Close the session to release the connection resource.
        await session.close();
    }
});

// Start the Express server.
const server = app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log("Serving frontend from /public");
    console.log("Static dir:", path.join(__dirname, "public"));
    
    // Print all registered routes for debugging/inspection
    console.log('\n--- Registered HTTP Routes ---');
    const routerInstance = app._router || app.router;
    if (routerInstance && routerInstance.stack) {
        routerInstance.stack.forEach((middleware) => {
            if (middleware.route) { // Routes registered directly on app (e.g. /test-db, /)
                const path = middleware.route.path;
                const methods = Object.keys(middleware.route.methods).join(', ').toUpperCase();
                console.log(`[App Route] ${methods} ${path}`);
            } else if (middleware.name === 'router') { // Routes registered via router (graphRoutes)
                middleware.handle.stack.forEach((handler) => {
                    if (handler.route) {
                        const path = handler.route.path;
                        const methods = Object.keys(handler.route.methods).join(', ').toUpperCase();
                        console.log(`[Router Route] ${methods} ${path}`);
                    }
                });
            }
        });
    } else {
        console.log('Router stack is not accessible or not yet initialized in Express 5.');
    }
    console.log('------------------------------\n');
});

/**
 * Handle Graceful Shutdown:
 * - When the server is stopped (e.g., via Ctrl+C / SIGINT or process termination SIGTERM),
 *   we must close the server and the Neo4j driver connection to clean up open sockets.
 */
const handleShutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Starting graceful shutdown...`);
    
    server.close(async () => {
        console.log('Express HTTP server closed.');
        try {
            await closeDriver();
            process.exit(0);
        } catch (err) {
            console.error('Error during Neo4j driver shutdown:', err);
            process.exit(1);
        }
    });
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
