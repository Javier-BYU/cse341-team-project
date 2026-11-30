
import Station from './schemas/stations.js';

/**
 * Retrieves all railway stations.
 *
 * @returns {Promise<Array>} All stations.
 */
const getAllStations = async () => Station.find({}).lean();

/**
 * Retrieves a station using its unique ID.
 *
 * @param {string} id - The station ID.
 * @returns {Promise<Object|null>} The station or null.
 */
const getStationById = async (id) => Station.findOne({ id }).lean();

/**
 * Creates and saves a new railway station.
 *
 * @param {Object} station - The station information.
 * @returns {Promise<Object>} The created station.
 */
const createStation = async (station) => Station.create(station);

export {
    getAllStations,
    getStationById,
    createStation
};
