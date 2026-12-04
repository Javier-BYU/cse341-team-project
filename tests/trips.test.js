import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { createUser } from '../src/models/users.js';
import seededTrips from '../src/db/seeds/trips.json' with { type: 'json' };
import swaggerSpec from '../src/config/swagger.js';

const createAndSignIn = async (roleName) => {
    const username = `${roleName}-trip-test`;
    await createUser({
        displayName: `${roleName} Trip Test`,
        username,
        email: `${username}@example.com`,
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

const newTrip = {
    id: 'test-trip-api-create',
    name: 'Test Trip API Create',
    description: 'A trip created by the trips API test.',
    region: 'central',
    startStation: 'nagoya',
    endStation: 'toyama',
    duration: '3 hours',
    distance: 100,
    highlights: ['Test highlight'],
    bestSeason: 'spring',
    operatingMonths: [4, 5],
    imageUrl: '/images/routes/alpine-panorama.png'
};

describe('Trip API', () => {
    test('returns trips and pagination metadata with default values', async () => {
        const response = await request(app).get('/api/trips');

        expect(response.status).toBe(200);
        expect(response.body.trips).toHaveLength(Math.min(10, seededTrips.length));
        expect(response.body).toMatchObject({
            page: 1,
            limit: 10,
            total: seededTrips.length,
            totalPages: Math.max(1, Math.ceil(seededTrips.length / 10))
        });
        expect(response.body.trips).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'alpine-panorama',
                    name: 'Alpine Panorama Express'
                })
            ])
        );
    });

    test('returns the requested trip page', async () => {
        const [firstPage, secondPage] = await Promise.all([
            request(app).get('/api/trips?page=1&limit=2'),
            request(app).get('/api/trips?page=2&limit=2')
        ]);

        expect(firstPage.status).toBe(200);
        expect(firstPage.body).toMatchObject({
            page: 1,
            limit: 2,
            total: seededTrips.length,
            totalPages: Math.max(1, Math.ceil(seededTrips.length / 2))
        });
        expect(secondPage.status).toBe(200);
        expect(secondPage.body).toMatchObject({
            page: 2,
            limit: 2,
            total: seededTrips.length,
            totalPages: Math.max(1, Math.ceil(seededTrips.length / 2))
        });
        expect(firstPage.body.trips).toHaveLength(2);
        expect(secondPage.body.trips).toHaveLength(2);
        expect(firstPage.body.trips.map(({ id }) => id)).not.toEqual(
            secondPage.body.trips.map(({ id }) => id)
        );
    });

    test('returns a partial last page with correct pagination metadata', async () => {
        const limit = 5;
        const totalPages = Math.ceil(seededTrips.length / limit);
        const expectedLastPageSize = seededTrips.length - (totalPages - 1) * limit;
        const response = await request(app)
            .get(`/api/trips?page=${totalPages}&limit=${limit}`);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            page: totalPages,
            limit,
            total: seededTrips.length,
            totalPages
        });
        expect(response.body.trips).toHaveLength(expectedLastPageSize);
        expect(response.body.trips.length).toBeLessThan(limit);
    });

    test.each([
        ['region', 'central', (trip) => trip.region === 'central'],
        ['season', 'autumn', (trip) => trip.bestSeason === 'autumn']
    ])('filters by %s independently', async (filter, value, matches) => {
        const matchingTrips = seededTrips.filter(matches);
        const response = await request(app)
            .get(`/api/trips?${filter}=${encodeURIComponent(value)}`);

        expect(response.status).toBe(200);
        expect(response.body.total).toBe(matchingTrips.length);
        expect(response.body.trips).toHaveLength(
            Math.min(10, matchingTrips.length)
        );
        expect(response.body.trips.every(matches)).toBe(true);
    });

    test('filters trips by region and season before paginating', async () => {
        const matchingTrips = seededTrips.filter((trip) =>
            trip.region === 'central' && trip.bestSeason === 'autumn'
        );
        const response = await request(app)
            .get('/api/trips?region=central&season=autumn&page=1&limit=1');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            page: 1,
            limit: 1,
            total: matchingTrips.length,
            totalPages: Math.max(1, matchingTrips.length)
        });
        expect(response.body.trips).toHaveLength(1);
        expect(response.body.trips[0]).toMatchObject({
            region: 'central',
            bestSeason: 'autumn'
        });
    });

    test('combines region, season, and keyword search', async () => {
        const matchingTrips = seededTrips.filter((trip) =>
            trip.region === 'central'
            && trip.bestSeason === 'autumn'
            && /gorge/i.test(`${trip.name} ${trip.description}`)
        );
        const response = await request(app)
            .get('/api/trips?region=central&season=autumn&search=gorge');

        expect(response.status).toBe(200);
        expect(response.body.total).toBe(matchingTrips.length);
        expect(response.body.trips.map(({ id }) => id)).toEqual(
            matchingTrips.map(({ id }) => id)
        );
    });

    test.each([
        ['name', 'ALPINE PANORAMA', 'alpine-panorama'],
        ['description', 'cherry blossom', 'sakura-valley']
    ])('searches trip %s without case sensitivity', async (_field, search, id) => {
        const response = await request(app)
            .get(`/api/trips?search=${encodeURIComponent(search)}`);

        expect(response.status).toBe(200);
        expect(response.body.total).toBe(1);
        expect(response.body.trips).toHaveLength(1);
        expect(response.body.trips[0].id).toBe(id);
    });

    test('treats special regex characters in search as literal text', async () => {
        const response = await request(app)
            .get(`/api/trips?search=${encodeURIComponent('[')}`);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            trips: [],
            total: 0,
            totalPages: 1
        });
    });

    test('returns no trips for a search with no matches', async () => {
        const response = await request(app)
            .get('/api/trips?search=no-trip-has-this-keyword');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            trips: [],
            total: 0,
            totalPages: 1
        });
    });

    test('documents filters in Swagger and serves the Swagger UI', async () => {
        const parameters = swaggerSpec.paths['/api/trips'].get.parameters;
        const response = await request(app).get('/api-docs/');

        expect(parameters).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ name: 'region', in: 'query' }),
                expect.objectContaining({ name: 'season', in: 'query' }),
                expect.objectContaining({ name: 'search', in: 'query' })
            ])
        );
        expect(response.status).toBe(200);
        expect(response.text).toContain('Swagger UI');
    });

    test.each([
        ['page=-1', 'negative page'],
        ['page=0', 'zero page'],
        ['limit=abc', 'non-numeric limit'],
        ['page=1.5', 'fractional page']
    ])('rejects invalid pagination parameter: %s (%s)', async (query) => {
        const response = await request(app).get(`/api/trips?${query}`);

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: 'page and limit must be positive integers'
        });
    });

    test('returns a trip by ID', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'alpine-panorama',
            name: 'Alpine Panorama Express',
            region: 'central',
            bestSeason: 'autumn'
        });
    });

    test('returns 404 for an unknown trip', async () => {
        const response = await request(app).get('/api/trips/not-a-trip');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: 'Trip not found' });
    });

    test('creates a trip as an admin and persists it in the test database', async () => {
        const admin = await createAndSignIn('admin');
        const response = await admin.post('/api/trips').send(newTrip);

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
            message: 'Trip created successfully',
            trip: newTrip
        });

        const storedTrip = await getDb()
            .collection('trips')
            .findOne({ id: newTrip.id });
        expect(storedTrip).toMatchObject(newTrip);
    });

    test('updates a trip as an admin and persists the change', async () => {
        const admin = await createAndSignIn('admin');
        const response = await admin
            .put('/api/trips/alpine-panorama')
            .send({ name: 'Updated Alpine Panorama Express' });

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            message: 'Trip updated successfully',
            trip: {
                id: 'alpine-panorama',
                name: 'Updated Alpine Panorama Express'
            }
        });

        const storedTrip = await getDb()
            .collection('trips')
            .findOne({ id: 'alpine-panorama' });
        expect(storedTrip.name).toBe('Updated Alpine Panorama Express');
    });

    test('deletes a trip as an admin and removes it from the test database', async () => {
        const admin = await createAndSignIn('admin');
        const response = await admin.delete('/api/trips/alpine-panorama');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            message: 'Trip deleted successfully',
            trip: { id: 'alpine-panorama' }
        });

        const storedTrip = await getDb()
            .collection('trips')
            .findOne({ id: 'alpine-panorama' });
        expect(storedTrip).toBeNull();
    });

    test('requires an admin to create, update, or delete trips', async () => {
        const requests = [
            ['create', (agent) => agent.post('/api/trips').send(newTrip)],
            [
                'update',
                (agent) => agent
                    .put('/api/trips/alpine-panorama')
                    .send({ name: 'Unauthorized Update' })
            ],
            ['delete', (agent) => agent.delete('/api/trips/alpine-panorama')]
        ];

        for (const [operation, sendRequest] of requests) {
            const signedOutResponse = await sendRequest(request(app));
            expect(signedOutResponse.status, `signed out: ${operation}`).toBe(401);
        }

        const user = await createAndSignIn('user');
        for (const [operation, sendRequest] of requests) {
            const userResponse = await sendRequest(user);
            expect(userResponse.status, `regular user: ${operation}`).toBe(403);
        }

        const trips = getDb().collection('trips');
        expect(await trips.findOne({ id: newTrip.id })).toBeNull();
        expect((await trips.findOne({ id: 'alpine-panorama' })).name)
            .toBe('Alpine Panorama Express');
    });
});
