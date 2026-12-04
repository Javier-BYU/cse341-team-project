import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import { createUser } from '../src/models/users.js';

const createAndSignIn = async ({
    displayName,
    username,
    email,
    roleName = 'user'
}) => {
    await createUser({
        displayName,
        username,
        email,
        password: 'password123',
        roleName
    });

    const agent = request.agent(app);
    const response = await agent
        .post('/login')
        .type('form')
        .send({ identifier: username, password: 'password123' });

    expect(response.status).toBe(302);

    return agent;
};

const expectNoPrivateAuthData = (value) => {
    if (Array.isArray(value)) {
        value.forEach(expectNoPrivateAuthData);
        return;
    }

    if (value && typeof value === 'object') {
        for (const [key, nestedValue] of Object.entries(value)) {
            expect(key).not.toMatch(/password|token|secret|credential/i);
            expectNoPrivateAuthData(nestedValue);
        }
    }
};

describe('Users API', () => {
    test('requires authentication to list users', async () => {
        const response = await request(app).get('/api/users');

        expect(response.status).toBe(401);
    });

    test('registers a user and stores only a password hash', async () => {
        const response = await request(app)
            .post('/register')
            .type('form')
            .send({
                displayName: 'Registered User',
                username: 'registered-user',
                email: 'registered-user@example.com',
                password: 'password123',
                confirmPassword: 'password123'
            });

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login?registered=1');

        const user = await User.findOne({ username: 'registered-user' })
            .select('+passwordHash')
            .lean();
        expect(user).toMatchObject({
            displayName: 'Registered User',
            username: 'registered-user',
            email: 'registered-user@example.com'
        });
        expect(user.passwordHash).not.toBe('password123');
        expect(user.passwordHash).toContain(':');
    });

    test('returns sorted and paginated users without password hashes', async () => {
        const agent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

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

        const response = await agent.get('/api/users?page=1&limit=2');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            page: 1,
            limit: 2,
            total: 3,
            totalPages: 2
        });
        expect(response.body.users.map((user) => user.username)).toEqual([
            'admin',
            'alice'
        ]);
        expect(response.body.users.every(
            (user) => !Object.hasOwn(user, 'passwordHash')
        )).toBe(true);

        const secondPage = await agent.get('/api/users?page=2&limit=2');
        expect(secondPage.body.users.map((user) => user.username)).toEqual([
            'zoe'
        ]);

        const defaultPage = await agent.get('/api/users');
        expect(defaultPage.body).toMatchObject({
            page: 1,
            limit: 10,
            total: 3,
            totalPages: 1
        });
    });

    test('caps a requested page size at 100', async () => {
        await createUser({
            displayName: 'Pagination Admin',
            username: 'paginationadmin',
            email: 'paginationadmin@example.com',
            password: 'password123',
            roleName: 'admin'
        });

        const admin = await User.findOne({ username: 'paginationadmin' });
        await User.insertMany(
            Array.from({ length: 100 }, (_, index) => ({
                displayName: `User ${index}`,
                username: `pagination-user-${index}`,
                email: `pagination-user-${index}@example.com`,
                passwordHash: 'test-hash',
                role: admin.role
            }))
        );

        const agent = request.agent(app);
        await agent
            .post('/login')
            .type('form')
            .send({
                identifier: 'paginationadmin',
                password: 'password123'
            });

        const response = await agent.get('/api/users?limit=1000');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            page: 1,
            limit: 100,
            total: 101
        });
        expect(response.body.users).toHaveLength(100);
    });

    test('combines role, case-insensitive search, and pagination', async () => {
        const agent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        for (const [username, email] of [
            ['river-one', 'river+one@example.com'],
            ['river-two', 'river-two@example.com']
        ]) {
            await createUser({
                displayName: `River ${username}`,
                username,
                email,
                password: 'password123'
            });
        }

        await createUser({
            displayName: 'River Administrator',
            username: 'river-admin',
            email: 'river-admin@example.com',
            password: 'password123',
            roleName: 'admin'
        });

        const firstPage = await agent.get(
            '/api/users?role=user&search=RIVER&page=1&limit=1'
        );
        expect(firstPage.status).toBe(200);
        expect(firstPage.body).toMatchObject({
            page: 1,
            limit: 1,
            total: 2,
            totalPages: 2
        });
        expect(firstPage.body.users[0].username).toBe('river-one');

        const secondPage = await agent.get(
            '/api/users?role=user&search=RIVER&page=2&limit=1'
        );
        expect(secondPage.body.users[0].username).toBe('river-two');

        const escaped = await agent.get('/api/users?search=%2B');
        expect(escaped.status).toBe(200);
        expect(escaped.body.users.map((user) => user.username)).toEqual([
            'river-one'
        ]);
    });

    test('limits regular users to their own account with the same response shape', async () => {
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular',
            email: 'regular@example.com'
        });

        await createUser({
            displayName: 'Other User',
            username: 'other',
            email: 'other@example.com',
            password: 'password123'
        });

        const response = await agent.get('/api/users');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            page: 1,
            limit: 10,
            total: 1,
            totalPages: 1
        });
        expect(response.body.users.map((user) => user.username)).toEqual([
            'regular'
        ]);

        const filtered = await agent.get('/api/users?role=admin');
        expect(filtered.body).toMatchObject({
            page: 1,
            limit: 10,
            total: 0,
            totalPages: 1,
            users: []
        });
    });

    test('returns a user profile to an admin and to its owner without private authentication data', async () => {
        const ownerAgent = await createAndSignIn({
            displayName: 'Profile Owner',
            username: 'profile-owner',
            email: 'profile-owner@example.com'
        });
        const owner = await User.findOne({ username: 'profile-owner' });
        const otherUser = await createUser({
            displayName: 'Other Profile',
            username: 'other-profile',
            email: 'other-profile@example.com',
            password: 'password123'
        });

        const ownResponse = await ownerAgent.get(`/api/users/${owner.id}`);
        expect(ownResponse.status).toBe(200);
        expect(ownResponse.body.user).toMatchObject({
            _id: owner.id,
            username: 'profile-owner',
            displayName: 'Profile Owner',
            role: { name: 'user' }
        });
        expectNoPrivateAuthData(ownResponse.body);
        expect(ownResponse.text).not.toContain('password123');

        const forbiddenResponse = await ownerAgent.get(
            `/api/users/${otherUser.id}`
        );
        expect(forbiddenResponse.status).toBe(403);

        const adminAgent = await createAndSignIn({
            displayName: 'Profile Admin',
            username: 'profile-admin',
            email: 'profile-admin@example.com',
            roleName: 'admin'
        });
        const adminResponse = await adminAgent.get(
            `/api/users/${otherUser.id}`
        );
        expect(adminResponse.status).toBe(200);
        expect(adminResponse.body.user).toMatchObject({
            _id: otherUser.id,
            username: 'other-profile',
            role: { name: 'user' }
        });
        expectNoPrivateAuthData(adminResponse.body);
    });

    test('rejects invalid pagination and filter parameters', async () => {
        const agent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        for (const query of [
            'page=-1',
            'page=0',
            'page=1.5',
            'page=9007199254740991',
            'limit=0',
            'limit=abc',
            'role=unknown',
            'search=value&search=other'
        ]) {
            const response = await agent.get(`/api/users?${query}`);
            expect(response.status, query).toBe(400);
        }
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
        expect(response.text).toContain('id="users-role-filter"');
        expect(response.text).toContain('id="users-search"');
        expect(response.text).toContain('id="users-previous"');
        expect(response.text).toContain('id="users-next"');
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
        expect(await User.findById(otherUser.id).select('displayName').lean())
            .toMatchObject({ displayName: 'Other User' });

        const forbiddenDelete = await ownerAgent.delete(
            `/api/users/${otherUser.id}`
        );
        expect(forbiddenDelete.status).toBe(403);
        expect(await User.exists({ _id: otherUser.id })).not.toBeNull();

        const ownUpdate = await ownerAgent
            .put(`/api/users/${owner.id}`)
            .send({ displayName: 'Updated Regular User' });
        expect(ownUpdate.status).toBe(200);
        expect(ownUpdate.body.user.displayName).toBe('Updated Regular User');
        expectNoPrivateAuthData(ownUpdate.body);
        expect(await User.findById(owner.id).select('displayName').lean())
            .toMatchObject({ displayName: 'Updated Regular User' });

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
        expect(await User.exists({ _id: otherUser.id })).toBeNull();
    });

    test('allows an admin to update another user and persists the change', async () => {
        const adminAgent = await createAndSignIn({
            displayName: 'Update Admin',
            username: 'update-admin',
            email: 'update-admin@example.com',
            roleName: 'admin'
        });
        const target = await createUser({
            displayName: 'Original Name',
            username: 'update-target',
            email: 'update-target@example.com',
            password: 'password123'
        });

        const response = await adminAgent
            .put(`/api/users/${target.id}`)
            .send({ displayName: 'Updated by Admin' });

        expect(response.status).toBe(200);
        expect(response.body.user.displayName).toBe('Updated by Admin');
        expectNoPrivateAuthData(response.body);
        expect(await User.findById(target.id).select('displayName').lean())
            .toMatchObject({ displayName: 'Updated by Admin' });
    });

    test('requires authentication to update or delete a user', async () => {
        const target = await createUser({
            displayName: 'Protected User',
            username: 'protected-user',
            email: 'protected-user@example.com',
            password: 'password123'
        });

        const updateResponse = await request(app)
            .put(`/api/users/${target.id}`)
            .send({ displayName: 'Unauthorized Update' });
        const deleteResponse = await request(app)
            .delete(`/api/users/${target.id}`);

        expect(updateResponse.status).toBe(401);
        expect(deleteResponse.status).toBe(401);
        expect(await User.findById(target.id).select('displayName').lean())
            .toMatchObject({ displayName: 'Protected User' });
    });

    test('allows users to delete their own account', async () => {
        const ownerAgent = await createAndSignIn({
            displayName: 'Delete Owner',
            username: 'delete-owner',
            email: 'delete-owner@example.com'
        });
        const owner = await User.findOne({ username: 'delete-owner' });

        const response = await ownerAgent.delete(`/api/users/${owner.id}`);

        expect(response.status).toBe(200);
        expectNoPrivateAuthData(response.body);
        expect(await User.exists({ _id: owner.id })).toBeNull();
    });

    test('returns an empty result and zero total when search has no matches', async () => {
        const adminAgent = await createAndSignIn({
            displayName: 'Search Admin',
            username: 'search-admin',
            email: 'search-admin@example.com',
            roleName: 'admin'
        });

        const response = await adminAgent.get(
            '/api/users?search=not-a-real-user'
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            users: [],
            page: 1,
            limit: 10,
            total: 0,
            totalPages: 1
        });
    });

    test.each([
        ['display name', 'Distinctive Name'],
        ['username', 'unique-handle'],
        ['email', 'mailneedle']
    ])('searches users by %s', async (_field, search) => {
        const adminAgent = await createAndSignIn({
            displayName: 'Search Admin',
            username: 'search-admin',
            email: 'search-admin@example.com',
            roleName: 'admin'
        });
        const target = await createUser({
            displayName: 'Distinctive Name',
            username: 'unique-handle',
            email: 'mailneedle@example.com',
            password: 'password123'
        });

        const response = await adminAgent.get(
            `/api/users?search=${encodeURIComponent(search)}`
        );

        expect(response.status).toBe(200);
        expect(response.body.total).toBe(1);
        expect(response.body.users.map((user) => user._id)).toEqual([
            target.id
        ]);
    });

});
