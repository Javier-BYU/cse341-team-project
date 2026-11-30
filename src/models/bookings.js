
import Booking from './schemas/bookings.js';

/**
 * Creates and saves a new booking.
 * @param {Object} booking - The booking information.
 * @returns {Promise<Object>} The saved booking.
 */
const createBooking = async (booking) => Booking.create(booking);

/**
 * Retrieves all bookings from the database.
 * @returns {Promise<Array>} A list of bookings.
 */
const getAllBookings = async () => Booking.find({}).lean();

/**
 * Retrieves bookings belonging to a passenger email.
 * @param {string} email - The passenger's email address.
 * @returns {Promise<Array>} Matching bookings.
 */
const getBookingsByPassengerEmail = async (email) => {
    const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    return Booking.find({
        'passengers.email': {
            $regex: `^${escapedEmail}$`,
            $options: 'i'
        }
    }).lean();
};

/**
 * Returns the stored ticket-class names matching a selected class.
 * @param {string} ticketClass - The selected ticket class.
 * @returns {string[]} Matching stored ticket-class values.
 */
const getTicketClassValues = (ticketClass) => {
    const normalizedClass = ticketClass.trim().toLowerCase();

    const ticketClassAliases = {
        standard: ['standard', 'Standard Class', 'standard class'],
        premium: ['premium', 'Premium Class', 'premium class'],
        first: ['first', 'First Class', 'first class']
    };

    return ticketClassAliases[normalizedClass]
        || [ticketClass.trim()];
};

/**
 * Retrieves paginated bookings using optional filters.
 * Results are sorted newest first.
 *
 * @param {Object} options - Pagination and filtering options.
 * @param {number} options.page - Current page (1-based).
 * @param {number} options.limit - Number of bookings per page.
 * @param {string} [options.email] - Passenger email restriction.
 * @param {string} [options.ticketClass] - Ticket-class filter.
 * @param {Date} [options.startDate] - Inclusive booking start date.
 * @param {Date} [options.endDate] - Inclusive booking end date.
 * @returns {Promise<{bookings: Array, total: number}>}
 */
const getBookings = async ({
    page = 1,
    limit = 10,
    email,
    ticketClass,
    startDate,
    endDate
} = {}) => {
    const filter = {};

    // Restrict regular users to bookings containing their email.
    if (email) {
        const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        filter['passengers.email'] = {
            $regex: `^${escapedEmail}$`,
            $options: 'i'
        };
    }

    // Match the selected ticket class against stored values.
    if (ticketClass) {
        filter.ticketClass = {
            $in: getTicketClassValues(ticketClass)
        };
    }

    // Filter by booking creation date.
    if (startDate || endDate) {
        filter.createdAt = {};

        if (startDate) {
            const inclusiveStartDate = new Date(startDate);
            inclusiveStartDate.setUTCHours(0, 0, 0, 0);

            filter.createdAt.$gte = inclusiveStartDate;
        }

        if (endDate) {
            const inclusiveEndDate = new Date(endDate);
            inclusiveEndDate.setUTCHours(23, 59, 59, 999);

            filter.createdAt.$lte = inclusiveEndDate;
        }
    }

    const skip = (page - 1) * limit;

    // Apply filters before counting and pagination.
    const [bookings, total] = await Promise.all([
        Booking.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        Booking.countDocuments(filter)
    ]);

    return { bookings, total };
};

/**
 * Retrieves a booking using its unique booking reference.
 * @param {string} id - The booking reference.
 * @returns {Promise<Object|null>} The matching booking or null.
 */
const getBookingById = async (id) => Booking.findOne({ id }).lean();

/**
 * Updates a booking using its unique booking reference.
 * Mongoose runs schema validation before saving the changes.
 *
 * @param {string} id - The booking reference.
 * @param {Object} updates - The permitted booking updates.
 * @returns {Promise<Object|null>} The updated booking or null.
 */
const updateBooking = async (id, updates) => (
    Booking.findOneAndUpdate(
        { id },
        { $set: updates },
        {
            returnDocument: 'after',
            runValidators: true
        }
    ).lean()
);

/**
 * Deletes a booking using its unique booking reference.
 * @param {string} id - The booking reference.
 * @returns {Promise<Object|null>} The deleted booking or null.
 */
const deleteBooking = async (id) => (
    Booking.findOneAndDelete({ id }).lean()
);

export {
    createBooking,
    getAllBookings,
    getBookingsByPassengerEmail,
    getBookings,
    getBookingById,
    updateBooking,
    deleteBooking
};
