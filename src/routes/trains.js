import { getAllTrains } from '../controllers/trains.js';

const trainsPage = (req, res) => {
    res.render('trains', { title: 'Trains' });
};

/**
 * @swagger
 * /api/trains:
 *   get:
 *     tags: [Trains]
 *     summary: Search, filter, sort, and paginate trains
 *     description: Case-insensitive literal search across train name, operator, type, power source, best-for text, and description. Type values must exist in the train collection.
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *         description: Positive safe integer page number.
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 10 }
 *         description: Positive safe integer page size, maximum 100.
 *       - in: query
 *         name: search
 *         schema: { type: string, example: coastal }
 *         description: Optional case-insensitive literal keyword; regular-expression characters are escaped.
 *       - in: query
 *         name: type
 *         schema: { type: string, example: Limited Express }
 *         description: Optional exact train type, matched case-insensitively against types currently stored in the database.
 *       - in: query
 *         name: sortBy
 *         schema: { type: string, enum: [name, maxSpeedKmh, capacity] }
 *         description: Optional sort field. Omitted requests retain stable ID ordering.
 *       - in: query
 *         name: sortOrder
 *         schema: { type: string, enum: [asc, desc], default: asc }
 *         description: Optional sort direction.
 *     responses:
 *       200:
 *         description: Matching page, filtered totals, applied query, and available train types.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [trains, page, limit, total, totalPages, applied, availableTypes]
 *               properties:
 *                 trains: { type: array, items: { type: object } }
 *                 page: { type: integer }
 *                 limit: { type: integer }
 *                 total: { type: integer }
 *                 totalPages: { type: integer }
 *                 applied:
 *                   type: object
 *                   properties:
 *                     search: { type: string }
 *                     type: { type: string, nullable: true }
 *                     sortBy: { type: string }
 *                     sortOrder: { type: string, enum: [asc, desc] }
 *                 availableTypes: { type: array, items: { type: string } }
 *             examples:
 *               combinedQuery:
 *                 value:
 *                   trains: [{ id: series-287, name: Series 287 Coastal Arrow, type: Limited Express, maxSpeedKmh: 130, capacity: 330 }]
 *                   page: 1
 *                   limit: 10
 *                   total: 1
 *                   totalPages: 1
 *                   applied: { search: coastal, type: Limited Express, sortBy: maxSpeedKmh, sortOrder: desc }
 *                   availableTypes: [Limited Express, Diesel Limited Express, Steam Excursion]
 *               empty:
 *                 value:
 *                   trains: []
 *                   page: 1
 *                   limit: 10
 *                   total: 0
 *                   totalPages: 1
 *                   applied: { search: '', type: null, sortBy: id, sortOrder: asc }
 *                   availableTypes: []
 *       400:
 *         description: Invalid, repeated, or unsupported query parameter, invalid sort option, unsafe offset, or unknown train type.
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *             examples:
 *               invalidSort:
 *                 value: { error: Invalid search, type, sortBy, or sortOrder parameter. }
 *               invalidType:
 *                 value: { error: type must match a train type currently stored in the database. }
 *       500:
 *         description: Failed to fetch trains.
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *             example: { error: Failed to fetch trains }
 */
export { getAllTrains as trainsApi, trainsPage };
