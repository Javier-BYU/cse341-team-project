
import {
    getAllTicketClasses,
    getTicketClassesForDay
} from '../models/ticket-classes.js';

import { getScheduleById } from '../models/schedules.js';
import { getTripById } from '../models/trips.js';

import {
    createBooking,
    getBookings,
    getBookingsByPassengerEmail as findBookingsByPassengerEmail,
    getBookingById,
    updateBooking,
    deleteBooking
} from '../models/bookings.js';

import { generateBookingReference } from '../includes/helpers.js';

const validWeekdays = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday'
];

const BOOKINGS_PER_PAGE = 10;

// Normalizes weekday names before comparing them.
const normalizeDay = (day) => (
    typeof day === 'string' ? day.trim().toLowerCase() : ''
);

// Returns the valid operating weekdays for a schedule.
const getAvailableDays = (schedule) => {
    if (!Array.isArray(schedule?.daysOfWeek)) {
        return [];
    }

    return validWeekdays.filter((day) =>
        schedule.daysOfWeek.some(
            (availableDay) => normalizeDay(availableDay) === day
        )
    );
};

// Checks whether a schedule is enabled and has operating weekdays.
const isScheduleActive = (schedule) => Boolean(
    schedule &&
    schedule.status === true &&
    getAvailableDays(schedule).length > 0 &&
    Array.isArray(schedule.months) &&
    schedule.months.length > 0
);

// Formats a local date as YYYY-MM-DD.
const formatLocalDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

// Validates a YYYY-MM-DD date without accepting invalid calendar dates.
const parseTravelDate = (dateString) => {
    if (
        typeof dateString !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ) {
        return null;
    }

    const [year, month, day] = dateString.split('-').map(Number);

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() + 1 !== month ||
        date.getUTCDate() !== day
    ) {
        return null;
    }

    return date;
};

// Returns the weekday for an actual travel date.
const getWeekdayFromDate = (dateString) => {
    const date = parseTravelDate(dateString);

    if (!date) {
        return '';
    }

    return validWeekdays[
        (date.getUTCDay() + 6) % 7
    ];
};

// Generates future operating dates for the next 12 months.
const getAvailableTravelDates = (schedule) => {
    const availableDays = getAvailableDays(schedule);

    if (
        !availableDays.length ||
        !Array.isArray(schedule?.months)
    ) {
        return [];
    }

    const today = new Date();

    const currentDate = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
    );

    const todayString = formatLocalDate(currentDate);

    const endDate = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth() + 12,
        currentDate.getDate()
    );

    const availableDates = [];

    while (currentDate <= endDate) {
        const dateString = formatLocalDate(currentDate);
        const weekday = getWeekdayFromDate(dateString);
        const month = currentDate.getMonth() + 1;

        if (
            dateString >= todayString &&
            availableDays.includes(weekday) &&
            schedule.months.includes(month)
        ) {
            const label = currentDate.toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric'
            });

            availableDates.push({
                date: dateString,
                weekday,
                label
            });
        }

        currentDate.setDate(currentDate.getDate() + 1);
    }

    return availableDates;
};

// Checks whether an actual future date belongs to the schedule.
const isScheduleDayAvailable = (schedule, selectedDate) => {
    const date = parseTravelDate(selectedDate);

    if (!date) {
        return false;
    }

    const todayString = formatLocalDate(new Date());

    if (selectedDate < todayString) {
        return false;
    }

    const weekday = getWeekdayFromDate(selectedDate);
    const month = date.getUTCMonth() + 1;

    return (
        getAvailableDays(schedule).includes(weekday) &&
        Array.isArray(schedule.months) &&
        schedule.months.includes(month)
    );
};

// Validates and prepares passenger information.
const validatePassengers = (passengers) => {
    if (
        !Array.isArray(passengers) ||
        passengers.length < 1 ||
        passengers.length > 8
    ) {
        return null;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    const validatedPassengers = passengers.map((passenger) => {
        if (!passenger || typeof passenger !== 'object') {
            return null;
        }

        const firstName = typeof passenger.firstName === 'string'
            ? passenger.firstName.trim()
            : '';

        const lastName = typeof passenger.lastName === 'string'
            ? passenger.lastName.trim()
            : '';

        const email = typeof passenger.email === 'string'
            ? passenger.email.trim().toLowerCase()
            : '';

        const phone = typeof passenger.phone === 'string'
            ? passenger.phone.trim()
            : '';

        if (
            !firstName ||
            !lastName ||
            !emailPattern.test(email) ||
            !phone
        ) {
            return null;
        }

        return {
            firstName,
            lastName,
            email,
            phone
        };
    });

    if (validatedPassengers.some((passenger) => passenger === null)) {
        return null;
    }

    return validatedPassengers;
};

// Checks ticket-class availability for the weekday of a travel date.
const validateTicketClassAvailability = async (
    selectedDate,
    ticketClass
) => {
    const weekday = getWeekdayFromDate(selectedDate);

    if (!weekday) {
        return {
            error: 'Please select a valid travel date.'
        };
    }

    if (typeof ticketClass !== 'string' || !ticketClass.trim()) {
        return {
            error: 'Please select a valid ticket class.'
        };
    }

    const normalizedTicketClass = ticketClass.trim().toLowerCase();

    const availableTicketClasses = await getTicketClassesForDay(
        weekday
    );

    const matchingTicketClass = availableTicketClasses.find(
        (availableClass) => (
            normalizeDay(availableClass.class) === normalizedTicketClass
        )
    );

    if (!matchingTicketClass) {
        return {
            error: 'The selected ticket class is unavailable on that day. Please choose another option.'
        };
    }

    return {
        selectedDay: selectedDate,
        ticketClass: matchingTicketClass.class
    };
};

// Calculates ticket prices and prepares available ticket options.
const buildTicketOptions = (ticketClasses, trip) => (
    ticketClasses.map((ticketClass) => ({
        class: ticketClass.class,
        name: ticketClass.name,
        price: trip.distance * ticketClass.pricePerKm,
        amenities: ticketClass.amenities,
        description: ticketClass.description
    }))
);

// Displays the booking form for a selected train schedule.
const bookingPage = async (req, res, next) => {
    try {
        const { scheduleId } = req.params;

        const schedule = await getScheduleById(scheduleId);

        if (!schedule) {
            const error = new Error('Schedule not found');
            error.status = 404;
            return next(error);
        }

        if (!isScheduleActive(schedule)) {
            const error = new Error(
                'This schedule is currently unavailable for booking.'
            );
            error.status = 409;
            return next(error);
        }

        const trip = await getTripById(schedule.tripId);

        if (!trip) {
            const error = new Error('Trip not found');
            error.status = 404;
            return next(error);
        }

        const ticketClasses = await getAllTicketClasses();
        const ticketOptions = buildTicketOptions(ticketClasses, trip);

        return res.render('trips/book', {
            title: 'Book Trip',
            schedule,
            ticketOptions,
            availableDays: getAvailableDays(schedule),
            availableTravelDates: getAvailableTravelDates(schedule)
        });
    } catch (error) {
        return next(error);
    }
};

// Processes the submitted booking form and saves the booking.
const processBookingRequest = async (req, res, next) => {
    try {
        const parsedScheduleId = Number(req.body.scheduleId);

        if (
            !Number.isInteger(parsedScheduleId) ||
            parsedScheduleId <= 0
        ) {
            const error = new Error('Invalid schedule ID');
            error.status = 400;
            return next(error);
        }

        const schedule = await getScheduleById(parsedScheduleId);

        if (!schedule) {
            const error = new Error('Schedule not found');
            error.status = 404;
            return next(error);
        }

        if (!isScheduleActive(schedule)) {
            const error = new Error(
                'This schedule is no longer available for booking.'
            );
            error.status = 409;
            return next(error);
        }

        if (
            req.body.tripId &&
            String(req.body.tripId) !== String(schedule.tripId)
        ) {
            const error = new Error(
                'The selected schedule does not belong to this trip.'
            );
            error.status = 400;
            return next(error);
        }

        const trip = await getTripById(schedule.tripId);

        if (!trip) {
            const error = new Error('Trip not found');
            error.status = 404;
            return next(error);
        }

        const selectedDate = typeof req.body.selectedDay === 'string'
            ? req.body.selectedDay.trim()
            : '';

        let validationMessage = '';

        if (!isScheduleDayAvailable(schedule, selectedDate)) {
            validationMessage =
                'Please select a valid future travel date for this schedule.';
        }

        let validation = {};

        if (!validationMessage) {
            validation = await validateTicketClassAvailability(
                selectedDate,
                req.body.ticketClass
            );

            validationMessage = validation.error || '';
        }

        const passengers = validatePassengers(req.body.passengers);

        if (!passengers && !validationMessage) {
            validationMessage =
                'Please provide between 1 and 8 passengers with valid names, email addresses, and phone numbers.';
        }

        if (validationMessage) {
            const ticketClasses = await getAllTicketClasses();
            const ticketOptions = buildTicketOptions(ticketClasses, trip);

            return res.status(400).render('trips/book', {
                title: 'Book Trip',
                schedule,
                ticketOptions,
                availableDays: getAvailableDays(schedule),
                availableTravelDates: getAvailableTravelDates(schedule),
                validationMessage,
                submittedDay: selectedDate,
                submittedTicketClass: typeof req.body.ticketClass === 'string'
                    ? req.body.ticketClass.trim().toLowerCase()
                    : ''
            });
        }

        const booking = {
            id: generateBookingReference(),
            scheduleId: parsedScheduleId,
            tripId: schedule.tripId,
            ticketClass: validation.ticketClass,
            selectedDay: validation.selectedDay,
            passengers
        };

        await createBooking(booking);

        return res.redirect(`/trips/confirmation/${booking.id}`);
    } catch (error) {
        return next(error);
    }
};

// Creates a booking through the API.
const createBookingApi = async (req, res) => {
    try {
        const {
            scheduleId,
            tripId,
            ticketClass,
            selectedDay,
            passengers
        } = req.body;

        if (
            scheduleId === undefined ||
            !tripId ||
            !ticketClass ||
            !selectedDay
        ) {
            return res.status(400).json({
                error: 'Missing required booking information.'
            });
        }

        const parsedScheduleId = Number(scheduleId);

        if (
            !Number.isInteger(parsedScheduleId) ||
            parsedScheduleId <= 0
        ) {
            return res.status(400).json({
                error: 'Invalid schedule ID.'
            });
        }

        const validatedPassengers = validatePassengers(passengers);

        if (!validatedPassengers) {
            return res.status(400).json({
                error: 'A booking must contain between 1 and 8 passengers with valid names, email addresses, and phone numbers.'
            });
        }

        const schedule = await getScheduleById(parsedScheduleId);

        if (!schedule) {
            return res.status(404).json({
                error: 'Schedule not found.'
            });
        }

        if (!isScheduleActive(schedule)) {
            return res.status(409).json({
                error: 'This schedule is no longer available for booking.'
            });
        }

        if (String(schedule.tripId) !== String(tripId)) {
            return res.status(400).json({
                error: 'The selected schedule does not belong to this trip.'
            });
        }

        const normalizedSelectedDate = typeof selectedDay === 'string'
            ? selectedDay.trim()
            : '';

        if (!isScheduleDayAvailable(schedule, normalizedSelectedDate)) {
            return res.status(400).json({
                error: 'The selected travel date is not available for this schedule.'
            });
        }

        const validation = await validateTicketClassAvailability(
            normalizedSelectedDate,
            ticketClass
        );

        if (validation.error) {
            return res.status(400).json({
                error: validation.error
            });
        }

        const trip = await getTripById(schedule.tripId);

        if (!trip) {
            return res.status(404).json({
                error: 'Trip not found.'
            });
        }

        const booking = {
            id: generateBookingReference(),
            scheduleId: parsedScheduleId,
            tripId: schedule.tripId,
            ticketClass: validation.ticketClass,
            selectedDay: validation.selectedDay,
            passengers: validatedPassengers
        };

        await createBooking(booking);

        return res.status(201).json({
            message: 'Booking created successfully',
            booking
        });
    } catch (error) {
        console.error('Error creating booking:', error);

        if (error.name === 'ValidationError') {
            return res.status(400).json({
                error: 'Invalid booking information',
                details: error.message
            });
        }

        return res.status(500).json({
            error: 'Failed to create booking'
        });
    }
};

// Displays the saved booking details.
const confirmationPage = async (req, res, next) => {
    try {
        const { bookingId } = req.params;

        const booking = await getBookingById(bookingId);

        if (!booking) {
            const error = new Error('Booking not found');
            error.status = 404;
            return next(error);
        }

        return res.render('trips/confirm', {
            title: 'Trip Confirmation',
            booking
        });
    } catch (error) {
        return next(error);
    }
};

// Returns paginated bookings through the API.
const getAllBookings = async (req, res) => {
    try {
        const user = req.session?.user;

        if (!user) {
            return res.status(401).json({
                error: 'Unauthorized. Please sign in.'
            });
        }

        const page = req.query.page === undefined
            ? 1
            : Number(req.query.page);

        const limit = req.query.limit === undefined
            ? BOOKINGS_PER_PAGE
            : Number(req.query.limit);

        // The dashboard uses a fixed page size of 10 bookings.
        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit !== BOOKINGS_PER_PAGE
        ) {
            return res.status(400).json({
                error: 'Invalid pagination parameters. Page must be a positive integer and limit must be 10.'
            });
        }

        // Validate the optional ticket-class filter.
        let ticketClass;

        if (req.query.ticketClass !== undefined) {
            if (
                typeof req.query.ticketClass !== 'string' ||
                !req.query.ticketClass.trim()
            ) {
                return res.status(400).json({
                    error: 'Invalid ticket class filter.'
                });
            }

            ticketClass = req.query.ticketClass.trim();
        }

        // Validate the optional booking start date.
        let startDate;

        if (req.query.startDate !== undefined) {
            startDate = parseTravelDate(req.query.startDate);

            if (!startDate) {
                return res.status(400).json({
                    error: 'Invalid start date. Use YYYY-MM-DD and provide a valid calendar date.'
                });
            }
        }

        // Validate the optional booking end date.
        let endDate;

        if (req.query.endDate !== undefined) {
            endDate = parseTravelDate(req.query.endDate);

            if (!endDate) {
                return res.status(400).json({
                    error: 'Invalid end date. Use YYYY-MM-DD and provide a valid calendar date.'
                });
            }

            // Include bookings created at any time on the end date.
            endDate.setUTCHours(23, 59, 59, 999);
        }

        // Prevent an invalid date range.
        if (startDate && endDate && startDate > endDate) {
            return res.status(400).json({
                error: 'The start date cannot be later than the end date.'
            });
        }

        const isAdmin = user.role === 'admin';

        if (!isAdmin && !user.email) {
            return res.status(403).json({
                error: 'Forbidden. Your account cannot access bookings.'
            });
        }

        // Apply filters before pagination and total calculation.
        const { bookings, total } = await getBookings({
            page,
            limit,
            ticketClass,
            startDate,
            endDate,
            ...(isAdmin ? {} : { email: user.email })
        });

        const totalPages = Math.max(1, Math.ceil(total / limit));

        return res.status(200).json({
            bookings,
            total,
            page,
            limit,
            totalPages,
            canManageBookings: isAdmin
        });
    } catch (error) {
        console.error('Error fetching bookings:', error);

        return res.status(500).json({
            error: 'Failed to fetch bookings'
        });
    }
};

// Updates an existing booking through the API.
// This handler is intended for administrator-only routes.
const updateBookingApi = async (req, res) => {
    try {
        const { id } = req.params;

        // Reject missing, non-object, or array request bodies.
        const requestBody = (
            req.body &&
            typeof req.body === 'object' &&
            !Array.isArray(req.body)
        )
            ? req.body
            : {};

        const existingBooking = await getBookingById(id);

        if (!existingBooking) {
            return res.status(404).json({
                error: 'Booking not found.'
            });
        }

        const allowedFields = [
            'scheduleId',
            'tripId',
            'ticketClass',
            'selectedDay',
            'passengers'
        ];

        const submittedFields = Object.keys(requestBody);

        if (
            submittedFields.length === 0 ||
            submittedFields.some(
                (field) => !allowedFields.includes(field)
            )
        ) {
            return res.status(400).json({
                error: 'Provide at least one valid booking field to update. The booking reference cannot be changed.'
            });
        }

        const updatedData = {
            scheduleId: requestBody.scheduleId ?? existingBooking.scheduleId,
            tripId: requestBody.tripId ?? existingBooking.tripId,
            ticketClass: requestBody.ticketClass ?? existingBooking.ticketClass,
            selectedDay: requestBody.selectedDay ?? existingBooking.selectedDay,
            passengers: requestBody.passengers ?? existingBooking.passengers
        };

        const parsedScheduleId = Number(updatedData.scheduleId);

        if (
            !Number.isSafeInteger(parsedScheduleId) ||
            parsedScheduleId <= 0
        ) {
            return res.status(400).json({
                error: 'Invalid schedule ID.'
            });
        }

        if (
            typeof updatedData.tripId !== 'string' ||
            !updatedData.tripId.trim()
        ) {
            return res.status(400).json({
                error: 'A valid trip ID is required.'
            });
        }

        const schedule = await getScheduleById(parsedScheduleId);

        if (!schedule) {
            return res.status(404).json({
                error: 'Schedule not found.'
            });
        }

        if (
            String(schedule.tripId) !== updatedData.tripId.trim()
        ) {
            return res.status(400).json({
                error: 'The selected schedule does not belong to this trip.'
            });
        }

        const trip = await getTripById(schedule.tripId);

        if (!trip) {
            return res.status(404).json({
                error: 'Trip not found.'
            });
        }

        const normalizedDate = typeof updatedData.selectedDay === 'string'
            ? updatedData.selectedDay.trim()
            : '';

        if (!isScheduleDayAvailable(schedule, normalizedDate)) {
            return res.status(400).json({
                error: 'The selected travel date is not available for this schedule.'
            });
        }

        const ticketValidation = await validateTicketClassAvailability(
            normalizedDate,
            updatedData.ticketClass
        );

        if (ticketValidation.error) {
            return res.status(400).json({
                error: ticketValidation.error
            });
        }

        const passengers = validatePassengers(updatedData.passengers);

        if (!passengers) {
            return res.status(400).json({
                error: 'A booking must contain between 1 and 8 passengers with valid names, email addresses, and phone numbers.'
            });
        }

        const updates = {
            scheduleId: parsedScheduleId,
            tripId: schedule.tripId,
            ticketClass: ticketValidation.ticketClass,
            selectedDay: ticketValidation.selectedDay,
            passengers
        };

        const booking = await updateBooking(id, updates);

        if (!booking) {
            return res.status(404).json({
                error: 'Booking not found.'
            });
        }

        return res.status(200).json({
            message: 'Booking updated successfully.',
            booking
        });
    } catch (error) {
        console.error('Error updating booking:', error);

        if (
            error.name === 'ValidationError' ||
            error.name === 'CastError'
        ) {
            return res.status(400).json({
                error: 'Invalid booking information.',
                details: error.message
            });
        }

        return res.status(500).json({
            error: 'Failed to update booking.'
        });
    }
};

// Deletes an existing booking through the API.
// This handler is intended for administrator-only routes.
const deleteBookingApi = async (req, res) => {
    try {
        const { id } = req.params;

        const booking = await deleteBooking(id);

        if (!booking) {
            return res.status(404).json({
                error: 'Booking not found.'
            });
        }

        return res.status(200).json({
            message: 'Booking deleted successfully.',
            booking
        });
    } catch (error) {
        console.error('Error deleting booking:', error);

        return res.status(500).json({
            error: 'Failed to delete booking.'
        });
    }
};

// Returns bookings that include the signed-in user as a passenger.
const getMyBookings = async (req, res) => {
    try {
        const email = req.session?.user?.email;

        if (!email) {
            return res.status(401).json({
                error: 'Unauthorized. Please sign in.'
            });
        }

        const bookings = await findBookingsByPassengerEmail(email);

        const userBookings = bookings.map((booking) => ({
            id: booking.id,
            tripId: booking.tripId,
            ticketClass: booking.ticketClass,
            selectedDay: booking.selectedDay,
            createdAt: booking.createdAt,
            passengerCount: booking.passengers.length
        }));

        return res.status(200).json({
            bookings: userBookings
        });
    } catch (error) {
        console.error('Error fetching user bookings:', error);

        return res.status(500).json({
            error: 'Failed to fetch user bookings'
        });
    }
};

// Displays the bookings dashboard for administrators and regular users.
const bookingsAdminPage = (req, res) => {
    const sessionUser = req.session?.user;

    return res.render('bookings', {
        title: sessionUser?.role === 'admin'
            ? 'Bookings Administration'
            : 'My Bookings',
        sessionUser
    });
};

export {
    bookingPage,
    processBookingRequest,
    createBookingApi,
    confirmationPage,
    getAllBookings,
    getMyBookings,
    bookingsAdminPage,
    updateBookingApi,
    deleteBookingApi
};
