// Import Vitest tools for grouping tests, checking results,
// and defining test cases.
import { describe, expect, test } from 'vitest';

// Supertest allows us to send HTTP requests to the Express application.
import request from 'supertest';

// Import the Express application so the tests can access its routes.
import app from '../app.js';

// Import the User model and the function used to create test users.
import User from '../src/models/schemas/users.js';
import { createUser } from '../src/models/users.js';

// Creates a user account and signs in using the application's login route.
// The returned agent keeps the login session for subsequent requests.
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
        .send({
            identifier: username,
            password: 'password123'
        });

    // A 302 response confirms that the login route redirected after login.
    expect(response.status).toBe(302);

    // Return the authenticated agent for subsequent protected requests.
    return agent;
};

// Group all integration tests for the User API.
describe('User API', () => {

    // Verify that users cannot access the API without signing in.
    test('requires authentication to list users', async () => {
        // Send a request without an authenticated session.
        const response = await request(app).get('/api/users');

        // The API should reject unauthenticated requests.
        expect(response.status).toBe(401);
    });

    // Verify that administrators can retrieve users with sorting
    // and pagination without exposing password hashes.
    test('returns users sorted and paginated without password hashes', async () => {
        // Create and sign in as an administrator.
        const agent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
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

        expect(secondPage.status).toBe(200);

        expect(secondPage.body.users.map((user) => user.username)).toEqual([
            'zoe'
        ]);

        // Request users without pagination parameters to verify default values.
        const defaultPage = await agent.get('/api/users');

        expect(defaultPage.status).toBe(200);

        expect(defaultPage.body).toMatchObject({
            page: 1,
            limit: 10,
            total: 3,
            totalPages: 1
        });
    });

    // Verify that regular users can only retrieve their own account information.
    test('limits regular users to their own account', async () => {
        // Create and sign in as a regular user.
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });

        // Create another account to confirm it is not exposed.
        await createUser({
            displayName: 'Other User',
            username: 'other',
            email: 'other@example.com',
            password: 'password123'
        });

        // Request the users endpoint using the regular user's session.
        const response = await agent.get('/api/users');

        expect(response.status).toBe(200);

        // The API should return only the signed-in user's account.
        expect(response.body).toMatchObject({
            total: 1,
            totalPages: 1
        });

        // Confirm that the returned account belongs to the signed-in user.
        expect(response.body.users.map((user) => user.username)).toEqual([
            'regular'
        ]);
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

        // Search using uppercase letters to verify case-insensitive matching.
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

        // Search for a plus sign to verify special regex characters are escaped.
        const escaped = await agent.get('/api/users?search=%2B');

        expect(escaped.status).toBe(200);

        // Only the email containing the literal plus sign should match.
        expect(escaped.body.users.map((user) => user.username)).toEqual([
            'river'
        ]);
    });

    // Verify that signed-in users can access the user management page
    // and signed-out users are redirected to the login page.
    test('allows signed-in users to view user management and redirects signed-out users', async () => {
        // Request the page without signing in.
        const signedOutResponse = await request(app).get('/users');

        expect(signedOutResponse.status).toBe(302);
        expect(signedOutResponse.headers.location).toBe('/login');

        // Sign in as a regular user.
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });

        // Request the user management page.
        const response = await agent.get('/users');

        expect(response.status).toBe(200);

        // Confirm that the user edit form is present.
        expect(response.text).toContain('id="user-edit-form"');
    });

    // Verify that the administrator user management page includes
    // the role filter, search input, and pagination controls.
    test('renders user management filters and pagination controls', async () => {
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

        // Confirm that the role filter is present.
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
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        // Send a request containing the invalid query parameter.
        const response = await agent.get(`/api/users?${query}`);

        // Invalid pagination values should return 400 Bad Request.
        expect(response.status).toBe(400);
    });

    // Verify that regular users cannot update or delete another user's account.
    // Also verify that users can update their own account and administrators
    // can delete other users.
    test('enforces account ownership for updates and allows an admin to delete users', async () => {
        // Create and sign in as a regular user.
        const ownerAgent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });

        // Create another account to test ownership restrictions.
        await createUser({
            displayName: 'Other User',
            username: 'other',
            email: 'other@example.com',
            password: 'password123'
        });

        // Retrieve both user records so their database IDs can be used.
        const owner = await User.findOne({ username: 'regular' });
        const otherUser = await User.findOne({ username: 'other' });

        // Confirm that both accounts were created.
        expect(owner).not.toBeNull();
        expect(otherUser).not.toBeNull();

        // Attempt to update another user's account.
        const forbiddenUpdate = await ownerAgent
            .put(`/api/users/${otherUser.id}`)
            .send({
                displayName: 'Changed by another user'
            });

        expect(forbiddenUpdate.status).toBe(403);

        // Attempt to delete another user's account.
        const forbiddenDelete = await ownerAgent.delete(
            `/api/users/${otherUser.id}`
        );

        expect(forbiddenDelete.status).toBe(403);

        // Update the signed-in user's own account.
        const ownUpdate = await ownerAgent
            .put(`/api/users/${owner.id}`)
            .send({
                displayName: 'Updated Regular User'
            });

        expect(ownUpdate.status).toBe(200);
        expect(ownUpdate.body.user.displayName).toBe('Updated Regular User');

        // Sign in as an administrator.
        const adminAgent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        // Confirm that an administrator can delete another user's account.
        const deleteResponse = await adminAgent.delete(
            `/api/users/${otherUser.id}`
        );

        expect(deleteResponse.status).toBe(200);
    });
});
