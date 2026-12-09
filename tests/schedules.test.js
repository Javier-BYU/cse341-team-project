// Import Vitest tools for grouping tests, checking results, and defining test cases.
import { describe, expect, test } from 'vitest';

// Supertest allows us to send HTTP requests to the Express application.
import request from 'supertest';

// Import the Express application so the tests can access its routes.
import app from '../app.js';

// Import the generated Swagger documentation specification.
import swaggerSpec from '../src/config/swagger.js';

// Group all tests related to retrieving trip schedules.
describe('GET /api/trips/:tripId/schedules', () => {

    // Check that the API returns all schedules belonging to a specific trip.
    test('returns all schedules for a trip', async () => {
        const response = await request(app)
            .get('/api/trips/alpine-panorama/schedules');

        // Confirm that the request was successful.
        expect(response.status).toBe(200);

        // Confirm that the trip has two schedules.
        expect(response.body).toHaveLength(2);

        // Confirm that all returned schedules belong to the requested trip.
        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    tripId: 'alpine-panorama'
                })
            ])
        );

        // Verify that no schedules from another trip are included.
        expect(
            response.body.every(
                (schedule) => schedule.tripId === 'alpine-panorama'
            )
        ).toBe(true);
    });

    // Check that the API can filter schedules using a specific month.
    test('filters schedules by month', async () => {
        const response = await request(app)
            .get('/api/trips/alpine-panorama/schedules?month=4');

        // Confirm that the request was successful.
        expect(response.status).toBe(200);

        // Confirm that two schedules are available for the selected month.
        expect(response.body).toHaveLength(2);

        // Every returned schedule must include April (month 4).
        expect(
            response.body.every(
                (schedule) => schedule.months.includes(4)
            )
        ).toBe(true);
    });

    // Check that the API rejects month values outside the valid range of 1–12.
    test('rejects invalid months', async () => {
        const response = await request(app)
            .get('/api/trips/alpine-panorama/schedules?month=13');

        // An invalid month should return a 400 Bad Request response.
        expect(response.status).toBe(400);

        // Confirm that the response includes an error message.
        expect(response.body).toHaveProperty('error');
    });

    // Check that the API returns 404 when no schedules match the requested month.
    test('returns not found when no schedules match the trip and month', async () => {
        const response = await request(app)
            .get('/api/trips/alpine-panorama/schedules?month=12');

        // No matching schedules should return a 404 Not Found response.
        expect(response.status).toBe(404);
    });

    // Check that the trip details page includes the asynchronous schedule selector.
    test('renders trip details with the asynchronous schedule selector', async () => {
        const response = await request(app)
            .get('/trips/alpine-panorama');

        // Confirm that the trip details page loads successfully.
        expect(response.status).toBe(200);

        // Confirm that the page contains the month selector.
        expect(response.text).toContain('id="schedule-month"');

        // Confirm that the page references the schedules API endpoint.
        expect(response.text).toContain('/api/trips/');

        // Confirm that the page displays a loading message.
        expect(response.text).toContain('Loading schedules...');
    });

    // Check that the schedule endpoint and its query parameters
    // are documented in the generated Swagger specification.
    test('documents the schedule endpoint and month query in Swagger', async () => {

        // Retrieve the GET operation for the trip schedules endpoint.
        const operation = swaggerSpec.paths[
            '/api/trips/{tripId}/schedules'
        ]?.get;

        // Retrieve the GET operation for an individual schedule.
        const scheduleByIdOperation = swaggerSpec.paths[
            '/api/schedules/{id}'
        ]?.get;

        // Request the Swagger UI page.
        const response = await request(app).get('/api-docs/');

        // Confirm that the trip schedules endpoint is documented.
        expect(operation).toBeDefined();

        // Confirm that the endpoint documents the required tripId path parameter
        // and the optional month query parameter.
        expect(operation.parameters).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    name: 'tripId',
                    in: 'path',
                    required: true
                }),

                expect.objectContaining({
                    name: 'month',
                    in: 'query'
                })
            ])
        );

        // Confirm that the individual schedule endpoint is documented.
        expect(scheduleByIdOperation).toBeDefined();

        // Verify the individual schedule endpoint documentation.
        expect(scheduleByIdOperation.summary).toBe('Get a schedule by ID');

        // Confirm that successful and unsuccessful responses are documented.
        expect(scheduleByIdOperation.responses).toHaveProperty('200');
        expect(scheduleByIdOperation.responses).toHaveProperty('404');

        // Confirm that the Swagger documentation page loads successfully.
        expect(response.status).toBe(200);

        // Confirm that the returned page contains the Swagger UI interface.
        expect(response.text).toContain('Swagger UI');
    });
});

// Group tests for retrieving all schedules.
describe('GET /api/schedules', () => {

    // Check that the API returns all seeded schedules.
    test('returns all seeded schedules', async () => {
        const response = await request(app)
            .get('/api/schedules');

        // Confirm that the request was successful.
        expect(response.status).toBe(200);

        // Confirm that the expected number of schedules is returned.
        expect(response.body.schedules).toHaveLength(14);

        // Confirm that a known seeded schedule is included.
        expect(response.body.schedules).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 1,
                    tripId: 'alpine-panorama',
                    departureTime: '08:30'
                })
            ])
        );
    });
});

// Group tests for retrieving an individual schedule by its ID.
describe('GET /api/schedules/:id', () => {

    // Check that the API returns the correct schedule for a valid ID.
    test('returns the correct schedule by ID', async () => {
        const response = await request(app)
            .get('/api/schedules/1');

        // Confirm that the request was successful.
        expect(response.status).toBe(200);

        // Verify the returned schedule details.
        expect(response.body.schedule).toEqual(
            expect.objectContaining({
                id: 1,
                tripId: 'alpine-panorama',
                departureTime: '08:30',
                arrivalTime: '13:00',
                status: true
            })
        );
    });

    // Check that the API returns 404 for a schedule that does not exist.
    test('returns 404 for a nonexistent schedule ID', async () => {
        const response = await request(app)
            .get('/api/schedules/999');

        // Confirm that the API returns Not Found.
        expect(response.status).toBe(404);

        // Confirm that the response includes an error message.
        expect(response.body).toHaveProperty('error');
    });
});
