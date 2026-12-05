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
      trains: [], page: 1, limit: 10, total: 0, totalPages: 1,
      applied: { search: '', type: null, sortBy: 'id', sortOrder: 'asc' },
      availableTypes: []
    });
  });

  test('searches keywords case-insensitively and treats regex metacharacters literally', async () => {
    await getDb().collection('trains').insertOne({
      ...makeTrain(90), id: 'literal-special', name: 'Express .* Special'
    });

    const insensitive = await request(app).get('/api/trains?search=cOaStAl');
    const literal = await request(app).get('/api/trains').query({ search: '.*' });

    expect(insensitive.status).toBe(200);
    expect(insensitive.body.trains.map(({ id }) => id)).toEqual(['series-287']);
    expect(literal.status).toBe(200);
    expect(literal.body.trains.map(({ id }) => id)).toEqual(['literal-special']);
    expect(literal.body.applied.search).toBe('.*');
  });

  test('filters by actual stored train type and reports applied metadata', async () => {
    const response = await request(app).get('/api/trains?type=steam%20excursion');

    expect(response.status).toBe(200);
    expect(response.body.trains.map(({ id }) => id)).toEqual(['steam-c11']);
    expect(response.body.total).toBe(1);
    expect(response.body.applied.type).toBe('Steam Excursion');
    expect(response.body.availableTypes).toEqual([
      'Diesel Limited Express', 'Limited Express', 'Steam Excursion'
    ]);
  });

  test('sorts string and numeric fields in either direction with stable tie ordering', async () => {
    const ascending = await request(app).get('/api/trains?sortBy=name&sortOrder=asc');
    const descending = await request(app).get('/api/trains?sortBy=maxSpeedKmh&sortOrder=desc');
    const capacity = await request(app).get('/api/trains?sortBy=capacity&sortOrder=asc');

    expect(ascending.body.trains.map(({ name }) => name)).toEqual([
      'C11 Heritage Steam Set', 'KiHa 261 North Scenic',
      'Series 287 Coastal Arrow', 'Series E353 Limited Express'
    ]);
    expect(descending.body.trains.map(({ maxSpeedKmh }) => maxSpeedKmh)).toEqual([130, 130, 120, 65]);
    expect(descending.body.trains.slice(0, 2).map(({ id }) => id)).toEqual(['series-287', 'series-e353']);
    expect(capacity.body.trains.map(({ capacity }) => capacity)).toEqual([180, 290, 330, 360]);
  });

  test('combines search, type, sort, and pagination using filtered totals', async () => {
    await getDb().collection('trains').insertMany(Array.from({ length: 9 }, (_, index) => ({
      ...makeTrain(index + 100),
      id: `limited-express-${index}`,
      name: `Express Regional ${index}`,
      type: 'Limited Express',
      capacity: 300 + index
    })));

    const response = await request(app).get(
      '/api/trains?search=express&type=limited%20express&sortBy=capacity&sortOrder=desc&page=2&limit=5'
    );

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ page: 2, limit: 5, total: 11, totalPages: 3 });
    expect(response.body.trains).toHaveLength(5);
    expect(response.body.trains.map(({ capacity }) => capacity)).toEqual([305, 304, 303, 302, 301]);
    expect(response.body.applied).toEqual({
      search: 'express', type: 'Limited Express', sortBy: 'capacity', sortOrder: 'desc'
    });
  });

  test('returns an empty filtered page and filtered totals when there are no matches', async () => {
    const response = await request(app).get('/api/trains?search=no-such-train');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ trains: [], total: 0, totalPages: 1 });
    expect(response.body.applied.search).toBe('no-such-train');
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

  test.each([
    'unknown=value', 'search=x&search=y', 'type=not-a-real-type', 'type=',
    'sortBy=id', 'sortBy=operator', 'sortOrder=up', 'sortOrder=',
    'search%5Bterm%5D=foo', 'sortBy%5Bname%5D=true'
  ])('rejects invalid train query: %s', async (query) => {
    const response = await request(app).get(`/api/trains?${query}`);

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  test('documents the train pagination endpoint and serves Swagger UI', async () => {
    const response = await request(app).get('/api-docs/');
    const pageResponse = await request(app).get('/trains');
    const operation = swaggerSpec.paths['/api/trains'].get;

    expect(operation.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'page', in: 'query' }),
      expect.objectContaining({ name: 'limit', in: 'query' }),
      expect.objectContaining({ name: 'search', in: 'query' }),
      expect.objectContaining({ name: 'type', in: 'query' }),
      expect.objectContaining({ name: 'sortBy', in: 'query' }),
      expect.objectContaining({ name: 'sortOrder', in: 'query' })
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
    expect(pageResponse.text).toContain('train-search');
    expect(pageResponse.text).toContain('train-type-filter');
    expect(pageResponse.text).toContain('train-clear-filters');
  });
});
