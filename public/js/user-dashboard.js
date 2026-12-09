
// Loads, filters, searches, edits, deletes, and paginates user bookings.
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

    const editDialog = document.getElementById(
        'user-booking-edit-dialog'
    );
    const editForm = document.getElementById(
        'user-booking-edit-form'
    );
    const editReference = document.getElementById(
        'user-booking-edit-reference'
    );
    const editError = document.getElementById(
        'user-booking-edit-error'
    );
    const passengerContainer = document.getElementById(
        'user-booking-passengers'
    );
    const passengerTemplate = document.getElementById(
        'user-booking-passenger-template'
    );
    const addPassengerButton = document.getElementById(
        'user-booking-add-passenger'
    );
    const cancelEditButton = document.getElementById(
        'user-booking-cancel'
    );
    const saveButton = document.getElementById(
        'user-booking-save'
    );

    if (
        !bookingsList ||
        !rowTemplate ||
        !loadingEl ||
        !errorEl ||
        !emptyEl ||
        !table ||
        !editDialog ||
        !editForm ||
        !passengerTemplate
    ) {
        return;
    }

    const pageSize = 10;

    let allBookings = [];
    let filteredBookings = [];
    let currentPage = 1;
    let latestRequest = 0;
    let editingBookingId = null;
    let savingBooking = false;

    // Safely convert values to strings.
    const getValue = (value, fallback = 'Not available') => {
        if (value === undefined || value === null || value === '') {
            return fallback;
        }

        return String(value);
    };

    // Normalize email addresses for ownership comparisons.
    const normalizeEmail = (email) => (
        typeof email === 'string' ? email.trim().toLowerCase() : ''
    );

    // Return the booking creation date.
    const getBookingDate = (booking) => {
        if (!booking.createdAt) {
            return null;
        }

        const date = new Date(booking.createdAt);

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

    // Create a passenger editor from the HTML template.
    const createPassengerEditor = (passenger = {}) => {
        const fragment = passengerTemplate.content.cloneNode(true);
        const fieldset = fragment.querySelector('fieldset');

        Object.keys(passenger).forEach((field) => {
            const input = fieldset.querySelector(
                `[data-passenger-field="${field}"]`
            );

            if (input) {
                input.value = getValue(passenger[field], '');
            }
        });

        return fragment;
    };

    // Update passenger editor controls.
    const updatePassengerEditor = () => {
        const passengerEditors = passengerContainer.querySelectorAll(
            '.user-booking-passenger'
        );

        passengerEditors.forEach((fieldset, index) => {
            fieldset.querySelector('legend').textContent =
                `Passenger ${index + 1}`;

            const removeButton = fieldset.querySelector(
                '[data-action="remove-passenger"]'
            );

            removeButton.disabled = passengerEditors.length <= 1;
        });

        addPassengerButton.disabled = passengerEditors.length >= 8;
    };

    // Read passenger information from the edit form.
    const readPassengerEditors = () => {
        const passengerEditors = passengerContainer.querySelectorAll(
            '.user-booking-passenger'
        );

        return Array.from(passengerEditors).map((fieldset) => {
            const passenger = {};

            fieldset.querySelectorAll('[data-passenger-field]').forEach(
                (input) => {
                    passenger[input.dataset.passengerField] =
                        input.value.trim();
                }
            );

            return passenger;
        });
    };

    // Open the edit dialog for an existing booking.
    const openEditDialog = (booking) => {
        if (!booking || !booking.id) {
            return;
        }

        if (
            !Array.isArray(booking.passengers) ||
            booking.passengers.length === 0
        ) {
            window.alert(
                'Passenger information is unavailable for this booking.'
            );
            return;
        }

        editingBookingId = booking.id;
        editReference.textContent = booking.id;
        editError.hidden = true;
        editError.textContent = '';

        passengerContainer.replaceChildren();

        booking.passengers.forEach((passenger) => {
            passengerContainer.append(
                createPassengerEditor(passenger)
            );
        });

        updatePassengerEditor();

        editDialog.showModal();
    };

    // Close the edit dialog and reset its state.
    const closeEditDialog = () => {
        if (savingBooking) {
            return;
        }

        editDialog.close();
        editForm.reset();
        passengerContainer.replaceChildren();
        editingBookingId = null;
        editError.hidden = true;
        editError.textContent = '';
    };

    // Display a booking row.
    const createBookingRow = (booking) => {
        const fragment = rowTemplate.content.cloneNode(true);
        const row = fragment.querySelector('tr');

        const bookingId = booking.id || booking._id;
        const confirmationLink = row.querySelector(
            '[data-field="confirmation-link"]'
        );

        row.dataset.bookingId = bookingId || '';

        row.querySelector('[data-field="id"]').textContent =
            getValue(bookingId);

        row.querySelector('[data-field="trip"]').textContent =
            getValue(booking.tripId);

        row.querySelector('[data-field="ticket-class"]').textContent =
            getValue(booking.ticketClass);

        row.querySelector('[data-field="travel-day"]').textContent =
            getValue(booking.selectedDay);

        const passengerCount = Array.isArray(booking.passengers)
            ? booking.passengers.length
            : Number(booking.passengerCount) || 0;

        row.querySelector('[data-field="passengers"]').textContent =
            String(passengerCount);

        row.querySelector('[data-field="created-at"]').textContent =
            formatDate(booking.createdAt);

        if (bookingId) {
            confirmationLink.href =
                `/trips/confirmation/${encodeURIComponent(bookingId)}`;
        } else {
            confirmationLink.removeAttribute('href');
            confirmationLink.textContent = 'Unavailable';
        }

        const editButton = row.querySelector('[data-action="edit"]');
        const deleteButton = row.querySelector('[data-action="delete"]');

        editButton.dataset.bookingId = bookingId || '';
        deleteButton.dataset.bookingId = bookingId || '';

        return fragment;
    };

    // Update dashboard statistics.
    const updateStatistics = (pageBookings) => {
        bookingsCount.textContent = String(filteredBookings.length);

        const passengerTotal = pageBookings.reduce((total, booking) => {
            const count = Array.isArray(booking.passengers)
                ? booking.passengers.length
                : Number(booking.passengerCount) || 0;

            return total + count;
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

        pagination.hidden = filteredBookings.length === 0;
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

    // Apply search and filters to the user's bookings.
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

    // Load bookings belonging to the signed-in user.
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
                throw new Error('The bookings response is invalid.');
            }

            if (requestId !== latestRequest) {
                return;
            }

            allBookings = data.bookings;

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

    // Save passenger changes without reloading the page.
    const saveBooking = async (event) => {
        event.preventDefault();

        if (!editingBookingId || savingBooking) {
            return;
        }

        if (!editForm.reportValidity()) {
            return;
        }

        const passengers = readPassengerEditors();

        if (passengers.length < 1 || passengers.length > 8) {
            editError.textContent =
                'A booking must have between 1 and 8 passengers.';
            editError.hidden = false;
            return;
        }

        savingBooking = true;
        saveButton.disabled = true;
        addPassengerButton.disabled = true;
        editError.hidden = true;

        try {
            const response = await fetch(
                `/api/bookings/${encodeURIComponent(editingBookingId)}`,
                {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json'
                    },
                    body: JSON.stringify({ passengers })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || 'Unable to update this booking.'
                );
            }

            const updatedBooking = data.booking;

            allBookings = allBookings.map((booking) => (
                booking.id === editingBookingId
                    ? {
                        ...booking,
                        ...updatedBooking,
                        passengerCount: updatedBooking.passengers.length
                    }
                    : booking
            ));

            editDialog.close();
            editForm.reset();
            passengerContainer.replaceChildren();
            editingBookingId = null;

            applyFilters();

            updatedEl.textContent =
                `Booking updated at ${new Date().toLocaleTimeString()}`;

            updatedEl.hidden = false;
        } catch (error) {
            console.error('Unable to update booking:', error);

            editError.textContent = error.message;
            editError.hidden = false;
        } finally {
            savingBooking = false;
            saveButton.disabled = false;
            updatePassengerEditor();
        }
    };

    // Delete a booking without reloading the page.
    const deleteBooking = async (bookingId) => {
        if (!bookingId) {
            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to delete booking ${bookingId}? This action cannot be undone.`
        );

        if (!confirmed) {
            return;
        }

        try {
            const response = await fetch(
                `/api/bookings/${encodeURIComponent(bookingId)}`,
                {
                    method: 'DELETE',
                    headers: {
                        Accept: 'application/json'
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || 'Unable to delete this booking.'
                );
            }

            allBookings = allBookings.filter(
                (booking) => booking.id !== bookingId
            );

            const totalPages = Math.max(
                1,
                Math.ceil(
                    allBookings.length / pageSize
                )
            );

            if (currentPage > totalPages) {
                currentPage = totalPages;
            }

            applyFilters();

            updatedEl.textContent =
                `Booking deleted at ${new Date().toLocaleTimeString()}`;

            updatedEl.hidden = false;
        } catch (error) {
            console.error('Unable to delete booking:', error);
            window.alert(error.message);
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

    // Handle edit and delete actions using event delegation.
    bookingsList.addEventListener('click', (event) => {
        const editButton = event.target.closest('[data-action="edit"]');
        const deleteButton = event.target.closest('[data-action="delete"]');

        if (editButton) {
            const booking = allBookings.find(
                (item) => item.id === editButton.dataset.bookingId
            );

            if (booking) {
                openEditDialog(booking);
            }

            return;
        }

        if (deleteButton) {
            deleteBooking(deleteButton.dataset.bookingId);
        }
    });

    // Add a passenger editor.
    addPassengerButton.addEventListener('click', () => {
        const currentCount = passengerContainer.querySelectorAll(
            '.user-booking-passenger'
        ).length;

        if (currentCount >= 8) {
            return;
        }

        passengerContainer.append(createPassengerEditor());
        updatePassengerEditor();
    });

    // Remove a passenger editor.
    passengerContainer.addEventListener('click', (event) => {
        const removeButton = event.target.closest(
            '[data-action="remove-passenger"]'
        );

        if (!removeButton) {
            return;
        }

        const passengerEditors = passengerContainer.querySelectorAll(
            '.user-booking-passenger'
        );

        if (passengerEditors.length <= 1) {
            return;
        }

        removeButton.closest('fieldset').remove();
        updatePassengerEditor();
    });

    // Save passenger changes.
    editForm.addEventListener('submit', saveBooking);

    // Cancel editing.
    cancelEditButton.addEventListener('click', closeEditDialog);

    // Close the dialog when the user presses Escape.
    editDialog.addEventListener('cancel', (event) => {
        if (savingBooking) {
            event.preventDefault();
        }
    });

    // Search bookings.
    searchInput.addEventListener('input', applyFilters);

    // Filter by ticket class.
    ticketClassFilter.addEventListener('change', applyFilters);

    // Filter by booking date.
    startDateInput.addEventListener('change', applyFilters);
    endDateInput.addEventListener('change', applyFilters);

    // Clear filters.
    clearFiltersButton.addEventListener('click', clearFilters);

    // Refresh bookings.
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
