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

        // Confirm that the returned schedules belong to the requested trip.
        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    tripId: 'alpine-panorama'
                })
            ])
        );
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
            response.body.every((schedule) => schedule.months.includes(4))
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

    // Check that the API returns 404 when the trip has no schedules for the requested month.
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

        // Confirm that the page contains the month selector used to filter schedules.
        expect(response.text).toContain('id="schedule-month"');

        // Confirm that the page references the schedules API endpoint.
        expect(response.text).toContain('/api/trips/');

        // Confirm that the page displays a loading message while schedules are retrieved.
        expect(response.text).toContain('Loading schedules...');
    });

    // Check that the schedule endpoint and its query parameters are documented in Swagger.
    test('documents the schedule endpoint and month query in Swagger', async () => {

        // Retrieve the GET operation for the trip schedules endpoint
        // from the generated Swagger specification.
        const operation = swaggerSpec.paths[
            '/api/trips/{tripId}/schedules'
        ]?.get;

        // Request the Swagger UI page to verify that the documentation is accessible.
        const response = await request(app).get('/api-docs/');

        // Confirm that Swagger contains documentation for this endpoint.
        expect(operation).toBeDefined();

        // Confirm that the endpoint documents both required path and optional query parameters.
        expect(operation.parameters).toEqual(
            expect.arrayContaining([
                // tripId identifies the trip whose schedules are being requested.
                expect.objectContaining({
                    name: 'tripId',
                    in: 'path',
                    required: true
                }),

                // month allows users to filter schedules by a particular month.
                expect.objectContaining({
                    name: 'month',
                    in: 'query'
                })
            ])
        );

        // Confirm that the Swagger documentation page loads successfully.
        expect(response.status).toBe(200);

        // Confirm that the returned page contains the Swagger UI interface.
        expect(response.text).toContain('Swagger UI');
    });
});
  test('returns all schedules for a trip', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama/schedules');

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(2);
    expect(response.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tripId: 'alpine-panorama' })
      ])
    );
    expect(
      response.body.every((schedule) => schedule.tripId === 'alpine-panorama')
    ).toBe(true);
  });

  test('filters schedules by month', async () => {
    const response = await request(app).get(
      '/api/trips/alpine-panorama/schedules?month=4'
    );

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(2);
    expect(response.body.every((schedule) => schedule.months.includes(4))).toBe(true);
  });

  test('rejects invalid months', async () => {
    const response = await request(app).get(
      '/api/trips/alpine-panorama/schedules?month=13'
    );

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  test('returns not found when no schedules match the trip and month', async () => {
    const response = await request(app).get(
      '/api/trips/alpine-panorama/schedules?month=12'
    );

    expect(response.status).toBe(404);
  });

  test('renders trip details with the asynchronous schedule selector', async () => {
    const response = await request(app).get('/trips/alpine-panorama');

    expect(response.status).toBe(200);
    expect(response.text).toContain('id="schedule-month"');
    expect(response.text).toContain('/api/trips/');
    expect(response.text).toContain('Loading schedules...');
  });

  test('documents the schedule endpoint and month query in Swagger', async () => {
    const operation = swaggerSpec.paths['/api/trips/{tripId}/schedules'].get;
    const scheduleByIdOperation = swaggerSpec.paths['/api/schedules/{id}'].get;
    const response = await request(app).get('/api-docs/');

    expect(operation.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'month', in: 'query' })
      ])
    );
    expect(scheduleByIdOperation).toBeDefined();
    expect(scheduleByIdOperation.summary).toBe('Get a schedule by ID');
    expect(scheduleByIdOperation.responses).toHaveProperty('200');
    expect(scheduleByIdOperation.responses).toHaveProperty('404');
    expect(response.status).toBe(200);
    expect(response.text).toContain('Swagger UI');
  });
});

describe('GET /api/schedules', () => {
  test('returns all seeded schedules', async () => {
    const response = await request(app).get('/api/schedules');

    expect(response.status).toBe(200);
    expect(response.body.schedules).toHaveLength(14);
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

describe('GET /api/schedules/:id', () => {
  test('returns the correct schedule by ID', async () => {
    const response = await request(app).get('/api/schedules/1');

    expect(response.status).toBe(200);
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

  test('returns 404 for a nonexistent schedule ID', async () => {
    const response = await request(app).get('/api/schedules/999');

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });
});
