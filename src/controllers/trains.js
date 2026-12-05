import {
    getPaginatedTrains as findPaginatedTrains,
    getTrainById as findTrainById,
    getTrainTypes as findTrainTypes
} from '../models/trains.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_SKIP = Number.MAX_SAFE_INTEGER;
const ALLOWED_QUERY_PARAMS = new Set(['page', 'limit', 'search', 'type', 'sortBy', 'sortOrder']);
const ALLOWED_SORT_FIELDS = new Set(['name', 'maxSpeedKmh', 'capacity']);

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
    const unsupportedParams = Object.keys(req.query).filter((key) => !ALLOWED_QUERY_PARAMS.has(key));
    const repeatedParams = Object.values(req.query).some(Array.isArray);

    if (unsupportedParams.length || repeatedParams) {
        return res.status(400).json({ error: 'Unsupported or repeated query parameter.' });
    }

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

    const requestedType = req.query.type;
    const rawSearch = req.query.search;
    const sortBy = req.query.sortBy === undefined ? 'id' : req.query.sortBy;
    const sortOrder = req.query.sortOrder === undefined ? 'asc' : req.query.sortOrder;

    if (
        (rawSearch !== undefined && typeof rawSearch !== 'string')
        || (requestedType !== undefined && (typeof requestedType !== 'string' || !requestedType.trim()))
        || typeof sortBy !== 'string'
        || (req.query.sortBy !== undefined && !ALLOWED_SORT_FIELDS.has(sortBy))
        || typeof sortOrder !== 'string'
        || !['asc', 'desc'].includes(sortOrder)
    ) {
        return res.status(400).json({ error: 'Invalid search, type, sortBy, or sortOrder parameter.' });
    }

    const search = rawSearch === undefined ? '' : rawSearch.trim();

    try {
        const availableTypes = await findTrainTypes();
        const matchingType = requestedType === undefined
            ? undefined
            : availableTypes.find((type) => typeof type === 'string'
                && type.toLocaleLowerCase() === requestedType.trim().toLocaleLowerCase());

        if (requestedType !== undefined && matchingType === undefined) {
            return res.status(400).json({ error: 'type must match a train type currently stored in the database.' });
        }

        const { trains, total } = await findPaginatedTrains(page, limit, {
            search,
            type: matchingType,
            sortBy,
            sortOrder
        });
        const filteredTotal = total;
        const totalPages = Math.max(1, Math.ceil(filteredTotal / limit));

        return res.status(200).json({
            trains,
            page,
            limit,
            total: filteredTotal,
            totalPages,
            applied: { search, type: matchingType || null, sortBy, sortOrder },
            availableTypes: availableTypes.filter((type) => typeof type === 'string').sort()
        });
    } catch (error) {
        console.error('Error fetching trains:', error);

        return res.status(500).json({
            error: 'Failed to fetch trains'
        });
    }
};

export { getAllTrains, getTrainById };
