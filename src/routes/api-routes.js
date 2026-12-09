
import { Router } from 'express';

import {
    getAllTrips,
    getTripById,
    createTrip,
    updateTrip,
    deleteTrip,
    getAvailableTrips
} from '../controllers/trips.js';

import {
    getAllStations,
    getStationById,
    createStation
} from '../controllers/stations.js';

import {
    getSchedulesForTrip,
    getSchedulesForTripAndMonth,
    getAllSchedulesController,
    getScheduleByIdController,
    createSchedule,
    updateScheduleTripController
} from '../controllers/schedules.js';

import {
    getAllBookings,
    createBookingApi,
    getMyBookings,
    getBookingByIdApi,
    updateBookingApi,
    deleteBookingApi
} from '../controllers/bookings.js';

import {
    getAllTicketClasses,
    getTicketClassesForDay
} from '../controllers/ticket-classes.js';

import usersRoutes from './users.js';

import {
    requireApiLogin,
    requireApiRole
} from '../middleware/auth.js';

import {
    getAllUsers,
    updateUser,
    deleteUser
} from '../controllers/users.js';

const router = Router();

router.use('/users', usersRoutes);

/**
 * @swagger
 * /api/users:
 *   get:
 *     tags: [Users]
 *     summary: Get users accessible to the logged-in administrator
 *     security:
 *       - sessionAuth: []
 *     responses:
 *       200:
 *         description: Users retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 users:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/User'
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin access required
 *       500:
 *         description: Failed to fetch users
 */
router.get('/users', requireApiRole('admin'), getAllUsers);

/**
 * @swagger
 * /api/users/{id}:
 *   put:
 *     tags: [Users]
 *     summary: Update a user account
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/User'
 *     responses:
 *       200:
 *         description: User updated successfully
 *       400:
 *         description: Invalid user information
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Access forbidden
 *       404:
 *         description: User not found
 *       500:
 *         description: Failed to update user
 *
 *   delete:
 *     tags: [Users]
 *     summary: Delete a user account
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: User deleted successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin access required
 *       404:
 *         description: User not found
 *       500:
 *         description: Failed to delete user
 */
router.put('/users/:id', requireApiLogin, updateUser);
router.delete('/users/:id', requireApiRole('admin'), deleteUser);

/**
 * @swagger
 * /api/trips:
 *   get:
 *     tags: [Trips]
 *     summary: Get a paginated list of scenic trips
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 10
 *       - in: query
 *         name: region
 *         schema:
 *           type: string
 *       - in: query
 *         name: season
 *         schema:
 *           type: string
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: A page of trips and pagination metadata
 *       400:
 *         description: Invalid pagination parameters
 *       500:
 *         description: Failed to fetch trips
 *
 *   post:
 *     tags: [Trips]
 *     summary: Add a new scenic train trip
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Trip'
 *     responses:
 *       201:
 *         description: Trip created successfully
 *       400:
 *         description: Invalid trip information
 *       409:
 *         description: Trip already exists
 *       500:
 *         description: Failed to create trip
 */
router.get('/trips', getAllTrips);
router.post('/trips', createTrip);

/**
 * @swagger
 * /api/trips/available:
 *   get:
 *     tags: [Trips]
 *     summary: Get trips available for booking
 *     responses:
 *       200:
 *         description: Available trips
 *       500:
 *         description: Failed to fetch available trips
 */
router.get('/trips/available', getAvailableTrips);

/**
 * @swagger
 * /api/trips/{id}:
 *   get:
 *     tags: [Trips]
 *     summary: Get a scenic trip by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The requested trip
 *       404:
 *         description: Trip not found
 *
 *   put:
 *     tags: [Trips]
 *     summary: Update a scenic trip
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Trip'
 *     responses:
 *       200:
 *         description: Trip updated successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Trip not found
 *
 *   delete:
 *     tags: [Trips]
 *     summary: Delete a scenic trip
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Trip deleted successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Trip not found
 */
router.get('/trips/:id', getTripById);
router.put('/trips/:id', requireApiRole('admin'), updateTrip);
router.delete('/trips/:id', requireApiRole('admin'), deleteTrip);

/**
 * @swagger
 * /api/trips/{tripId}/schedules:
 *   get:
 *     tags: [Schedules]
 *     summary: Get schedules for a trip
 *     parameters:
 *       - in: path
 *         name: tripId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: month
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 12
 *     responses:
 *       200:
 *         description: Matching trip schedules
 *       400:
 *         description: Invalid month
 *       404:
 *         description: No schedules found
 */
router.get('/trips/:tripId/schedules', (req, res) => {
    if (req.query.month !== undefined) {
        return getSchedulesForTripAndMonth(req, res);
    }

    return getSchedulesForTrip(req, res);
});

/**
 * @swagger
 * /api/schedules:
 *   get:
 *     tags: [Schedules]
 *     summary: Get all existing schedules
 *     responses:
 *       200:
 *         description: A list of schedules
 *
 *   post:
 *     tags: [Schedules]
 *     summary: Create a train schedule
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Schedule'
 *     responses:
 *       201:
 *         description: Schedule created successfully
 *       400:
 *         description: Invalid schedule information
 *       404:
 *         description: Trip not found
 */
router.get('/schedules', getAllSchedulesController);
router.post('/schedules', createSchedule);

/**
 * @swagger
 * /api/schedules/{id}:
 *   get:
 *     tags: [Schedules]
 *     summary: Get a schedule by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Numeric ID of the schedule.
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Schedule retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 schedule:
 *                   $ref: '#/components/schemas/Schedule'
 *       404:
 *         description: Schedule not found
 *       500:
 *         description: Failed to fetch schedule
 *
 *   put:
 *     tags: [Schedules]
 *     summary: Update the trip assigned to a schedule
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tripId]
 *             properties:
 *               tripId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Schedule updated successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin access required
 *       404:
 *         description: Schedule or trip not found
 */
router.get('/schedules/:id', getScheduleByIdController);

router.put(
    '/schedules/:id',
    requireApiRole('admin'),
    updateScheduleTripController
);

/**
 * @swagger
 * /api/bookings:
 *   get:
 *     tags: [Bookings]
 *     summary: Get paginated bookings
 *     description: Admins see all bookings; regular users see bookings containing their passenger email. Optional filters are applied before pagination.
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Page number to retrieve.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of bookings per page. The dashboard uses 10.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 10
 *           example: 10
 *       - in: query
 *         name: ticketClass
 *         required: false
 *         description: Filter bookings by ticket class.
 *         schema:
 *           type: string
 *         example: First Class
 *       - in: query
 *         name: startDate
 *         required: false
 *         description: Include bookings created on or after this date.
 *         schema:
 *           type: string
 *           format: date
 *         example: '2026-11-01'
 *       - in: query
 *         name: endDate
 *         required: false
 *         description: Include bookings created on or before this date, including the entire day.
 *         schema:
 *           type: string
 *           format: date
 *         example: '2026-11-30'
 *     responses:
 *       200:
 *         description: Paginated and filtered bookings retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 bookings:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Booking'
 *                 total:
 *                   type: integer
 *                   example: 25
 *                 page:
 *                   type: integer
 *                   example: 1
 *                 limit:
 *                   type: integer
 *                   example: 10
 *                 totalPages:
 *                   type: integer
 *                   example: 3
 *                 canManageBookings:
 *                   type: boolean
 *                   example: true
 *       400:
 *         description: Invalid pagination parameters, ticket class, date format, calendar date, or date range.
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Access forbidden.
 *       500:
 *         description: Failed to fetch bookings.
 *
 *   post:
 *     tags: [Bookings]
 *     summary: Create a new booking
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateBooking'
 *     responses:
 *       201:
 *         description: Booking created successfully
 *       400:
 *         description: Invalid booking information
 *       404:
 *         description: Schedule or trip not found
 *       409:
 *         description: Schedule unavailable
 *       500:
 *         description: Failed to create booking
 */
router.get('/bookings', requireApiLogin, getAllBookings);
router.post('/bookings', createBookingApi);

/**
 * @swagger
 * /api/bookings/{id}:
 *   get:
 *     tags: [Bookings]
 *     summary: Get one booking by ID
 *     description: Administrators can retrieve any booking. Standard users can retrieve only bookings where their email address appears in the passenger list.
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: TEST-BOOKING-001
 *     responses:
 *       200:
 *         description: Booking retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: The user is not a passenger on this booking
 *       404:
 *         description: Booking not found
 *       500:
 *         description: Failed to fetch booking
 *
 *   put:
 *     tags: [Bookings]
 *     summary: Update an existing booking
 *     description: Administrators can update any booking. Standard users can update a booking only when their email address is included in its existing passenger list.
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: JR7PBQ4UDX
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             properties:
 *               scheduleId:
 *                 type: integer
 *                 example: 101
 *               tripId:
 *                 type: string
 *                 example: alpine-panorama
 *               ticketClass:
 *                 type: string
 *                 example: First Class
 *               selectedDay:
 *                 type: string
 *                 example: '2026-12-21'
 *               passengers:
 *                 type: array
 *                 items:
 *                   $ref: '#/components/schemas/Passenger'
 *     responses:
 *       200:
 *         description: Booking updated successfully
 *       400:
 *         description: Invalid booking information
 *       401:
 *         description: Authentication required
 *       403:
 *         description: The user is not a passenger on this booking
 *       404:
 *         description: Booking, schedule, or trip not found
 *       500:
 *         description: Failed to update booking
 *
 *   delete:
 *     tags: [Bookings]
 *     summary: Delete a booking
 *     description: Administrators can delete any booking. Standard users can delete a booking only when their email address is included in its existing passenger list.
 *     security:
 *       - sessionAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Booking deleted successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: The user is not a passenger on this booking
 *       404:
 *         description: Booking not found
 *       500:
 *         description: Failed to delete booking
 */
router.put('/bookings/:id', requireApiLogin, updateBookingApi);
router.delete('/bookings/:id', requireApiLogin, deleteBookingApi);

/**
 * @swagger
 * /api/bookings/mine:
 *   get:
 *     tags: [Bookings]
 *     summary: Get the signed-in user's bookings
 *     security:
 *       - sessionAuth: []
 *     responses:
 *       200:
 *         description: The user's bookings
 *       401:
 *         description: Authentication required
 *       500:
 *         description: Failed to fetch user bookings
 */
router.get('/bookings/mine', requireApiLogin, getMyBookings);

// Gets one booking after checking the signed-in user's access.
// This route is placed after /bookings/mine to avoid matching "mine" as an ID.
router.get(
    '/bookings/:id',
    requireApiLogin,
    getBookingByIdApi
);

/**
 * @swagger
 * /api/ticket-classes:
 *   get:
 *     tags: [Ticket Classes]
 *     summary: Get all ticket classes
 *     responses:
 *       200:
 *         description: A list of ticket classes
 */
router.get('/ticket-classes', getAllTicketClasses);

/**
 * @swagger
 * /api/ticket-classes/{day}:
 *   get:
 *     tags: [Ticket Classes]
 *     summary: Get ticket classes for a weekday
 *     parameters:
 *       - in: path
 *         name: day
 *         required: true
 *         schema:
 *           type: string
 *           enum: [monday, tuesday, wednesday, thursday, friday, saturday, sunday]
 *     responses:
 *       200:
 *         description: Available ticket classes
 *       400:
 *         description: Invalid weekday
 */
router.get('/ticket-classes/:day', getTicketClassesForDay);

/**
 * @swagger
 * /api/stations:
 *   get:
 *     tags: [Stations]
 *     summary: Get all stations
 *     responses:
 *       200:
 *         description: A list of stations
 *
 *   post:
 *     tags: [Stations]
 *     summary: Create a new railway station
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - id
 *               - name
 *               - prefecture
 *               - region
 *               - facilities
 *               - description
 *             properties:
 *               id:
 *                 type: string
 *                 example: ST001
 *               name:
 *                 type: string
 *                 example: Tokyo Station
 *               prefecture:
 *                 type: string
 *                 example: Tokyo
 *               region:
 *                 type: string
 *                 example: Kanto
 *               facilities:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example:
 *                   - Restrooms
 *                   - Ticket Office
 *                   - Restaurants
 *               description:
 *                 type: string
 *                 example: A major railway station in Tokyo.
 *     responses:
 *       201:
 *         description: Station created successfully
 *       400:
 *         description: Invalid station information
 *       409:
 *         description: Station ID already exists
 *       500:
 *         description: Failed to create station
 */
router.get('/stations', getAllStations);
router.post('/stations', createStation);

/**
 * @swagger
 * /api/stations/{id}:
 *   get:
 *     tags: [Stations]
 *     summary: Get a station by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The requested station
 *       404:
 *         description: Station not found
 */
router.get('/stations/:id', getStationById);

export default router;
