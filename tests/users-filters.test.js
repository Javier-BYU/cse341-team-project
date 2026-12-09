
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { createUser } from '../src/models/users.js';
import swaggerSpec from '../src/config/swagger.js';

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

describe('User API role filter and keyword search', () => {
    test('searches display name, username, and email without case sensitivity', async () => {
        const agent = await createAndSignIn({
            displayName: 'Search Admin',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });
        await createUser({
            displayName: 'River Person',
            username: 'river-user',
            email: 'river+special@example.com',
            password: 'password123'
        });

        const byName = await agent.get('/api/users?search=RIVER%20PERSON');
        expect(byName.body.users.map((user) => user.username)).toEqual([
            'river-user'
        ]);

        const byUsername = await agent.get('/api/users?search=RIVER-USER');
        expect(byUsername.body.users.map((user) => user.username)).toEqual([
            'river-user'
        ]);

        const byEmail = await agent.get('/api/users?search=RIVER%2BSPECIAL');
        expect(byEmail.body.users.map((user) => user.username)).toEqual([
            'river-user'
        ]);
    });

    test('combines exact role filtering with search and pagination', async () => {
        const agent = await createAndSignIn({
            displayName: 'Admin User',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        for (const username of ['river-one', 'river-two']) {
            await createUser({
                displayName: `River ${username}`,
                username,
                email: `${username}@example.com`,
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
        expect(firstPage.body.users.map((user) => user.username)).toEqual([
            'river-one'
        ]);

        const secondPage = await agent.get(
            '/api/users?role=user&search=RIVER&page=2&limit=1'
        );
        expect(secondPage.body.users.map((user) => user.username)).toEqual([
            'river-two'
        ]);

        const onlyAdmins = await agent.get('/api/users?role=admin');
        expect(onlyAdmins.body.users.map((user) => user.username)).toEqual([
            'admin',
            'river-admin'
        ]);
    });

    test('treats regex characters literally and reports empty filtered results', async () => {
        const agent = await createAndSignIn({
            displayName: 'Search Admin',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });
        await createUser({
            displayName: 'Plus Address',
            username: 'plus-user',
            email: 'plus+user@example.com',
            password: 'password123'
        });

        const escaped = await agent.get('/api/users?search=%2B');
        expect(escaped.body.users.map((user) => user.username)).toEqual([
            'plus-user'
        ]);

        const noMatches = await agent.get(
            '/api/users?role=user&search=no-such-user'
        );
        expect(noMatches.status).toBe(200);
        expect(noMatches.body).toMatchObject({
            users: [],
            total: 0,
            totalPages: 1
        });
    });

    test('keeps regular-user results restricted to the signed-in account', async () => {
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular-user',
            email: 'regular@example.com'
        });
        await createUser({
            displayName: 'Other User',
            username: 'other-user',
            email: 'other@example.com',
            password: 'password123'
        });

        const response = await agent.get('/api/users?role=user&search=other');
        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            total: 0,
            totalPages: 1,
            users: []
        });
    });

    test('documents role and search parameters in Swagger', () => {
        const operation = swaggerSpec.paths['/api/users'].get;
        const parameterNames = operation.parameters.map(
            (parameter) => parameter.name
        );

        expect(parameterNames).toContain('role');
        expect(parameterNames).toContain('search');
    });

    test('renders role and search controls on the user management page', async () => {
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular-user',
            email: 'regular@example.com'
        });

        const response = await agent.get('/users');
        expect(response.status).toBe(200);
        expect(response.text).toContain('id="users-role-filter"');
        expect(response.text).toContain('id="users-search"');
    });

    test('renders pagination controls on the admin user-management page', async () => {
        const agent = await createAndSignIn({
            displayName: 'Pagination Admin',
            username: 'pagination-admin',
            email: 'pagination-admin@example.com',
            roleName: 'admin'
        });

        const response = await agent.get('/admin/users');

        expect(response.status).toBe(200);
        expect(response.text).toContain('id="users-previous"');
        expect(response.text).toContain('id="users-next"');
    });
});
