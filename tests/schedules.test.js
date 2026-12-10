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
