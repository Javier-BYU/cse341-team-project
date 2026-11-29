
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
 * Retrieves paginated bookings, optionally filtered by passenger email.
 * Results are sorted newest first.
 *
 * @param {Object} options - Pagination and filtering options.
 * @param {number} options.page - Current page (1-based).
 * @param {number} options.limit - Number of bookings per page.
 * @param {string} [options.email] - Optional passenger email filter.
 * @returns {Promise<{bookings: Array, total: number}>}
 */
const getBookings = async ({ page = 1, limit = 10, email } = {}) => {
    const filter = {};

    if (email) {
        const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        filter['passengers.email'] = {
            $regex: `^${escapedEmail}$`,
            $options: 'i'
        };
    }

    const skip = (page - 1) * limit;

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
 *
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
