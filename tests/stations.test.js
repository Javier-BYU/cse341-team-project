import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import seededStations from '../src/db/seeds/stations.json' with { type: 'json' };

describe('Stations API', () => {
    test('returns all 12 seeded stations with their stable fields', async () => {
        const response = await request(app).get('/api/stations');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body.stations).toBeInstanceOf(Array);
        expect(response.body.stations).toHaveLength(12);
        expect(response.body.stations).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'nagoya',
                    name: 'Nagoya Station',
                    prefecture: 'Aichi',
                    region: 'central',
                    facilities: expect.any(Array),
                    description: expect.any(String)
                }),
                expect.objectContaining({
                    id: 'toyama',
                    name: 'Toyama Station',
                    prefecture: 'Toyama',
                    region: 'central',
                    facilities: expect.any(Array),
                    description: expect.any(String)
                })
            ])
        );

        for (const station of response.body.stations) {
            const seededStation = seededStations.find(({ id }) => id === station.id);

            expect(seededStation).toBeDefined();
            expect(station).toMatchObject({
                id: seededStation.id,
                name: seededStation.name,
                prefecture: seededStation.prefecture,
                region: seededStation.region,
                facilities: seededStation.facilities,
                description: seededStation.description
            });
            expect(station.id).toEqual(expect.any(String));
            expect(station.name).toEqual(expect.any(String));
            expect(station.prefecture).toEqual(expect.any(String));
            expect(station.region).toEqual(expect.any(String));
            expect(station.facilities).toEqual(expect.any(Array));
            expect(station.description).toEqual(expect.any(String));
        }
    });

    test('returns the seeded Nagoya station by ID', async () => {
        const response = await request(app).get('/api/stations/nagoya');
        const seededNagoya = seededStations.find(({ id }) => id === 'nagoya');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toMatchObject({
            id: 'nagoya',
            name: 'Nagoya Station',
            prefecture: 'Aichi',
            region: 'central',
            facilities: seededNagoya.facilities,
            description: seededNagoya.description
        });
    });

    test('returns 404 when the requested station does not exist', async () => {
        const response = await request(app).get('/api/stations/not-a-station');

        expect(response.status).toBe(404);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toEqual({ error: 'Station not found' });
    });
});
