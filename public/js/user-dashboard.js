
// Loads, filters, searches, and paginates the signed-in user's bookings.
document.addEventListener('DOMContentLoaded', () => {
    const bookingsList = document.getElementById('user-bookings-list');
    const rowTemplate = document.getElementById(
        'user-booking-row-template'
    );

    const loadingEl = document.getElementById('user-bookings-loading');
    const errorEl = document.getElementById('user-bookings-error');
    const errorMessageEl = document.getElementById(
        'user-bookings-error-message'
    );
    const emptyEl = document.getElementById('user-bookings-empty');
    const filterEmptyEl = document.getElementById(
        'user-bookings-filter-empty'
    );
    const noResultsEl = document.getElementById(
        'user-bookings-no-results'
    );

    const table = document.getElementById('user-bookings-table');
    const searchInput = document.getElementById('user-bookings-search');
    const ticketClassFilter = document.getElementById(
        'user-ticket-class-filter'
    );
    const startDateInput = document.getElementById(
        'user-booking-start-date'
    );
    const endDateInput = document.getElementById(
        'user-booking-end-date'
    );
    const clearFiltersButton = document.getElementById(
        'user-bookings-clear-filters'
    );
    const refreshButton = document.getElementById(
        'user-bookings-refresh'
    );
    const retryButton = document.getElementById('user-bookings-retry');

    const pagination = document.getElementById(
        'user-bookings-pagination'
    );
    const previousButton = document.getElementById(
        'user-bookings-previous'
    );
    const nextButton = document.getElementById('user-bookings-next');
    const pageIndicator = document.getElementById(
        'user-bookings-page-indicator'
    );

    const bookingsCount = document.getElementById(
        'user-bookings-count'
    );
    const passengersCount = document.getElementById(
        'user-passengers-count'
    );
    const updatedEl = document.getElementById(
        'user-bookings-updated'
    );

    if (
        !bookingsList ||
        !rowTemplate ||
        !loadingEl ||
        !errorEl ||
        !emptyEl ||
        !table
    ) {
        return;
    }

    const pageSize = 10;

    let allBookings = [];
    let filteredBookings = [];
    let currentPage = 1;
    let latestRequest = 0;

    // Safely display text without inserting HTML from the API.
    const getValue = (value, fallback = 'Not available') => {
        if (value === undefined || value === null || value === '') {
            return fallback;
        }

        return String(value);
    };

    // Return the booking's date in a consistent format.
    const getBookingDate = (booking) => {
        const value = booking.createdAt;

        if (!value) {
            return null;
        }

        const date = new Date(value);

        return Number.isNaN(date.getTime()) ? null : date;
    };

    // Format dates for display.
    const formatDate = (value) => {
        if (!value) {
            return 'Not available';
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return 'Not available';
        }

        return new Intl.DateTimeFormat(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        }).format(date);
    };

    // Normalize ticket class values for filtering.
    const normalizeTicketClass = (value) => {
        const normalized = getValue(value, '').trim().toLowerCase();

        if (normalized.includes('standard')) {
            return 'standard';
        }

        if (normalized.includes('premium')) {
            return 'premium';
        }

        if (
            normalized === 'first' ||
            normalized.includes('first class')
        ) {
            return 'first';
        }

        return normalized;
    };

    // Display a booking row using the HTML template.
    const createBookingRow = (booking) => {
        const fragment = rowTemplate.content.cloneNode(true);
        const row = fragment.querySelector('tr');

        const bookingId = booking.id || booking._id;
        const confirmationLink = row.querySelector(
            '[data-field="confirmation-link"]'
        );

        row.querySelector('[data-field="id"]').textContent =
            getValue(bookingId);

        row.querySelector('[data-field="trip"]').textContent =
            getValue(booking.tripId);

        row.querySelector('[data-field="ticket-class"]').textContent =
            getValue(booking.ticketClass);

        row.querySelector('[data-field="travel-day"]').textContent =
            getValue(booking.selectedDay);

        row.querySelector('[data-field="passengers"]').textContent =
            getValue(booking.passengerCount, '0');

        row.querySelector('[data-field="created-at"]').textContent =
            formatDate(booking.createdAt);

        if (bookingId) {
            confirmationLink.href =
                `/trips/confirmation/${encodeURIComponent(bookingId)}`;
        } else {
            confirmationLink.removeAttribute('href');
            confirmationLink.textContent = 'Unavailable';
        }

        return fragment;
    };

    // Update the booking count and passenger count for the current page.
    const updateStatistics = (pageBookings) => {
        bookingsCount.textContent = String(filteredBookings.length);

        const passengerTotal = pageBookings.reduce((total, booking) => {
            const count = Number(booking.passengerCount);

            return total + (
                Number.isFinite(count) && count > 0 ? count : 0
            );
        }, 0);

        passengersCount.textContent = String(passengerTotal);
    };

    // Display the current page of filtered bookings.
    const renderBookings = () => {
        const startIndex = (currentPage - 1) * pageSize;
        const pageBookings = filteredBookings.slice(
            startIndex,
            startIndex + pageSize
        );

        const fragment = document.createDocumentFragment();

        pageBookings.forEach((booking) => {
            fragment.append(createBookingRow(booking));
        });

        bookingsList.replaceChildren(fragment);

        const totalPages = Math.max(
            1,
            Math.ceil(filteredBookings.length / pageSize)
        );

        pageIndicator.textContent =
            `Page ${currentPage} of ${totalPages}`;

        previousButton.disabled = currentPage <= 1;
        nextButton.disabled = currentPage >= totalPages;

        pagination.hidden = filteredBookings.length <= pageSize;
        table.hidden = pageBookings.length === 0;

        updateStatistics(pageBookings);

        emptyEl.hidden = true;
        filterEmptyEl.hidden = true;
        noResultsEl.hidden = true;

        if (filteredBookings.length === 0) {
            const hasFilters =
                searchInput.value.trim() !== '' ||
                ticketClassFilter.value !== '' ||
                startDateInput.value !== '' ||
                endDateInput.value !== '';

            if (hasFilters) {
                const hasSearch = searchInput.value.trim() !== '';

                filterEmptyEl.hidden = hasSearch;
                noResultsEl.hidden = !hasSearch;
            } else {
                emptyEl.hidden = false;
            }
        }
    };

    // Apply the selected filters and search to personal bookings only.
    const applyFilters = () => {
        const searchTerm = searchInput.value.trim().toLowerCase();
        const selectedClass = ticketClassFilter.value;
        const startDate = startDateInput.value;
        const endDate = endDateInput.value;

        filteredBookings = allBookings.filter((booking) => {
            const bookingClass = normalizeTicketClass(
                booking.ticketClass
            );

            if (
                selectedClass &&
                bookingClass !== selectedClass
            ) {
                return false;
            }

            const bookingDate = getBookingDate(booking);

            if (startDate) {
                if (!bookingDate) {
                    return false;
                }

                const start = new Date(`${startDate}T00:00:00`);

                if (bookingDate < start) {
                    return false;
                }
            }

            if (endDate) {
                if (!bookingDate) {
                    return false;
                }

                const end = new Date(`${endDate}T23:59:59.999`);

                if (bookingDate > end) {
                    return false;
                }
            }

            if (searchTerm) {
                const searchableValues = [
                    booking.id,
                    booking._id,
                    booking.tripId,
                    booking.ticketClass,
                    booking.selectedDay
                ];

                const matchesSearch = searchableValues.some((value) =>
                    getValue(value, '').toLowerCase().includes(searchTerm)
                );

                if (!matchesSearch) {
                    return false;
                }
            }

            return true;
        });

        currentPage = 1;
        renderBookings();
    };

    // Retrieve bookings belonging to the signed-in user.
    const loadBookings = async () => {
        const requestId = ++latestRequest;

        loadingEl.hidden = false;
        errorEl.hidden = true;
        emptyEl.hidden = true;
        filterEmptyEl.hidden = true;
        noResultsEl.hidden = true;
        table.hidden = true;
        pagination.hidden = true;

        refreshButton.disabled = true;
        retryButton.disabled = true;

        try {
            const response = await fetch('/api/bookings/mine', {
                headers: {
                    Accept: 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(
                    `Request failed with status ${response.status}.`
                );
            }

            const data = await response.json();

            if (!Array.isArray(data.bookings)) {
                throw new Error(
                    'The bookings response is invalid.'
                );
            }

            if (requestId !== latestRequest) {
                return;
            }

            allBookings = data.bookings;

            // Show the newest bookings first.
            allBookings.sort((first, second) => {
                const firstDate = getBookingDate(first);
                const secondDate = getBookingDate(second);

                return (secondDate?.getTime() || 0) -
                    (firstDate?.getTime() || 0);
            });

            applyFilters();

            updatedEl.textContent =
                `Last updated: ${new Date().toLocaleTimeString()}`;

            updatedEl.hidden = false;
        } catch (error) {
            if (requestId !== latestRequest) {
                return;
            }

            console.error('Unable to load user bookings:', error);

            errorMessageEl.textContent =
                'Your bookings could not be loaded. Please try again.';

            errorEl.hidden = false;
            bookingsList.replaceChildren();
            bookingsCount.textContent = '0';
            passengersCount.textContent = '0';
        } finally {
            if (requestId === latestRequest) {
                loadingEl.hidden = true;
                refreshButton.disabled = false;
                retryButton.disabled = false;
            }
        }
    };

    // Clear all filters and search terms.
    const clearFilters = () => {
        searchInput.value = '';
        ticketClassFilter.value = '';
        startDateInput.value = '';
        endDateInput.value = '';

        applyFilters();
    };

    // Search personal bookings.
    searchInput.addEventListener('input', applyFilters);

    // Filter by ticket class.
    ticketClassFilter.addEventListener('change', applyFilters);

    // Filter by booking date.
    startDateInput.addEventListener('change', applyFilters);
    endDateInput.addEventListener('change', applyFilters);

    // Clear all filters.
    clearFiltersButton.addEventListener('click', clearFilters);

    // Refresh the user's bookings.
    refreshButton.addEventListener('click', loadBookings);

    // Retry after a loading error.
    retryButton.addEventListener('click', loadBookings);

    // Move to the previous page.
    previousButton.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage -= 1;
            renderBookings();
        }
    });

    // Move to the next page.
    nextButton.addEventListener('click', () => {
        const totalPages = Math.ceil(
            filteredBookings.length / pageSize
        );

        if (currentPage < totalPages) {
            currentPage += 1;
            renderBookings();
        }
    });

    // Load bookings when the dashboard opens.
    loadBookings();
});
