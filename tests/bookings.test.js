
// Supertest sends HTTP requests to the Express application during tests.
import request from 'supertest';

// Vitest provides the test lifecycle, grouping, assertions, and mocking utilities.
import {
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

// Import the real application so these tests exercise its routes and middleware.
import app from '../app.js';

import Booking from '../src/models/schemas/bookings.js';
import Trip from '../src/models/schemas/trips.js';
import Schedule from '../src/models/schemas/schedules.js';
import TicketClass from '../src/models/schemas/ticket-classes.js';

import { createUser } from '../src/models/users.js';
import { ensureStandardRoles } from '../src/models/roles.js';

// Give database setup and password hashing enough time.
vi.setConfig({ testTimeout: 15000 });

// Shared test credentials keep login setup consistent across the test cases.
const TEST_PASSWORD = 'TestPassword123!';

const ADMIN_EMAIL = 'admin@test.com';
const USER_EMAIL = 'user@test.com';
const OTHER_USER_EMAIL = 'other@test.com';

const TRIP_ID = 'booking-test-trip';
const SCHEDULE_ID = 900001;

let adminAgent;
let userAgent;
let otherUserAgent;

let selectedDay;
let selectedWeekday;
let bookingDates;

// Finds a future date and returns its weekday.
// Using a future date helps the booking tests avoid dates that have already passed.
const getFutureBookingDate = () => {
    const date = new Date();

    date.setUTCDate(date.getUTCDate() + 14);
    date.setUTCHours(0, 0, 0, 0);

    const weekdays = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday'
    ];

    return {
        date,
        weekday: weekdays[date.getUTCDay()],
        month: date.getUTCMonth() + 1
    };
};

// Creates a passenger for test bookings.
// An email can be supplied to test booking ownership for different users.
const createPassenger = (email = USER_EMAIL) => ({
    firstName: 'Test',
    lastName: 'Passenger',
    email,
    phone: '+256700000000'
});

// Builds a valid booking request and allows individual fields to be overridden.
// This keeps the booking validation tests short and consistent.
const createBookingData = (overrides = {}) => ({
    scheduleId: SCHEDULE_ID,
    tripId: TRIP_ID,
    ticketClass: 'standard',
    selectedDay,
    passengers: [
        createPassenger('newpassenger@test.com')
    ],
    ...overrides
});

// Logs in through the application's actual login route.
// The agent retains the session cookie for later authenticated requests.
const login = async (agent, identifier) => {
    const response = await agent
        .post('/login')
        .send({
            identifier,
            password: TEST_PASSWORD
        });

    expect(response.status).toBe(302);

    return response;
};

// Creates the test users.
// Separate administrator and regular-user accounts allow permission checks.
const createTestUsers = async () => {
    await ensureStandardRoles();

    await createUser({
        displayName: 'Test Administrator',
        username: 'testadmin',
        email: ADMIN_EMAIL,
        password: TEST_PASSWORD,
        roleName: 'admin'
    });

    await createUser({
        displayName: 'Test User',
        username: 'testuser',
        email: USER_EMAIL,
        password: TEST_PASSWORD,
        roleName: 'user'
    });

    await createUser({
        displayName: 'Other Test User',
        username: 'otheruser',
        email: OTHER_USER_EMAIL,
        password: TEST_PASSWORD,
        roleName: 'user'
    });
};

// Creates the trip, schedule, and ticket classes required for booking.
// These records provide valid dependencies for booking creation and validation.
const createBookingDependencies = async () => {
    // Remove seeded ticket classes so only test-specific classes exist.
    await TicketClass.deleteMany({});

    const futureDate = getFutureBookingDate();

    selectedDay = futureDate.date.toISOString().slice(0, 10);
    selectedWeekday = futureDate.weekday;

    const otherWeekday = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday'
    ][(futureDate.date.getUTCDay() + 1) % 7];

    await Trip.create({
        id: TRIP_ID,
        name: 'Test Scenic Trip',
        description: 'A test trip for booking integration tests.',
        region: 'Central',
        startStation: 'Test Central Station',
        endStation: 'Test Mountain Station',
        duration: '2 hours',
        distance: 100,
        highlights: ['Scenic views', 'Test station'],
        bestSeason: 'All year',
        operatingMonths: [futureDate.month]
    });

    await Schedule.create({
        id: SCHEDULE_ID,
        tripId: TRIP_ID,
        departureTime: '09:00',
        arrivalTime: '11:00',
        daysOfWeek: [selectedWeekday],
        months: [futureDate.month],
        status: true
    });

    // This class is available on the selected booking weekday.
    await TicketClass.create({
        class: 'standard',
        name: 'Standard Class',
        pricePerKm: 1,
        availableDays: [selectedWeekday],
        amenities: ['Standard seating'],
        description: 'Standard test ticket class.'
    });

    // This class is deliberately unavailable on the selected weekday.
    await TicketClass.create({
        class: 'premium',
        name: 'Premium Class',
        pricePerKm: 2,
        availableDays: [otherWeekday],
        amenities: ['Premium seating'],
        description: 'Premium test ticket class.'
    });
};

// Creates existing bookings for pagination and filtering tests.
// Twelve records are inserted so the tests can verify a full first page and a second page.
const createExistingBookings = async () => {
    const today = new Date();
    today.setUTCHours(12, 0, 0, 0);

    const bookings = [];

    bookingDates = [];

    for (let index = 0; index < 12; index += 1) {
        const createdAt = new Date(
            today.getTime() - ((11 - index) * 24 * 60 * 60 * 1000)
        );

        bookingDates.push(createdAt);

        const isFirstUser = index % 2 === 0;

        bookings.push({
            id: `TEST-BOOKING-${String(index + 1).padStart(3, '0')}`,
            scheduleId: SCHEDULE_ID,
            tripId: TRIP_ID,
            ticketClass: isFirstUser ? 'standard' : 'premium',
            selectedDay,
            passengers: [
                createPassenger(
                    isFirstUser ? USER_EMAIL : OTHER_USER_EMAIL
                )
            ],
            createdAt,
            updatedAt: createdAt
        });
    }

    await Booking.insertMany(bookings);
};

// These integration tests exercise the booking routes, database models, and access rules together.
describe('Bookings API integration tests', () => {
    // Prepare fresh test data and authenticated sessions before every test.
    beforeEach(async () => {
        // The shared tests/setup.js already resets and initializes
        // the database before every test.

        await createTestUsers();
        await createBookingDependencies();
        await createExistingBookings();

        // Each agent keeps its own login session cookie.
        adminAgent = request.agent(app);
        userAgent = request.agent(app);
        otherUserAgent = request.agent(app);

        await login(adminAgent, ADMIN_EMAIL);
        await login(userAgent, USER_EMAIL);
        await login(otherUserAgent, OTHER_USER_EMAIL);
    }, 30000);

    // Read tests cover authentication, ownership, pagination, sorting, and filtering.
    describe('GET /api/bookings', () => {
        it('returns 401 when the user is not logged in', async () => {
            const response = await request(app)
                .get('/api/bookings');

            expect(response.status).toBe(401);
            expect(response.body.error).toBe(
                'Authentication required.'
            );
        });

        it('allows an administrator to retrieve all bookings', async () => {
            const response = await adminAgent
                .get('/api/bookings');

            expect(response.status).toBe(200);

            // The API returns ten records per page, while total reports all matching records.
            expect(response.body.bookings).toHaveLength(10);
            expect(response.body.total).toBe(12);
            expect(response.body.page).toBe(1);
            expect(response.body.limit).toBe(10);
            expect(response.body.totalPages).toBe(2);
            expect(response.body.canManageBookings).toBe(true);
        });

        it('restricts a regular user to bookings containing their email', async () => {
            const response = await userAgent
                .get('/api/bookings');

            expect(response.status).toBe(200);
            expect(response.body.total).toBe(6);

            // Every returned booking must contain a passenger with this user's email.
            response.body.bookings.forEach((booking) => {
                expect(
                    booking.passengers.some(
                        (passenger) => passenger.email === USER_EMAIL
                    )
                ).toBe(true);
            });

            expect(response.body.canManageBookings).toBe(false);
        });

        it('does not expose another regular user bookings', async () => {
            const response = await otherUserAgent
                .get('/api/bookings');

            expect(response.status).toBe(200);
            expect(response.body.total).toBe(6);

            response.body.bookings.forEach((booking) => {
                expect(
                    booking.passengers.some(
                        (passenger) => passenger.email === OTHER_USER_EMAIL
                    )
                ).toBe(true);
            });
        });

        it('returns the expected bookings on both pages without duplicates', async () => {
            const firstPage = await adminAgent
                .get('/api/bookings?page=1&limit=10');

            const secondPage = await adminAgent
                .get('/api/bookings?page=2&limit=10');

            expect(firstPage.status).toBe(200);
            expect(secondPage.status).toBe(200);

            // The newest ten bookings should appear on page one.
            expect(
                firstPage.body.bookings.map((booking) => booking.id)
            ).toEqual([
                'TEST-BOOKING-012',
                'TEST-BOOKING-011',
                'TEST-BOOKING-010',
                'TEST-BOOKING-009',
                'TEST-BOOKING-008',
                'TEST-BOOKING-007',
                'TEST-BOOKING-006',
                'TEST-BOOKING-005',
                'TEST-BOOKING-004',
                'TEST-BOOKING-003'
            ]);

            // The two oldest bookings should appear on page two.
            expect(
                secondPage.body.bookings.map((booking) => booking.id)
            ).toEqual([
                'TEST-BOOKING-002',
                'TEST-BOOKING-001'
            ]);

            // Verify all pagination metadata on the first page.
            expect(firstPage.body.page).toBe(1);
            expect(firstPage.body.limit).toBe(10);
            expect(firstPage.body.total).toBe(12);
            expect(firstPage.body.totalPages).toBe(2);

            // Verify all pagination metadata on the second page.
            expect(secondPage.body.page).toBe(2);
            expect(secondPage.body.limit).toBe(10);
            expect(secondPage.body.total).toBe(12);
            expect(secondPage.body.totalPages).toBe(2);

            // Compare booking IDs to ensure the two pages do not repeat records.
            const firstPageIds = firstPage.body.bookings.map(
                (booking) => booking.id
            );

            const secondPageIds = secondPage.body.bookings.map(
                (booking) => booking.id
            );

            expect(
                firstPageIds.some((id) => secondPageIds.includes(id))
            ).toBe(false);
        });

        it('sorts bookings newest first', async () => {
            const response = await adminAgent
                .get('/api/bookings?page=1&limit=10');

            expect(response.status).toBe(200);

            // Convert creation dates to timestamps so they can be compared numerically.
            const dates = response.body.bookings.map(
                (booking) => new Date(booking.createdAt).getTime()
            );

            for (let index = 0; index < dates.length - 1; index += 1) {
                expect(dates[index]).toBeGreaterThanOrEqual(
                    dates[index + 1]
                );
            }
        });

        it('filters bookings by ticket class', async () => {
            const response = await adminAgent
                .get('/api/bookings?ticketClass=standard');

            expect(response.status).toBe(200);
            expect(response.body.total).toBe(6);

            response.body.bookings.forEach((booking) => {
                expect(booking.ticketClass.toLowerCase()).toBe('standard');
            });
        });

        it('filters bookings by an inclusive date range', async () => {
            const startDate = bookingDates[4]
                .toISOString()
                .slice(0, 10);

            const endDate = bookingDates[5]
                .toISOString()
                .slice(0, 10);

            const response = await adminAgent.get(
                `/api/bookings?startDate=${startDate}&endDate=${endDate}`
            );

            expect(response.status).toBe(200);
            expect(response.body.total).toBe(2);
            expect(response.body.bookings).toHaveLength(2);

            // Convert the requested date range into timestamps.
            const startTimestamp = new Date(
                `${startDate}T00:00:00.000Z`
            ).getTime();

            const endTimestamp = new Date(
                `${endDate}T23:59:59.999Z`
            ).getTime();

            // Confirm every returned booking falls inside the requested range.
            response.body.bookings.forEach((booking) => {
                const createdAt = new Date(booking.createdAt).getTime();

                expect(createdAt).toBeGreaterThanOrEqual(startTimestamp);
                expect(createdAt).toBeLessThanOrEqual(endTimestamp);
            });
        });

        it('returns an empty result when no bookings match', async () => {
            const response = await adminAgent
                .get('/api/bookings?ticketClass=unknown');

            expect(response.status).toBe(200);
            expect(response.body.bookings).toHaveLength(0);
            expect(response.body.total).toBe(0);
            expect(response.body.totalPages).toBe(1);
        });

        it('rejects an invalid page number', async () => {
            const response = await adminAgent
                .get('/api/bookings?page=0');

            expect(response.status).toBe(400);
        });

        it('rejects a limit other than ten', async () => {
            const response = await adminAgent
                .get('/api/bookings?limit=5');

            expect(response.status).toBe(400);
        });

        it('rejects a date range where the start date is after the end date', async () => {
            // Use the seeded dates so this test does not depend on the current date.
            const startDate = bookingDates[5]
                .toISOString()
                .slice(0, 10);

            const endDate = bookingDates[4]
                .toISOString()
                .slice(0, 10);

            const response = await adminAgent.get(
                `/api/bookings?startDate=${startDate}&endDate=${endDate}`
            );

            expect(response.status).toBe(400);
        });
    });



    // Individual read tests verify booking ownership and authentication.
    describe('GET /api/bookings/:id', () => {
        it('returns 401 when an unauthenticated user requests a booking', async () => {
            const response = await request(app)
                .get('/api/bookings/TEST-BOOKING-001');

            expect(response.status).toBe(401);
            expect(response.body.error).toBe(
                'Authentication required.'
            );
        });

        it('allows an administrator to retrieve another users booking', async () => {
            const response = await adminAgent
                .get('/api/bookings/TEST-BOOKING-002');

            expect(response.status).toBe(200);
            expect(response.body.booking).toBeDefined();
            expect(response.body.booking.id).toBe(
                'TEST-BOOKING-002'
            );

            expect(response.body.booking.passengers[0].email).toBe(
                OTHER_USER_EMAIL
            );
        });

        it('allows a standard user to retrieve their own booking', async () => {
            const response = await userAgent
                .get('/api/bookings/TEST-BOOKING-001');

            expect(response.status).toBe(200);
            expect(response.body.booking).toBeDefined();
            expect(response.body.booking.id).toBe(
                'TEST-BOOKING-001'
            );

            expect(
                response.body.booking.passengers.some(
                    (passenger) => passenger.email === USER_EMAIL
                )
            ).toBe(true);
        });

        it('returns 403 when a standard user requests another users booking', async () => {
            const response = await userAgent
                .get('/api/bookings/TEST-BOOKING-002');

            expect(response.status).toBe(403);
            expect(response.body.error).toBe(
                'You can only view bookings where you are a passenger.'
            );
        });

        it('returns 404 when the requested booking does not exist', async () => {
            const response = await adminAgent
                .get('/api/bookings/DOES-NOT-EXIST');

            expect(response.status).toBe(404);
            expect(response.body.error).toBe(
                'Booking not found.'
            );
        });
    });


    // Create tests check valid bookings and reject invalid booking information.
    describe('POST /api/bookings', () => {
        it('creates a valid booking and saves it to the database', async () => {
            const bookingData = {
                scheduleId: SCHEDULE_ID,
                tripId: TRIP_ID,
                ticketClass: 'standard',
                selectedDay,
                passengers: [
                    createPassenger('newpassenger@test.com')
                ]
            };

            // The current API route allows public booking creation.
            const response = await request(app)
                .post('/api/bookings')
                .send(bookingData);

            expect(response.status).toBe(201);
            expect(response.body.booking).toBeDefined();

            // Check MongoDB directly to prove the booking was persisted, not just returned.
            const savedBooking = await Booking.findOne({
                id: response.body.booking.id
            }).lean();

            expect(savedBooking).not.toBeNull();
            expect(savedBooking.tripId).toBe(TRIP_ID);
            expect(savedBooking.ticketClass).toBe('standard');
            expect(savedBooking.passengers[0].email).toBe(
                'newpassenger@test.com'
            );
        });

        it('rejects a booking with invalid passenger information', async () => {
            const bookingData = {
                scheduleId: SCHEDULE_ID,
                tripId: TRIP_ID,
                ticketClass: 'standard',
                selectedDay,
                passengers: [
                    {
                        firstName: 'Test',
                        lastName: 'Passenger',
                        email: 'invalid-email',
                        phone: ''
                    }
                ]
            };

            const initialCount = await Booking.countDocuments();

            const response = await request(app)
                .post('/api/bookings')
                .send(bookingData);

            expect(response.status).toBe(400);

            const finalCount = await Booking.countDocuments();

            expect(finalCount).toBe(initialCount);
        });

        it('rejects a booking with missing required data without saving it', async () => {
            const initialCount = await Booking.countDocuments();

            const response = await request(app)
                .post('/api/bookings')
                .send({
                    tripId: TRIP_ID,
                    passengers: [
                        createPassenger('newpassenger@test.com')
                    ]
                });

            expect(response.status).toBe(400);

            const finalCount = await Booking.countDocuments();

            expect(finalCount).toBe(initialCount);
        });

        it('rejects a booking when the trip does not match the schedule', async () => {
            const response = await request(app)
                .post('/api/bookings')
                .send({
                    scheduleId: SCHEDULE_ID,
                    tripId: 'different-trip',
                    ticketClass: 'standard',
                    selectedDay,
                    passengers: [
                        createPassenger('newpassenger@test.com')
                    ]
                });

            expect(response.status).toBe(400);
        });

        it('rejects a ticket class unavailable on the selected weekday', async () => {
            const response = await request(app)
                .post('/api/bookings')
                .send({
                    scheduleId: SCHEDULE_ID,
                    tripId: TRIP_ID,
                    ticketClass: 'premium',
                    selectedDay,
                    passengers: [
                        createPassenger('newpassenger@test.com')
                    ]
                });

            expect(response.status).toBe(400);
        });

        it('rejects a booking with an unavailable schedule', async () => {
            await Schedule.updateOne(
                { id: SCHEDULE_ID },
                { $set: { status: false } }
            );

            const response = await request(app)
                .post('/api/bookings')
                .send({
                    scheduleId: SCHEDULE_ID,
                    tripId: TRIP_ID,
                    ticketClass: 'standard',
                    selectedDay,
                    passengers: [
                        createPassenger('newpassenger@test.com')
                    ]
                });

            expect(response.status).toBe(409);
        });

        it('rejects a booking with a non-numeric schedule ID', async () => {
            const initialCount = await Booking.countDocuments();

            const response = await request(app)
                .post('/api/bookings')
                .send(createBookingData({ scheduleId: 'invalid-id' }));

            expect(response.status).toBe(400);
            expect(await Booking.countDocuments()).toBe(initialCount);
        });

        it('returns 404 when the requested schedule does not exist', async () => {
            const initialCount = await Booking.countDocuments();

            const response = await request(app)
                .post('/api/bookings')
                .send(createBookingData({ scheduleId: 900002 }));

            expect(response.status).toBe(404);
            expect(await Booking.countDocuments()).toBe(initialCount);
        });

        it('rejects a booking for a date in the past', async () => {
            const initialCount = await Booking.countDocuments();

            const response = await request(app)
                .post('/api/bookings')
                .send(createBookingData({ selectedDay: '2020-01-01' }));

            expect(response.status).toBe(400);
            expect(await Booking.countDocuments()).toBe(initialCount);
        });

        it('rejects an invalid calendar date', async () => {
            const initialCount = await Booking.countDocuments();

            const response = await request(app)
                .post('/api/bookings')
                .send(createBookingData({ selectedDay: '2026-02-30' }));

            expect(response.status).toBe(400);
            expect(await Booking.countDocuments()).toBe(initialCount);
        });

        it('rejects a booking with more than eight passengers', async () => {
            const initialCount = await Booking.countDocuments();

            const passengers = Array.from(
                { length: 9 },
                (_, index) => createPassenger(`passenger${index}@test.com`)
            );

            const response = await request(app)
                .post('/api/bookings')
                .send(createBookingData({ passengers }));

            expect(response.status).toBe(400);
            expect(await Booking.countDocuments()).toBe(initialCount);
        });
    });

    // Update tests check login requirements and booking ownership permissions.
    describe('PUT /api/bookings/:id', () => {
        it('returns 401 when an unauthenticated user updates a booking', async () => {
            const response = await request(app)
                .put('/api/bookings/TEST-BOOKING-001')
                .send({
                    passengers: [createPassenger()]
                });

            expect(response.status).toBe(401);
        });

        it('allows a regular user to update their own booking', async () => {
            const response = await userAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({
                    passengers: [
                        {
                            firstName: 'Updated',
                            lastName: 'Passenger',
                            email: USER_EMAIL,
                            phone: '+256711111111'
                        }
                    ]
                });

            expect(response.status).toBe(200);

            // Read the updated record from MongoDB to verify the change was saved.
            const updatedBooking = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            expect(updatedBooking).not.toBeNull();
            expect(updatedBooking.passengers[0].firstName).toBe('Updated');
            expect(updatedBooking.passengers[0].phone).toBe(
                '+256711111111'
            );
        });

        it('returns 403 when a regular user updates another user booking', async () => {
            // Keep the original record so the test can confirm a forbidden change did not occur.
            const bookingBefore = await Booking.findOne({
                id: 'TEST-BOOKING-002'
            }).lean();

            expect(bookingBefore).not.toBeNull();

            const response = await userAgent
                .put('/api/bookings/TEST-BOOKING-002')
                .send({
                    passengers: [
                        {
                            firstName: 'Unauthorized',
                            lastName: 'Change',
                            email: USER_EMAIL,
                            phone: '+256711111111'
                        }
                    ]
                });

            expect(response.status).toBe(403);

            const bookingAfter = await Booking.findOne({
                id: 'TEST-BOOKING-002'
            }).lean();

            expect(bookingAfter).not.toBeNull();
            expect(bookingAfter.passengers).toEqual(
                bookingBefore.passengers
            );
        });

        it('allows an administrator to update any booking', async () => {
            const response = await adminAgent
                .put('/api/bookings/TEST-BOOKING-002')
                .send({
                    // TEST-BOOKING-002 initially has premium class.
                    // Premium is unavailable on the selected weekday.
                    // Change it to standard so the update passes validation.
                    ticketClass: 'standard',
                    passengers: [
                        {
                            firstName: 'Admin',
                            lastName: 'Updated',
                            email: OTHER_USER_EMAIL,
                            phone: '+256711111111'
                        }
                    ]
                });

            expect(response.status).toBe(200);

            const updatedBooking = await Booking.findOne({
                id: 'TEST-BOOKING-002'
            }).lean();

            expect(updatedBooking).not.toBeNull();
            expect(updatedBooking.ticketClass).toBe('standard');
            expect(updatedBooking.passengers[0].firstName).toBe('Admin');
        });

        it('returns 404 when an administrator updates a missing booking', async () => {
            const response = await adminAgent
                .put('/api/bookings/DOES-NOT-EXIST')
                .send({
                    passengers: [createPassenger()]
                });

            expect(response.status).toBe(404);
        });

        it('rejects an update with an empty request body', async () => {
            const response = await adminAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({});

            expect(response.status).toBe(400);
        });

        it('rejects an update containing an unsupported field', async () => {
            const bookingBefore = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            const response = await adminAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({ id: 'CHANGED-BOOKING-ID' });

            expect(response.status).toBe(400);

            const bookingAfter = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            expect(bookingAfter.id).toBe(bookingBefore.id);
        });

        it('rejects invalid passenger information without changing the booking', async () => {
            const bookingBefore = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            const response = await userAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({
                    passengers: [{
                        firstName: 'Invalid',
                        lastName: 'Passenger',
                        email: 'not-an-email',
                        phone: ''
                    }]
                });

            expect(response.status).toBe(400);

            const bookingAfter = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            expect(bookingAfter.passengers).toEqual(
                bookingBefore.passengers
            );
        });

        it('rejects an update with a travel date in the past', async () => {
            const bookingBefore = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            const response = await userAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({
                    scheduleId: SCHEDULE_ID,
                    tripId: TRIP_ID,
                    ticketClass: 'standard',
                    selectedDay: '2020-01-01'
                });

            expect(response.status).toBe(400);

            const bookingAfter = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            expect(bookingAfter.selectedDay).toBe(bookingBefore.selectedDay);
        });

        it('returns 404 when an update references a missing schedule', async () => {
            const bookingBefore = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            const response = await userAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({
                    scheduleId: 900002,
                    tripId: TRIP_ID,
                    ticketClass: 'standard',
                    selectedDay
                });

            expect(response.status).toBe(404);

            const bookingAfter = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            expect(bookingAfter.scheduleId).toBe(bookingBefore.scheduleId);
        });

        it('returns 409 when the schedule becomes unavailable for a travel update', async () => {
            const bookingBefore = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            await Schedule.updateOne(
                { id: SCHEDULE_ID },
                { $set: { status: false } }
            );

            const response = await userAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({
                    scheduleId: SCHEDULE_ID,
                    tripId: TRIP_ID,
                    ticketClass: 'standard',
                    selectedDay: '2027-01-01'
                });

            expect(response.status).toBe(409);

            const bookingAfter = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            expect(bookingAfter.selectedDay).toBe(bookingBefore.selectedDay);
        });

        it('allows a passenger-only update when the schedule is unavailable', async () => {
            await Schedule.updateOne(
                { id: SCHEDULE_ID },
                { $set: { status: false } }
            );

            const response = await userAgent
                .put('/api/bookings/TEST-BOOKING-001')
                .send({
                    passengers: [{
                        firstName: 'Passenger',
                        lastName: 'Details Updated',
                        email: USER_EMAIL,
                        phone: '+256722222222'
                    }]
                });

            expect(response.status).toBe(200);

            const updatedBooking = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            }).lean();

            expect(updatedBooking.passengers[0].lastName).toBe(
                'Details Updated'
            );
            expect(updatedBooking.passengers[0].phone).toBe(
                '+256722222222'
            );
        });
    });

    // Delete tests verify that users can remove only their own bookings,
    // while administrators can remove any booking.
    describe('DELETE /api/bookings/:id', () => {
        it('returns 401 when an unauthenticated user deletes a booking', async () => {
            const response = await request(app)
                .delete('/api/bookings/TEST-BOOKING-001');

            expect(response.status).toBe(401);
        });

        it('allows a regular user to delete their own booking', async () => {
            const response = await userAgent
                .delete('/api/bookings/TEST-BOOKING-001');

            expect(response.status).toBe(200);

            // A null result confirms that the booking was removed from the database.
            const deletedBooking = await Booking.findOne({
                id: 'TEST-BOOKING-001'
            });

            expect(deletedBooking).toBeNull();
        });

        it('returns 403 when a regular user deletes another user booking', async () => {
            const bookingBefore = await Booking.findOne({
                id: 'TEST-BOOKING-002'
            }).lean();

            expect(bookingBefore).not.toBeNull();

            const response = await userAgent
                .delete('/api/bookings/TEST-BOOKING-002');

            expect(response.status).toBe(403);

            const bookingAfter = await Booking.findOne({
                id: 'TEST-BOOKING-002'
            }).lean();

            expect(bookingAfter).not.toBeNull();
            expect(bookingAfter.id).toBe(bookingBefore.id);
            expect(bookingAfter.passengers).toEqual(
                bookingBefore.passengers
            );
        });

        it('allows an administrator to delete any booking', async () => {
            const response = await adminAgent
                .delete('/api/bookings/TEST-BOOKING-002');

            expect(response.status).toBe(200);

            const deletedBooking = await Booking.findOne({
                id: 'TEST-BOOKING-002'
            });

            expect(deletedBooking).toBeNull();
        });

        it('returns 404 when an administrator deletes a missing booking', async () => {
            const response = await adminAgent
                .delete('/api/bookings/DOES-NOT-EXIST');

            expect(response.status).toBe(404);
        });
    });
});
