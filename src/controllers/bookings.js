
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

// Weekday names are used to validate schedule availability.
const validWeekdays = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday'
];

// The API always returns ten bookings per page.
const BOOKINGS_PER_PAGE = 10;

// Normalizes weekday values before comparing them.
const normalizeDay = (day) => (
    typeof day === 'string' ? day.trim().toLowerCase() : ''
);

// Normalizes email addresses for ownership comparisons.
const normalizeEmail = (email) => (
    typeof email === 'string' ? email.trim().toLowerCase() : ''
);

// Administrators can manage all bookings.
// Standard users must appear in the saved passenger list.
const canManageBooking = (user, booking) => {
    if (!user || !booking) {
        return false;
    }

    if (user.role === 'admin') {
        return true;
    }

    const userEmail = normalizeEmail(user.email);

    if (!userEmail || !Array.isArray(booking.passengers)) {
        return false;
    }

    return booking.passengers.some(
        (passenger) => (
            normalizeEmail(passenger?.email) === userEmail
        )
    );
};

// Returns the valid weekdays configured for a schedule.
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

// Determines whether a schedule can currently be booked.
const isScheduleActive = (schedule) => Boolean(
    schedule &&
    schedule.status === true &&
    getAvailableDays(schedule).length > 0 &&
    Array.isArray(schedule.months) &&
    schedule.months.length > 0
);

// Formats a date as YYYY-MM-DD using local date values.
const formatLocalDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

// Validates a date string and returns a UTC date.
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

// Returns the weekday name for a valid travel date.
const getWeekdayFromDate = (dateString) => {
    const date = parseTravelDate(dateString);

    if (!date) {
        return '';
    }

    return validWeekdays[
        (date.getUTCDay() + 6) % 7
    ];
};

// Generates available travel dates for the next twelve months.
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

// Checks whether a selected date is valid for a schedule.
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

// Confirms that a ticket class is available on the selected weekday.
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

// Calculates ticket prices and prepares the ticket options.
const buildTicketOptions = (ticketClasses, trip) => (
    ticketClasses.map((ticketClass) => ({
        class: ticketClass.class,
        name: ticketClass.name,
        price: trip.distance * ticketClass.pricePerKm,
        amenities: ticketClass.amenities,
        description: ticketClass.description
    }))
);

// Displays the booking form for a selected schedule.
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

// Processes the submitted booking form.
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

// Displays saved booking details.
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
// Administrators receive all bookings; standard users receive
// only bookings containing their email address.
const getAllBookings = async (req, res) => {
    try {
        const user = req.session?.user;

        // Require authentication before retrieving bookings.
        if (!user) {
            return res.status(401).json({
                error: 'Authentication required.'
            });
        }

        const page = req.query.page === undefined
            ? 1
            : Number(req.query.page);

        const limit = req.query.limit === undefined
            ? BOOKINGS_PER_PAGE
            : Number(req.query.limit);

        // Validate pagination values before querying the database.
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

        // Validate the optional ticket class filter.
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

        // Validate the optional start date filter.
        let startDate;

        if (req.query.startDate !== undefined) {
            startDate = parseTravelDate(req.query.startDate);

            if (!startDate) {
                return res.status(400).json({
                    error: 'Invalid start date. Use YYYY-MM-DD and provide a valid calendar date.'
                });
            }
        }

        // Validate the optional end date filter.
        let endDate;

        if (req.query.endDate !== undefined) {
            endDate = parseTravelDate(req.query.endDate);

            if (!endDate) {
                return res.status(400).json({
                    error: 'Invalid end date. Use YYYY-MM-DD and provide a valid calendar date.'
                });
            }

            endDate.setUTCHours(23, 59, 59, 999);
        }

        // Prevent a date range where the start is after the end.
        if (startDate && endDate && startDate > endDate) {
            return res.status(400).json({
                error: 'The start date cannot be later than the end date.'
            });
        }

        const isAdmin = user.role === 'admin';

        // A standard user must have an email to identify their bookings.
        if (!isAdmin && !user.email) {
            return res.status(403).json({
                error: 'Forbidden. Your account cannot access bookings.'
            });
        }

        // Apply passenger-email filtering to standard users only.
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

// Returns one booking by its reference ID.
// Administrators can view any booking.
// Standard users can view only bookings where their email
// appears in the saved passenger list.
const getBookingByIdApi = async (req, res) => {
    try {
        const { id } = req.params;
        const user = req.session?.user;

        // Require the user to be signed in.
        if (!user) {
            return res.status(401).json({
                error: 'Authentication required.'
            });
        }

        // Find the requested booking.
        const booking = await getBookingById(id);

        // Return 404 when the booking does not exist.
        if (!booking) {
            return res.status(404).json({
                error: 'Booking not found.'
            });
        }

        // Verify the user's permission to view this booking.
        if (!canManageBooking(user, booking)) {
            return res.status(403).json({
                error: 'You can only view bookings where you are a passenger.'
            });
        }

        return res.status(200).json({
            booking
        });
    } catch (error) {
        console.error('Error fetching booking:', error);

        return res.status(500).json({
            error: 'Failed to fetch booking.'
        });
    }
};

// Updates an existing booking.
// Passenger-only changes do not require an active schedule.
const updateBookingApi = async (req, res) => {
    try {
        const { id } = req.params;
        const user = req.session?.user;

        // Require authentication before updating a booking.
        if (!user) {
            return res.status(401).json({
                error: 'Authentication required.'
            });
        }

        const existingBooking = await getBookingById(id);

        if (!existingBooking) {
            return res.status(404).json({
                error: 'Booking not found.'
            });
        }

        // Check ownership against the original saved passengers.
        if (!canManageBooking(user, existingBooking)) {
            return res.status(403).json({
                error: 'You can only update bookings where you are a passenger.'
            });
        }

        // Accept only a regular object as the request body.
        const requestBody = (
            req.body &&
            typeof req.body === 'object' &&
            !Array.isArray(req.body)
        )
            ? req.body
            : {};

        // These are the only fields users may update.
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

        const updates = {};

        // Validate passenger information when it is supplied.
        if (Object.hasOwn(requestBody, 'passengers')) {
            const passengers = validatePassengers(requestBody.passengers);

            if (!passengers) {
                return res.status(400).json({
                    error: 'A booking must contain between 1 and 8 passengers with valid names, email addresses, and phone numbers.'
                });
            }

            updates.passengers = passengers;
        }

        // Determine the requested travel details.
        const submittedScheduleId = Object.hasOwn(
            requestBody,
            'scheduleId'
        )
            ? String(requestBody.scheduleId)
            : String(existingBooking.scheduleId);

        const submittedTripId = Object.hasOwn(requestBody, 'tripId')
            ? String(requestBody.tripId).trim()
            : String(existingBooking.tripId);

        const submittedTicketClass = Object.hasOwn(
            requestBody,
            'ticketClass'
        )
            ? normalizeDay(requestBody.ticketClass)
            : normalizeDay(existingBooking.ticketClass);

        const submittedSelectedDay = Object.hasOwn(
            requestBody,
            'selectedDay'
        )
            ? String(requestBody.selectedDay).trim()
            : String(existingBooking.selectedDay);

        // Check whether any travel details have changed.
        const travelDetailsChanged = (
            submittedScheduleId !== String(existingBooking.scheduleId) ||
            submittedTripId !== String(existingBooking.tripId) ||
            submittedTicketClass !== normalizeDay(existingBooking.ticketClass) ||
            submittedSelectedDay !== String(existingBooking.selectedDay)
        );

        // Save passenger-only changes without requiring an active schedule.
        if (!travelDetailsChanged) {
            if (!Object.hasOwn(updates, 'passengers')) {
                return res.status(400).json({
                    error: 'No booking changes were provided.'
                });
            }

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
        }

        // Validate the schedule ID before retrieving the schedule.
        const parsedScheduleId = Number(submittedScheduleId);

        if (
            !Number.isSafeInteger(parsedScheduleId) ||
            parsedScheduleId <= 0
        ) {
            return res.status(400).json({
                error: 'Invalid schedule ID.'
            });
        }

        if (!submittedTripId) {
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

        if (!isScheduleActive(schedule)) {
            return res.status(409).json({
                error: 'The selected schedule is no longer available.'
            });
        }

        // Confirm that the selected schedule belongs to the trip.
        if (String(schedule.tripId) !== submittedTripId) {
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

        // Confirm that the new travel date is available.
        if (!isScheduleDayAvailable(schedule, submittedSelectedDay)) {
            return res.status(400).json({
                error: 'The selected travel date is not available for this schedule.'
            });
        }

        // Confirm that the selected ticket class is available.
        const ticketValidation = await validateTicketClassAvailability(
            submittedSelectedDay,
            submittedTicketClass
        );

        if (ticketValidation.error) {
            return res.status(400).json({
                error: ticketValidation.error
            });
        }

        // Store the validated travel details.
        updates.scheduleId = parsedScheduleId;
        updates.tripId = schedule.tripId;
        updates.ticketClass = ticketValidation.ticketClass;
        updates.selectedDay = ticketValidation.selectedDay;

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

// Deletes an existing booking.
// Administrators can delete any booking.
// Standard users can delete bookings where they are saved passengers.
const deleteBookingApi = async (req, res) => {
    try {
        const { id } = req.params;
        const user = req.session?.user;

        // Require authentication before deleting a booking.
        if (!user) {
            return res.status(401).json({
                error: 'Authentication required.'
            });
        }

        const existingBooking = await getBookingById(id);

        if (!existingBooking) {
            return res.status(404).json({
                error: 'Booking not found.'
            });
        }

        // Check whether the user is allowed to delete this booking.
        if (!canManageBooking(user, existingBooking)) {
            return res.status(403).json({
                error: 'You can only delete bookings where you are a passenger.'
            });
        }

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

// Returns the signed-in user's bookings, including passenger details.
const getMyBookings = async (req, res) => {
    try {
        const email = normalizeEmail(req.session?.user?.email);

        if (!email) {
            return res.status(401).json({
                error: 'Unauthorized. Please sign in.'
            });
        }

        const bookings = await findBookingsByPassengerEmail(email);

        // Return a simplified booking object for the passenger dashboard.
        const userBookings = bookings.map((booking) => ({
            id: booking.id,
            scheduleId: booking.scheduleId,
            tripId: booking.tripId,
            ticketClass: booking.ticketClass,
            selectedDay: booking.selectedDay,
            createdAt: booking.createdAt,
            passengers: booking.passengers,
            passengerCount: Array.isArray(booking.passengers)
                ? booking.passengers.length
                : 0,
            canManageBooking: true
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

// Export the controller functions used by the application routes.
export {
    bookingPage,
    processBookingRequest,
    createBookingApi,
    confirmationPage,
    getAllBookings,
    getBookingByIdApi,
    getMyBookings,
    bookingsAdminPage,
    updateBookingApi,
    deleteBookingApi
};
