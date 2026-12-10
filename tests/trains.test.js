import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import swaggerSpec from '../src/config/swagger.js';

const makeTrain = (index) => ({
  id: `test-train-${String(index).padStart(2, '0')}`,
  name: `Test Train ${index}`,
  operator: 'Test Railway',
  type: 'Passenger',
  maxSpeedKmh: 100 + index,
  capacity: 200 + index,
  powerSource: 'Electric'
});

describe('GET /api/trains', () => {
  test('returns a successful JSON response', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toHaveProperty('trains');
    expect(response.body.trains).toBeInstanceOf(Array);
  });

  test('returns the trains from the starter data', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(4);
    expect(response.body).toMatchObject({
      page: 1,
      limit: 10,
      total: 4,
      totalPages: 1
    });
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'series-e353',
          name: 'Series E353 Limited Express',
          powerSource: 'Electric'
        })
      ])
    );
  });

  test('returns a train added to the test database', async () => {
    await getDb().collection('trains').insertOne({
      id: 'test-express',
      name: 'Test Express',
      operator: 'Test Railway'
    });

    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'test-express',
          name: 'Test Express'
        })
      ])
    );
  });

  test('paginates more than ten isolated records with stable ordering and totals', async () => {
    await getDb().collection('trains').insertMany(
      Array.from({ length: 21 }, (_, index) => makeTrain(21 - index))
    );

    const firstPage = await request(app).get('/api/trains');
    const defaultSecondPage = await request(app).get('/api/trains?page=2');
    const defaultThirdPage = await request(app).get('/api/trains?page=3');
    const secondPage = await request(app).get('/api/trains?page=2&limit=5');
    const thirdPage = await request(app).get('/api/trains?page=3&limit=5');
    const finalPage = await request(app).get('/api/trains?page=5&limit=5');

    expect(firstPage.status).toBe(200);
    expect(firstPage.body).toMatchObject({
      page: 1,
      limit: 10,
      total: 25,
      totalPages: 3
    });
    expect(firstPage.body.trains.map(({ id }) => id)).toEqual([
      'kiha-261', 'series-287', 'series-e353', 'steam-c11',
      ...Array.from({ length: 6 }, (_, index) => `test-train-${String(index + 1).padStart(2, '0')}`)
    ]);

    expect(defaultSecondPage.body).toMatchObject({
      page: 2, limit: 10, total: 25, totalPages: 3
    });
    expect(defaultSecondPage.body.trains).toHaveLength(10);
    expect(defaultThirdPage.body).toMatchObject({
      page: 3, limit: 10, total: 25, totalPages: 3
    });
    expect(defaultThirdPage.body.trains).toHaveLength(5);

    expect(secondPage.body).toMatchObject({
      page: 2,
      limit: 5,
      total: 25,
      totalPages: 5
    });
    expect(secondPage.body.trains.map(({ id }) => id)).toEqual([
      'test-train-02', 'test-train-03', 'test-train-04',
      'test-train-05', 'test-train-06'
    ]);

    expect(thirdPage.body).toMatchObject({
      page: 3,
      limit: 5,
      total: 25,
      totalPages: 5
    });
    expect(thirdPage.body.trains.map(({ id }) => id)).toEqual([
      'test-train-07', 'test-train-08', 'test-train-09',
      'test-train-10', 'test-train-11'
    ]);

    expect(finalPage.body).toMatchObject({
      page: 5,
      limit: 5,
      total: 25,
      totalPages: 5
    });
    expect(finalPage.body.trains.map(({ id }) => id)).toEqual([
      'test-train-17', 'test-train-18', 'test-train-19',
      'test-train-20', 'test-train-21'
    ]);

    const outOfRange = await request(app).get('/api/trains?page=6&limit=5');
    expect(outOfRange.status).toBe(200);
    expect(outOfRange.body).toMatchObject({
      trains: [], page: 6, limit: 5, total: 25, totalPages: 5
    });
  });

  test('returns valid empty pagination metadata when no records match the database', async () => {
    await getDb().collection('trains').deleteMany({});

    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      trains: [], page: 1, limit: 10, total: 0, totalPages: 1
    });
  });

  test.each([
    'page=0', 'page=-1', 'page=1.5', 'page=abc',
    'page=9007199254740992', 'page=1&page=2',
    'limit=0', 'limit=-1', 'limit=1.5', 'limit=abc',
    'limit=9007199254740992', 'limit=10&limit=20', 'limit=101'
  ])('rejects invalid pagination query: %s', async (query) => {
    const response = await request(app).get(`/api/trains?${query}`);

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  test('rejects offsets that cannot be represented safely', async () => {
    const response = await request(app).get('/api/trains?page=9007199254740991&limit=2');

    expect(response.status).toBe(400);
  });

  test('documents the train pagination endpoint and serves Swagger UI', async () => {
    const response = await request(app).get('/api-docs/');
    const pageResponse = await request(app).get('/trains');
    const operation = swaggerSpec.paths['/api/trains'].get;

    expect(operation.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'page', in: 'query' }),
      expect.objectContaining({ name: 'limit', in: 'query' })
    ]));
    expect(operation.responses).toHaveProperty('200');
    expect(operation.responses).toHaveProperty('400');
    expect(operation.responses).toHaveProperty('500');
    expect(response.status).toBe(200);
    expect(response.text).toContain('Swagger UI');
    expect(pageResponse.status).toBe(200);
    expect(pageResponse.text).toContain('trains-previous');
    expect(pageResponse.text).toContain('trains-next');
    expect(pageResponse.text).toContain('train-card-template');
  });
});
