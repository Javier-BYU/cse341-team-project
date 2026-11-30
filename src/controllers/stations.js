
import {
    getAllStations as findAllStations,
    getStationById as findStationById,
    createStation as saveStation
} from '../models/stations.js';

/**
 * Retrieves all railway stations.
 *
 * @param {Object} req - Express request.
 * @param {Object} res - Express response.
 * @returns {Promise<Object>} JSON response.
 */
const getAllStations = async (req, res) => {
    try {
        const stations = await findAllStations();

        return res.status(200).json({ stations });
    } catch (error) {
        console.error('Error fetching stations:', error);

        return res.status(500).json({
            error: 'Failed to fetch stations'
        });
    }
};

/**
 * Retrieves one railway station by ID.
 *
 * @param {Object} req - Express request.
 * @param {Object} res - Express response.
 * @returns {Promise<Object>} JSON response.
 */
const getStationById = async (req, res) => {
    try {
        const station = await findStationById(req.params.id);

        if (!station) {
            return res.status(404).json({
                error: 'Station not found'
            });
        }

        return res.status(200).json(station);
    } catch (error) {
        console.error('Error fetching station:', error);

        return res.status(500).json({
            error: 'Failed to fetch station'
        });
    }
};

/**
 * Creates a new railway station.
 *
 * @param {Object} req - Express request.
 * @param {Object} res - Express response.
 * @returns {Promise<Object>} JSON response.
 */
const createStation = async (req, res) => {
    try {
        const station = await saveStation(req.body);

        return res.status(201).json({
            message: 'Station created successfully',
            station
        });
    } catch (error) {
        console.error('Error creating station:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                error: 'Station ID already exists'
            });
        }

        if (error.name === 'ValidationError' || error.name === 'CastError') {
            return res.status(400).json({
                error: 'Invalid station information'
            });
        }

        return res.status(500).json({
            error: 'Failed to create station'
        });
    }
};

export {
    getAllStations,
    getStationById,
    createStation
};
