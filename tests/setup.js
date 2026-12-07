
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { closeDb, connectToDb, getDb } from '../src/db/connect.js';
import { initializeDatabase } from '../src/db/initialize.js';

const connectionString = inject('MONGODB_TEST_URI');

const TEST_ADMIN_PASSWORD = 'TestAdminPassword123!';

beforeAll(async () => {
    // Use a test-only password for default administrator initialization.
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASSWORD;

    // Connect to the MongoDB Memory Server database.
    await connectToDb({
        connectionString,
        databaseName: 'kizuna-rail-test'
    });
});

beforeEach(async () => {
    // Reset the database before every test.
    const db = getDb();

    await db.dropDatabase();
    await initializeDatabase(db);
});

afterAll(async () => {
    // Close the shared database connection.
    await closeDb();
});
