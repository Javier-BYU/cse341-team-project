import {
    getPaginatedTrains as findPaginatedTrains,
    getTrainById as findTrainById
} from '../models/trains.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_SKIP = Number.MAX_SAFE_INTEGER;

const parsePositiveInteger = (value, defaultValue) => {
    if (value === undefined) {
        return defaultValue;
    }

    if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) {
        return null;
    }

    const parsedValue = Number(value);

    return Number.isSafeInteger(parsedValue) && parsedValue > 0
        ? parsedValue
        : null;
};

const getTrainById = async (req, res) => {
    try {
        const train = await findTrainById(req.params.id);

        if (!train) {
            return res.status(404).json({ error: 'Train not found' });
        }

        return res.status(200).json(train);
    } catch (error) {
        console.error('Error fetching train:', error);

        return res.status(500).json({ error: 'Failed to fetch train' });
    }
};

const getAllTrains = async (req, res) => {
    const page = parsePositiveInteger(req.query.page, 1);
    const limit = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT);

    if (page === null || limit === null) {
        return res.status(400).json({
            error: 'page and limit must be positive safe integers.'
        });
    }

    const skip = (page - 1) * limit;

    if (limit > MAX_LIMIT || !Number.isSafeInteger(skip) || skip > MAX_SKIP) {
        return res.status(400).json({
            error: `limit must not exceed ${MAX_LIMIT} and page/limit must produce a safe offset.`
        });
    }

    try {
        const { trains, total } = await findPaginatedTrains(page, limit);
        const totalPages = Math.max(1, Math.ceil(total / limit));

        return res.status(200).json({
            trains,
            page,
            limit,
            total,
            totalPages
        });
    } catch (error) {
        console.error('Error fetching trains:', error);

        return res.status(500).json({
            error: 'Failed to fetch trains'
        });
    }
};

export { getAllTrains, getTrainById };
