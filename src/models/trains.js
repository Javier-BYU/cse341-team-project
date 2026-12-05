import { getDb } from '../db/connect.js';

const DEFAULT_LIMIT = 10;
const SEARCHABLE_FIELDS = ['name', 'operator', 'type', 'powerSource', 'bestFor', 'description'];

const getTrainById = async (id) => getDb().collection('trains').findOne({ id });

const getAllTrains = async () => getDb().collection('trains')
    .find({})
    .sort({ id: 1 })
    .toArray();

const getTrainTypes = async () => getDb().collection('trains').distinct('type');

const getPaginatedTrains = async (page = 1, limit = DEFAULT_LIMIT, criteria = {}) => {
    const collection = getDb().collection('trains');
    const skip = (page - 1) * limit;
    const filter = {};

    if (criteria.type) {
        filter.type = criteria.type;
    }

    if (criteria.search) {
        const escapedSearch = criteria.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const searchRegex = new RegExp(escapedSearch, 'i');
        filter.$or = SEARCHABLE_FIELDS.map((field) => ({ [field]: searchRegex }));
    }

    const sort = { [criteria.sortBy || 'id']: criteria.sortOrder === 'desc' ? -1 : 1 };
    if (criteria.sortBy !== 'id') {
        sort.id = 1;
    }

    const [trains, total] = await Promise.all([
        collection.find(filter).sort(sort).skip(skip).limit(limit).toArray(),
        collection.countDocuments(filter)
    ]);

    return { trains, total };
};

export { getAllTrains, getPaginatedTrains, getTrainById, getTrainTypes };
