
// Loads and displays one page of bookings from the API.
document.addEventListener('DOMContentLoaded', () => {
    const loadingEl = document.getElementById('bookings-loading');
    const errorEl = document.getElementById('bookings-error');
    const emptyEl = document.getElementById('bookings-empty');
    const noResultsEl = document.getElementById('bookings-no-results');
    const tableEl = document.getElementById('bookings-table');
    const listEl = document.getElementById('bookings-list');
    const countEl = document.getElementById('bookings-count');
    const passengersCountEl = document.getElementById('passengers-count');
    const templateEl = document.getElementById('booking-row-template');
    const refreshButton = document.getElementById('bookings-refresh');
    const retryButton = document.getElementById('bookings-retry');
    const updatedEl = document.getElementById('bookings-updated');
    const searchInput = document.getElementById('bookings-search');
    const paginationEl = document.getElementById('bookings-pagination');
    const previousButton = document.getElementById('bookings-previous');
    const nextButton = document.getElementById('bookings-next');
    const pageIndicator = document.getElementById('bookings-page-indicator');

    if (
        !loadingEl || !errorEl || !emptyEl || !noResultsEl || !tableEl
        || !listEl || !countEl || !passengersCountEl || !templateEl
        || !refreshButton || !retryButton || !updatedEl || !searchInput
        || !paginationEl || !previousButton || !nextButton || !pageIndicator
    ) {
        return;
    }

    const pageSize = 10;
    let currentPage = 1;
    let totalPages = 1;
    let isLoading = false;

    const updatePagination = () => {
        pageIndicator.textContent = `Page ${currentPage} of ${totalPages}`;
        paginationEl.hidden = totalPages <= 1;
        previousButton.disabled = isLoading || currentPage <= 1;
        nextButton.disabled = isLoading || currentPage >= totalPages;
    };

    // Filters the bookings currently displayed on this page.
    const filterBookings = () => {
        const rows = listEl.querySelectorAll('tr');
        const searchTerm = searchInput.value.trim().toLowerCase();
        let visibleRows = 0;

        rows.forEach((row) => {
            const matches = row.dataset.search.includes(searchTerm);
            row.hidden = !matches;

            if (matches) {
                visibleRows++;
            }
        });

        noResultsEl.hidden = rows.length === 0 || visibleRows > 0;
        tableEl.hidden = rows.length === 0 || visibleRows === 0;
    };

    // Creates table rows from the bookings returned by the API.
    const displayBookings = (bookings) => {
        const fragment = document.createDocumentFragment();

        bookings.forEach((booking) => {
            const row = templateEl.content.cloneNode(true);

            row.querySelector('[data-field="id"]').textContent =
                booking.id || 'N/A';

            row.querySelector('[data-field="trip"]').textContent =
                booking.tripId || 'N/A';

            row.querySelector('[data-field="schedule"]').textContent =
                booking.scheduleId ?? 'N/A';

            row.querySelector('[data-field="ticket-class"]').textContent =
                booking.ticketClass || 'N/A';

            row.querySelector('[data-field="travel-day"]').textContent =
                booking.selectedDay || 'N/A';

            row.querySelector('[data-field="passengers"]').textContent =
                booking.passengers?.length ?? 0;

            const bookingDate = booking.createdAt
                ? new Date(booking.createdAt).toLocaleDateString()
                : 'N/A';

            row.querySelector('[data-field="created-at"]').textContent =
                bookingDate;

            // Store searchable information on the row.
            const searchText = [
                booking.id,
                booking.tripId,
                booking.scheduleId,
                booking.ticketClass,
                booking.selectedDay
            ].join(' ').toLowerCase();

            row.querySelector('tr').dataset.search = searchText;

            fragment.append(row);
        });

        listEl.replaceChildren(fragment);
    };

    // Requests one page of bookings from the server.
    const loadBookings = async (page = currentPage) => {
        if (isLoading) {
            return;
        }

        isLoading = true;
        loadingEl.hidden = false;
        errorEl.hidden = true;
        emptyEl.hidden = true;
        noResultsEl.hidden = true;
        tableEl.hidden = true;
        updatedEl.hidden = true;
        refreshButton.disabled = true;

        updatePagination();

        try {
            const params = new URLSearchParams({
                page: String(page),
                limit: String(pageSize)
            });

            const response = await fetch(`/api/bookings?${params}`);

            if (!response.ok) {
                throw new Error(
                    `Failed to load bookings (${response.status})`
                );
            }

            const payload = await response.json();

            const bookings = Array.isArray(payload.bookings)
                ? payload.bookings
                : [];

            const total = Number.isFinite(Number(payload.total))
                ? Number(payload.total)
                : bookings.length;

            const calculatedTotalPages = Math.max(
                1,
                Math.ceil(total / pageSize)
            );

            totalPages = Number.isInteger(Number(payload.totalPages))
                && Number(payload.totalPages) > 0
                ? Number(payload.totalPages)
                : calculatedTotalPages;

            currentPage = Number.isInteger(Number(payload.page))
                && Number(payload.page) > 0
                ? Number(payload.page)
                : page;

            currentPage = Math.min(currentPage, totalPages);

            // Update the total bookings count.
            countEl.textContent = total;

            // Count passengers on the current page.
            const totalPassengers = bookings.reduce(
                (pageTotal, booking) =>
                    pageTotal + (booking.passengers?.length || 0),
                0
            );

            passengersCountEl.textContent = totalPassengers;

            displayBookings(bookings);

            if (bookings.length === 0) {
                emptyEl.hidden = false;
            } else {
                tableEl.hidden = false;
                filterBookings();
            }

            updatedEl.textContent =
                `Last updated: ${new Date().toLocaleString()}`;

            updatedEl.hidden = false;
        } catch (error) {
            console.error('Unable to load bookings:', error);
            errorEl.hidden = false;
        } finally {
            isLoading = false;
            loadingEl.hidden = true;
            refreshButton.disabled = false;

            updatePagination();
        }
    };

    // Refresh the current page.
    refreshButton.addEventListener('click', () => {
        loadBookings(currentPage);
    });

    // Retry loading after an error.
    retryButton.addEventListener('click', () => {
        loadBookings(currentPage);
    });

    // Search bookings currently displayed on this page.
    searchInput.addEventListener('input', filterBookings);

    // Load the previous page.
    previousButton.addEventListener('click', () => {
        if (currentPage > 1) {
            loadBookings(currentPage - 1);
        }
    });

    // Load the next page.
    nextButton.addEventListener('click', () => {
        if (currentPage < totalPages) {
            loadBookings(currentPage + 1);
        }
    });

    // Load the first page when the page opens.
    loadBookings(1);
});
