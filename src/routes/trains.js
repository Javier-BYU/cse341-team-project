import { getAllTrains } from '../controllers/trains.js';

const trainsPage = (req, res) => {
    res.render('trains', { title: 'Trains' });
};

/**
 * @swagger
 * /api/trains:
 *   get:
 *     tags:
 *       - Trains
 *     summary: Get a page of trains
 *     description: Returns trains sorted by ID in ascending order with pagination metadata.
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Positive safe integer page number (defaults to 1).
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Positive safe integer page size (defaults to 10; maximum 100).
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *     responses:
 *       200:
 *         description: A page of trains and pagination metadata.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [trains, page, limit, total, totalPages]
 *               properties:
 *                 trains:
 *                   type: array
 *                   items:
 *                     type: object
 *                 page:
 *                   type: integer
 *                 limit:
 *                   type: integer
 *                 total:
 *                   type: integer
 *                 totalPages:
 *                   type: integer
 *             examples:
 *               firstPage:
 *                 value:
 *                   trains: [{ id: series-e353, name: Series E353 Limited Express }]
 *                   page: 1
 *                   limit: 10
 *                   total: 24
 *                   totalPages: 3
 *               empty:
 *                 value:
 *                   trains: []
 *                   page: 1
 *                   limit: 10
 *                   total: 0
 *                   totalPages: 1
 *       400:
 *         description: Invalid page or limit parameter, unsafe offset, or limit over 100.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *             example:
 *               error: page and limit must be positive safe integers.
 *       500:
 *         description: Failed to fetch trains.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *             example:
 *               error: Failed to fetch trains
 */
export { getAllTrains as trainsApi, trainsPage };
