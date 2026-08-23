// Import the neo4j-driver library to interact with the Neo4j graph database.
const neo4j = require('neo4j-driver');

// Load environment variables from the .env file.
require('dotenv').config();

// Extract environment variables for the Neo4j connection configuration.
const uri = process.env.DB_URI;
const user = process.env.DB_USER;
const password = process.env.DB_PASS;

// Input Validation: Ensure all necessary connection parameters are present.
if (!uri || !user || !password) {
    console.error('CRITICAL: Missing database connection details in environment variables (.env).');
    process.exit(1);
}

/**
 * Driver instance creation:
 * - The driver object is thread-safe and acts as a connection pool.
 * - It maintains a cache of connections to the database, meaning we should instantiate
 *   it once and reuse the same driver instance throughout the lifetime of the application.
 * - Calling neo4j.driver() does not immediately open a connection; connections are acquired
 *   on-demand when sessions are created.
 */
const driver = neo4j.driver(
    uri,
    neo4j.auth.basic(user, password)
);

// Verify the connection credentials and database connectivity on startup.
driver.verifyConnectivity()
    .then(() => {
        console.log('Successfully connected to the Neo4j Graph Database.');
    })
    .catch((error) => {
        console.error('Failed to connect to the Neo4j Graph Database:', error);
    });

/**
 * Graceful Shutdown:
 * - It is critical to close the driver when the Node.js application terminates.
 * - This releases all pooled socket connections back to the database, preventing connection leaks.
 */
const closeDriver = async () => {
    console.log('Closing the Neo4j driver connection pool...');
    await driver.close();
    console.log('Neo4j driver closed successfully.');
};

// Export the driver instance and the close utility.
module.exports = {
    driver,
    closeDriver
};
