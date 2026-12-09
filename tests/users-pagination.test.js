import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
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

describe('User API pagination', () => {
    test('sorts users by username and returns consistent pages without password hashes', async () => {
        const agent = await createAndSignIn({
            displayName: 'Pagination Admin',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        for (let index = 0; index < 11; index += 1) {
            const username = `page-user-${String(index).padStart(2, '0')}`;
            await createUser({
                displayName: username,
                username,
                email: `${username}@example.com`,
                password: 'password123'
            });
        }

        const firstPage = await agent.get('/api/users');
        expect(firstPage.status).toBe(200);
        expect(firstPage.body).toMatchObject({
            page: 1,
            limit: 10,
            total: 12,
            totalPages: 2
        });
        expect(firstPage.body.users.map((user) => user.username)).toEqual([
            'admin',
            'page-user-00',
            'page-user-01',
            'page-user-02',
            'page-user-03',
            'page-user-04',
            'page-user-05',
            'page-user-06',
            'page-user-07',
            'page-user-08'
        ]);
        expect(firstPage.body.users.every(
            (user) => !Object.hasOwn(user, 'passwordHash')
        )).toBe(true);

        const secondPage = await agent.get('/api/users?page=2&limit=10');
        expect(secondPage.body).toMatchObject({
            page: 2,
            limit: 10,
            total: 12,
            totalPages: 2
        });
        expect(secondPage.body.users.map((user) => user.username)).toEqual([
            'page-user-09',
            'page-user-10'
        ]);
    });

    test('caps a requested page size at 100', async () => {
        await createUser({
            displayName: 'Pagination Admin',
            username: 'pagination-admin',
            email: 'pagination-admin@example.com',
            password: 'password123',
            roleName: 'admin'
        });

        const admin = await User.findOne({ username: 'pagination-admin' });
        await User.insertMany(
            Array.from({ length: 100 }, (_, index) => ({
                displayName: `User ${index}`,
                username: `pagination-user-${String(index).padStart(3, '0')}`,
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
                identifier: 'pagination-admin',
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

    test('returns only one regular user with matching pagination metadata', async () => {
        const agent = await createAndSignIn({
            displayName: 'Regular User',
            username: 'regular-user',
            email: 'regular-user@example.com'
        });
        await createUser({
            displayName: 'Other User',
            username: 'other-user',
            email: 'other-user@example.com',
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
            'regular-user'
        ]);
    });

    test.each([
        'page=-1',
        'page=0',
        'page=1.5',
        'page=9007199254740991',
        'limit=0',
        'limit=abc'
    ])('rejects invalid pagination parameter %s', async (query) => {
        const agent = await createAndSignIn({
            displayName: 'Pagination Admin',
            username: 'admin',
            email: 'admin@example.com',
            roleName: 'admin'
        });

        const response = await agent.get(`/api/users?${query}`);
        expect(response.status).toBe(400);
    });

    test('documents pagination parameters and response metadata in Swagger', () => {
        const operation = swaggerSpec.paths['/api/users'].get;
        const parameterNames = operation.parameters.map(
            (parameter) => parameter.name
        );

        expect(parameterNames).toContain('page');
        expect(parameterNames).toContain('limit');
        expect(operation.responses[200].content['application/json'].schema
            .properties).toHaveProperty('totalPages');
    });
});
