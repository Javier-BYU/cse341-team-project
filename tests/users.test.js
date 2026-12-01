import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import { createUser } from '../src/models/users.js';

describe('Users API', () => {
    test('caps the number of users returned per request at 100', async () => {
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
        expect(response.body.pagination).toMatchObject({
            page: 1,
            limit: 100,
            total: 101
        });
        expect(response.body.users).toHaveLength(100);
    });
});
