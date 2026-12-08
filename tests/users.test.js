// Import Vitest tools for grouping tests, checking results, and defining test cases.
import { describe, expect, test } from 'vitest';

// Supertest allows us to send HTTP requests to the Express application.
import request from 'supertest';

// Import the Express application so the tests can access its routes.
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import { createUser } from '../src/models/users.js';

// Creates a user account and signs in using the application's login route.
// The returned agent keeps the login session for subsequent authenticated requests.
const createAndSignIn = async ({
    displayName,
    username,
    email,
    roleName = 'user'
}) => {
    // Create the user with the supplied account details and test password.
    await createUser({
        displayName,
        username,
        email,
        password: 'password123',
        roleName
    });

    // Create an agent that stores the session cookie after login.
    const agent = request.agent(app);

    // Submit the login form using the new user's credentials.
    const response = await agent
        .post('/login')
        .type('form')
        .send({ identifier: username, password: 'password123' });

    // A 302 response confirms that the login route redirected after successful login.
    expect(response.status).toBe(302);

    // Return the authenticated agent so it can access protected routes.
    return agent;
};

describe('Users API', () => {
    test('requires authentication to list users', async () => {
        // Send a request without creating an authenticated session.
        const response = await request(app).get('/api/users');

        // The API should reject unauthenticated requests.
        expect(response.status).toBe(401);
    });

    test('limits regular users to their own account', async () => {
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });

        // Create two additional users to test sorting and pagination.
        await createUser({
            displayName: 'Other User',
            username: 'other',
            email: 'other@example.com',
            password: 'password123'
        });

        const response = await agent.get('/api/users');

        // Confirm that the request was successful.
        expect(response.status).toBe(200);
        expect(response.body.users.map((user) => user.username)).toEqual([
            'regular'
        ]);
    });

    test('allows signed-in users to view user management and redirects signed-out users', async () => {
        const signedOutResponse = await request(app).get('/users');
        expect(signedOutResponse.status).toBe(302);
        expect(signedOutResponse.headers.location).toBe('/login');

        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });
        const response = await agent.get('/users');

        expect(response.status).toBe(200);
        expect(response.text).toContain('id="user-edit-form"');
    });

    test('enforces account ownership for updates and allows an admin to delete users', async () => {
        const ownerAgent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });
        const owner = await User.findOne({ username: 'regular' });
        const otherUser = await createUser({
            displayName: 'Other User',
            username: 'other',
            email: 'other@example.com',
            password: 'password123'
        });

        const forbiddenUpdate = await ownerAgent
            .put(`/api/users/${otherUser.id}`)
            .send({ displayName: 'Changed by another user' });
        expect(forbiddenUpdate.status).toBe(403);

        const forbiddenDelete = await ownerAgent.delete(
            `/api/users/${otherUser.id}`
        );
        expect(forbiddenDelete.status).toBe(403);

        const ownUpdate = await ownerAgent
            .put(`/api/users/${owner.id}`)
            .send({ displayName: 'Updated Regular User' });
        expect(ownUpdate.status).toBe(200);
        expect(ownUpdate.body.user.displayName).toBe('Updated Regular User');

        const adminAgent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });
        const deleteResponse = await adminAgent.delete(
            `/api/users/${otherUser.id}`
        );
        expect(deleteResponse.status).toBe(200);
    });
});