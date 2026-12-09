// Import Vitest tools for grouping tests, checking results, and defining test cases.
import { describe, expect, test } from 'vitest';

// Supertest allows us to send HTTP requests to the Express application.
import request from 'supertest';

// Import the Express application so the tests can access its routes.
import app from '../app.js';

// Import the function used to create test users in the database.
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

// Group all integration tests for the User API.
describe('User API', () => {

    // Verify that users cannot access the users API without signing in.
describe('Users API', () => {
    test('requires authentication to list users', async () => {
        // Send a request without creating an authenticated session.
        const response = await request(app).get('/api/users');

        // The API should reject unauthenticated requests.
        expect(response.status).toBe(401);
    });

    // Verify that administrators can retrieve users with sorting and pagination.
    // Also confirm that sensitive password hashes are not included in the response.
    test('returns users sorted and paginated without password hashes', async () => {
        // Create and sign in as an administrator.
    test('limits regular users to their own account', async () => {
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });

        // Create two additional users to test sorting and pagination.
        await createUser({
            displayName: 'Zoe User',
            username: 'zoe',
            email: 'zoe@example.com',
            password: 'password123'
        });

        await createUser({
            displayName: 'Alice User',
            username: 'alice',
            email: 'alice@example.com',
            password: 'password123'
        });

        // Request the first page with two users per page.
        const response = await agent.get('/api/users?page=1&limit=2');
            displayName: 'Other User',
            username: 'other',
            email: 'other@example.com',
            password: 'password123'
        });

        const response = await agent.get('/api/users');

        // Confirm that the request was successful.
        expect(response.status).toBe(200);

        // Check the pagination information returned by the API.
        expect(response.body).toMatchObject({
            page: 1,
            limit: 2,
            total: 3,
            totalPages: 2
        });

        // Confirm that users are sorted alphabetically by username.
        expect(response.body.users.map((user) => user.username)).toEqual([
            'admin',
            'alice'
        ]);

        // Confirm that password hashes are never included in user responses.
        expect(response.body.users.every(
            (user) => !Object.hasOwn(user, 'passwordHash')
        )).toBe(true);

        // Request the second page to check that the remaining user is returned.
        const secondPage = await agent.get('/api/users?page=2&limit=2');

        expect(secondPage.body.users.map((user) => user.username)).toEqual([
            'zoe'
        ]);

        // Request users without pagination parameters to verify the default values.
        const defaultPage = await agent.get('/api/users');

        expect(defaultPage.body).toMatchObject({
            page: 1,
            limit: 10,
            total: 3,
            totalPages: 1
        });
    });

    // Verify that administrators can filter users by role and search text.
    // The search should ignore letter case and safely handle special regex characters.
    test('filters by role and case-insensitive search, escaping regex characters', async () => {
        // Sign in as an administrator because regular users cannot list all accounts.
        const agent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        // Create users with different names and email addresses.
        await createUser({
            displayName: 'River Person',
            username: 'river',
            email: 'river+special@example.com',
            password: 'password123'
        });

        await createUser({
            displayName: 'Mountain Person',
            username: 'mountain',
            email: 'mountain@example.com',
            password: 'password123'
        });

        // Search using uppercase letters to verify that matching is case-insensitive.
        const filtered = await agent.get(
            '/api/users?role=user&search=RIVER'
        );

        expect(filtered.status).toBe(200);

        // Only one regular user should match the search.
        expect(filtered.body).toMatchObject({
            total: 1,
            totalPages: 1
        });

        expect(filtered.body.users[0].username).toBe('river');

        // Search for a plus sign to verify that special regex characters are escaped.
        const escaped = await agent.get('/api/users?search=%2B');

        expect(escaped.status).toBe(200);

        // Only the email containing the literal plus sign should match.
        expect(escaped.body.users.map((user) => user.username)).toEqual([
            'river'
        ]);
    });

    // Verify that regular users can only retrieve their own account information.
    test('limits regular users to their own account', async () => {
        // Create and sign in as a regular user.
        const agent = await createAndSignIn({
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

        // Create another account to confirm that it is not exposed.
        await createUser({
        const owner = await User.findOne({ username: 'regular' });
        const otherUser = await createUser({
            displayName: 'Other User',
            username: 'other',
            email: 'other@example.com',
            password: 'password123'
        });

        // Request the users endpoint using the regular user's session.
        const response = await agent.get('/api/users');

        expect(response.status).toBe(200);

        // The API should return only one account for this regular user.
        expect(response.body).toMatchObject({
            total: 1,
            totalPages: 1
        });

        // Confirm that the returned account belongs to the signed-in user.
        expect(response.body.users.map((user) => user.username)).toEqual([
            'regular'
        ]);
    });

    // Verify that signed-in users can access the user management page.
    // The page should contain the filters and pagination controls.
    test('renders the user management page at /users for signed-in users', async () => {
        // Sign in as an administrator.
        const agent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        // Request the user management page.
        const response = await agent.get('/users');

        expect(response.status).toBe(200);

        // Confirm that the role filter is present in the rendered HTML.
        expect(response.text).toContain('id="users-role-filter"');

        // Confirm that the search input is present.
        expect(response.text).toContain('id="users-search"');

        // Confirm that the Previous pagination button is present.
        expect(response.text).toContain('id="users-previous"');

        // Confirm that the Next pagination button is present.
        expect(response.text).toContain('id="users-next"');
    });

    // Run the same validation test with several invalid query parameter values.
    // test.each() allows one test definition to check multiple input cases.
    test.each([
        'page=-1',
        'page=0',
        'limit=abc',
        'page=1.5'
    ])('rejects invalid query parameters: %s', async (query) => {
        // Sign in as an administrator so authentication does not affect validation.
        const agent = await createAndSignIn({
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

        // Send a request containing the invalid query parameter.
        const response = await agent.get(`/api/users?${query}`);

        // Invalid pagination values should return 400 Bad Request.
        expect(response.status).toBe(400);
        const deleteResponse = await adminAgent.delete(
            `/api/users/${otherUser.id}`
        );
        expect(deleteResponse.status).toBe(200);
    });
});