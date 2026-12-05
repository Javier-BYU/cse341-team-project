import { getDb } from '../db/connect.js';

const DEFAULT_LIMIT = 10;

const getTrainById = async (id) => getDb().collection('trains').findOne({ id });

const getAllTrains = async () => getDb().collection('trains')
    .find({})
    .sort({ id: 1 })
    .toArray();

const getPaginatedTrains = async (page = 1, limit = DEFAULT_LIMIT) => {
    const collection = getDb().collection('trains');
    const skip = (page - 1) * limit;

    const [trains, total] = await Promise.all([
        collection.find({}).sort({ id: 1 }).skip(skip).limit(limit).toArray(),
        collection.countDocuments({})
    ]);

    return { trains, total };
};

export { getAllTrains, getPaginatedTrains, getTrainById };
