
// Loads, displays, searches, and manages paginated bookings.
document.addEventListener('DOMContentLoaded', () => {
    const loadingEl = document.getElementById('bookings-loading');
    const errorEl = document.getElementById('bookings-error');
    const errorMessageEl = document.getElementById('bookings-error-message');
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
    const pageNumbersEl = document.getElementById('bookings-page-numbers');
    const pageIndicator = document.getElementById('bookings-page-indicator');

    const actionsHeading = document.getElementById(
        'bookings-actions-heading'
    );

    const editModal = document.getElementById('booking-edit-modal');
    const editForm = document.getElementById('booking-edit-form');
    const editError = document.getElementById('booking-form-error');
    const editReference = document.getElementById('booking-edit-reference');
    const editSchedule = document.getElementById('booking-edit-schedule');
    const editTrip = document.getElementById('booking-edit-trip');
    const editTicket = document.getElementById('booking-edit-ticket');
    const editDay = document.getElementById('booking-edit-day');

    const passengerEditor = document.getElementById(
        'booking-passenger-editor'
    );

    const addPassengerButton = document.getElementById(
        'booking-add-passenger'
    );

    const saveButton = document.getElementById('booking-edit-save');
    const closeButton = document.getElementById('booking-edit-close');
    const cancelButton = document.getElementById('booking-edit-cancel');

    // Stop if required dashboard elements are missing.
    if (
        !loadingEl ||
        !errorEl ||
        !errorMessageEl ||
        !emptyEl ||
        !noResultsEl ||
        !tableEl ||
        !listEl ||
        !countEl ||
        !passengersCountEl ||
        !templateEl ||
        !refreshButton ||
        !retryButton ||
        !updatedEl ||
        !searchInput ||
        !paginationEl ||
        !previousButton ||
        !nextButton ||
        !pageNumbersEl ||
        !pageIndicator ||
        !editModal ||
        !editForm ||
        !editError ||
        !editReference ||
        !editSchedule ||
        !editTrip ||
        !editTicket ||
        !editDay ||
        !passengerEditor
    ) {
        console.error('Required bookings dashboard elements are missing.');
        return;
    }

    const pageSize = 10;

    let currentPage = 1;
    let totalPages = 1;
    let isLoading = false;
    let canManageBookings = false;

    let currentBookings = new Map();
    let editingBookingId = null;

    // Creates and updates numbered pagination controls.
    const updatePagination = () => {
        paginationEl.hidden = countEl.textContent === '0';

        pageIndicator.textContent =
            `Page ${currentPage} of ${totalPages}`;

        previousButton.disabled =
            isLoading || currentPage <= 1;

        nextButton.disabled =
            isLoading || currentPage >= totalPages;

        pageNumbersEl.replaceChildren();

        for (let page = 1; page <= totalPages; page++) {
            const button = document.createElement('button');

            button.type = 'button';
            button.className = 'bookings-page-number';
            button.textContent = String(page);
            button.dataset.page = String(page);
            button.disabled = isLoading || page === currentPage;

            if (page === currentPage) {
                button.classList.add('active');
                button.setAttribute('aria-current', 'page');
            }

            pageNumbersEl.append(button);
        }
    };

    // Formats a date without shifting it because of UTC conversion.
    const formatDate = (dateValue) => {
        if (!dateValue) {
            return 'N/A';
        }

        const datePart = String(dateValue).slice(0, 10);
        const parts = datePart.split('-');

        if (
            parts.length !== 3 ||
            parts.some((part) => !/^\d+$/.test(part))
        ) {
            return 'N/A';
        }

        const [year, month, day] = parts.map(Number);
        const date = new Date(year, month - 1, day);

        if (
            date.getFullYear() !== year ||
            date.getMonth() !== month - 1 ||
            date.getDate() !== day
        ) {
            return 'N/A';
        }

        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    };

    // Filters bookings currently displayed on the page.
    const filterBookings = () => {
        const rows = listEl.querySelectorAll('tr');
        const searchTerm = searchInput.value.trim().toLowerCase();

        let visibleRows = 0;

        rows.forEach((row) => {
            const searchText = row.dataset.search || '';
            const matches = searchText.includes(searchTerm);

            row.hidden = !matches;

            if (matches) {
                visibleRows++;
            }
        });

        noResultsEl.hidden =
            rows.length === 0 || visibleRows > 0;

        tableEl.hidden =
            rows.length === 0 || visibleRows === 0;
    };

    // Creates a table row for a booking.
    const createBookingRow = (booking) => {
        const rowFragment = templateEl.content.cloneNode(true);
        const row = rowFragment.querySelector('tr');

        if (!row) {
            return rowFragment;
        }

        row.dataset.bookingId = String(booking.id ?? '');

        row.querySelector('[data-field="id"]').textContent =
            booking.id || 'N/A';

        row.querySelector('[data-field="trip"]').textContent =
            booking.tripId || 'N/A';

        row.querySelector('[data-field="schedule"]').textContent =
            booking.scheduleId ?? 'N/A';

        row.querySelector('[data-field="ticket-class"]').textContent =
            booking.ticketClass || 'N/A';

        row.querySelector('[data-field="travel-day"]').textContent =
            formatDate(booking.selectedDay);

        row.querySelector('[data-field="passengers"]').textContent =
            booking.passengers?.length ?? 0;

        row.querySelector('[data-field="created-at"]').textContent =
            booking.createdAt
                ? new Date(booking.createdAt).toLocaleString()
                : 'N/A';

        const searchText = [
            booking.id,
            booking.tripId,
            booking.scheduleId,
            booking.ticketClass,
            booking.selectedDay,
            ...(booking.passengers || []).map((passenger) => [
                passenger.firstName,
                passenger.lastName,
                passenger.email
            ].join(' '))
        ].join(' ').toLowerCase();

        row.dataset.search = searchText;

        const actionCell = row.querySelector('.booking-actions-cell');

        if (actionCell) {
            actionCell.hidden = !canManageBookings;
        }

        return rowFragment;
    };

    // Displays bookings returned by the API.
    const displayBookings = (bookings) => {
        const fragment = document.createDocumentFragment();

        currentBookings.clear();

        bookings.forEach((booking) => {
            currentBookings.set(String(booking.id), booking);
            fragment.append(createBookingRow(booking));
        });

        listEl.replaceChildren(fragment);

        if (actionsHeading) {
            actionsHeading.hidden = !canManageBookings;
        }
    };

    // Fetches one page from the server without navigating away.
    const fetchBookingPage = async (page) => {
        const params = new URLSearchParams({
            page: String(page),
            limit: String(pageSize)
        });

        const response = await fetch(`/api/bookings?${params}`, {
            method: 'GET',
            headers: {
                Accept: 'application/json'
            }
        });

        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                payload.error ||
                `Failed to load bookings (${response.status}).`
            );
        }

        return payload;
    };

    // Loads a page of bookings and updates the dashboard.
    const loadBookings = async (page = currentPage) => {
        if (isLoading) {
            return;
        }

        isLoading = true;

        loadingEl.hidden = false;
        errorEl.hidden = true;
        emptyEl.hidden = true;
        noResultsEl.hidden = true;
        updatedEl.hidden = true;

        refreshButton.disabled = true;

        updatePagination();

        try {
            let requestedPage = page;
            let payload = await fetchBookingPage(requestedPage);

            const total = Number(payload.total) || 0;

            totalPages = Math.max(
                1,
                Number(payload.totalPages) ||
                Math.ceil(total / pageSize)
            );

            // If the final page was removed after deletion,
            // automatically load the new last page.
            if (requestedPage > totalPages) {
                requestedPage = totalPages;
                payload = await fetchBookingPage(requestedPage);
            }

            currentPage = Number(payload.page) || requestedPage;

            const bookings = Array.isArray(payload.bookings)
                ? payload.bookings
                : [];

            canManageBookings =
                payload.canManageBookings === true;

            countEl.textContent = String(total);

            const totalPassengers = bookings.reduce(
                (sum, booking) =>
                    sum + (booking.passengers?.length || 0),
                0
            );

            passengersCountEl.textContent = String(totalPassengers);

            displayBookings(bookings);

            if (bookings.length === 0) {
                tableEl.hidden = true;
                emptyEl.hidden = total !== 0;
            } else {
                emptyEl.hidden = true;
                tableEl.hidden = false;
                filterBookings();
            }

            updatedEl.textContent =
                `Last updated: ${new Date().toLocaleString()}`;

            updatedEl.hidden = false;
        } catch (error) {
            console.error('Unable to load bookings:', error);

            errorMessageEl.textContent =
                error.message ||
                'Something went wrong while loading bookings.';

            errorEl.hidden = false;
            tableEl.hidden = true;
        } finally {
            isLoading = false;

            loadingEl.hidden = true;
            refreshButton.disabled = false;

            updatePagination();
        }
    };

    // Creates one passenger editor field.
    const createPassengerField = (passenger = {}, index) => {
        const card = document.createElement('article');

        card.className = 'booking-passenger-edit-card';
        card.dataset.passengerIndex = String(index);

        const heading = document.createElement('h4');
        heading.textContent = `Passenger ${index + 1}`;

        card.append(heading);

        const fields = [
            { name: 'firstName', label: 'First Name', type: 'text' },
            { name: 'lastName', label: 'Last Name', type: 'text' },
            { name: 'email', label: 'Email Address', type: 'email' },
            { name: 'phone', label: 'Phone Number', type: 'tel' }
        ];

        fields.forEach((field) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'booking-form-field';

            const inputId =
                `booking-passenger-${index}-${field.name}`;

            const label = document.createElement('label');
            label.htmlFor = inputId;
            label.textContent = field.label;

            const input = document.createElement('input');

            input.type = field.type;
            input.id = inputId;
            input.name = field.name;
            input.value = passenger[field.name] || '';
            input.required = true;

            wrapper.append(label, input);
            card.append(wrapper);
        });

        const removeButton = document.createElement('button');

        removeButton.type = 'button';
        removeButton.className = 'booking-remove-passenger';
        removeButton.textContent = 'Remove Passenger';
        removeButton.dataset.action = 'remove-passenger';

        card.append(removeButton);

        return card;
    };

    // Rebuilds passenger fields after adding or removing a passenger.
    const renderPassengers = (passengers) => {
        passengerEditor.replaceChildren();

        passengers.forEach((passenger, index) => {
            passengerEditor.append(
                createPassengerField(passenger, index)
            );
        });

        const cards = passengerEditor.querySelectorAll(
            '.booking-passenger-edit-card'
        );

        cards.forEach((card) => {
            const removeButton = card.querySelector(
                '[data-action="remove-passenger"]'
            );

            if (removeButton) {
                removeButton.hidden = cards.length <= 1;
            }
        });

        if (addPassengerButton) {
            addPassengerButton.disabled = cards.length >= 8;
        }
    };

    // Opens the administrator edit dialog.
    const openEditDialog = (booking) => {
        if (!canManageBookings) {
            return;
        }

        editingBookingId = booking.id;

        editReference.textContent = booking.id || '';
        editSchedule.value = booking.scheduleId ?? '';
        editTrip.value = booking.tripId || '';
        editTicket.value = booking.ticketClass || '';
        editDay.value = booking.selectedDay
            ? String(booking.selectedDay).slice(0, 10)
            : '';

        renderPassengers(booking.passengers || []);

        editError.hidden = true;
        editError.textContent = '';

        editModal.hidden = false;
        document.body.classList.add('booking-modal-open');

        closeButton?.focus();
    };

    // Closes the edit dialog.
    const closeEditDialog = () => {
        editModal.hidden = true;
        document.body.classList.remove('booking-modal-open');

        editingBookingId = null;

        editForm.reset();
        passengerEditor.replaceChildren();

        editError.hidden = true;
        editError.textContent = '';
    };

    // Shows an error inside the edit dialog.
    const showEditError = (message) => {
        editError.textContent = message;
        editError.hidden = false;
    };

    // Sends a booking update to the API without reloading the page.
    const saveBooking = async (event) => {
        event.preventDefault();

        if (!canManageBookings || !editingBookingId || isLoading) {
            return;
        }

        const passengerCards = passengerEditor.querySelectorAll(
            '.booking-passenger-edit-card'
        );

        const passengers = Array.from(passengerCards).map((card) => {
            const values = {};

            ['firstName', 'lastName', 'email', 'phone'].forEach(
                (field) => {
                    const input = card.querySelector(
                        `[name="${field}"]`
                    );

                    values[field] = input.value.trim();
                }
            );

            return values;
        });

        if (passengers.length < 1 || passengers.length > 8) {
            showEditError(
                'A booking must contain between 1 and 8 passengers.'
            );
            return;
        }

        const updates = {
            scheduleId: Number(editSchedule.value),
            tripId: editTrip.value.trim(),
            ticketClass: editTicket.value.trim(),
            selectedDay: editDay.value,
            passengers
        };

        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';

        try {
            const response = await fetch(
                `/api/bookings/${encodeURIComponent(editingBookingId)}`,
                {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json'
                    },
                    body: JSON.stringify(updates)
                }
            );

            const payload = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    payload.error ||
                    'Unable to update this booking.'
                );
            }

            closeEditDialog();

            await loadBookings(currentPage);
        } catch (error) {
            showEditError(error.message);
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = 'Save Changes';
        }
    };

    // Deletes a booking through the API without reloading the page.
    const removeBooking = async (bookingId) => {
        if (!canManageBookings || isLoading) {
            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to delete booking ${bookingId}?`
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

            const payload = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    payload.error ||
                    'Unable to delete this booking.'
                );
            }

            await loadBookings(currentPage);
        } catch (error) {
            console.error('Unable to delete booking:', error);
            window.alert(error.message);
        }
    };

    // Handles Edit and Delete buttons in the bookings table.
    listEl.addEventListener('click', (event) => {
        const actionButton = event.target.closest('[data-action]');

        if (!actionButton || !canManageBookings) {
            return;
        }

        const row = actionButton.closest('tr');
        const bookingId = row?.dataset.bookingId;

        if (!bookingId) {
            return;
        }

        const action = actionButton.dataset.action;

        if (action === 'edit') {
            const booking = currentBookings.get(bookingId);

            if (booking) {
                openEditDialog(booking);
            }
        }

        if (action === 'delete') {
            removeBooking(bookingId);
        }
    });

    // Adds another passenger to the edit form.
    if (addPassengerButton) {
        addPassengerButton.addEventListener('click', () => {
            const existingCards = passengerEditor.querySelectorAll(
                '.booking-passenger-edit-card'
            );

            if (existingCards.length >= 8) {
                return;
            }

            const passengers = Array.from(existingCards).map((card) => {
                const passenger = {};

                ['firstName', 'lastName', 'email', 'phone'].forEach(
                    (field) => {
                        passenger[field] = card.querySelector(
                            `[name="${field}"]`
                        ).value;
                    }
                );

                return passenger;
            });

            passengers.push({});
            renderPassengers(passengers);
        });
    }

    // Removes a passenger from the edit form.
    passengerEditor.addEventListener('click', (event) => {
        const removeButton = event.target.closest(
            '[data-action="remove-passenger"]'
        );

        if (!removeButton) {
            return;
        }

        const cards = Array.from(
            passengerEditor.querySelectorAll(
                '.booking-passenger-edit-card'
            )
        );

        if (cards.length <= 1) {
            return;
        }

        const card = removeButton.closest(
            '.booking-passenger-edit-card'
        );

        const passengers = cards
            .filter((item) => item !== card)
            .map((item) => {
                const passenger = {};

                ['firstName', 'lastName', 'email', 'phone'].forEach(
                    (field) => {
                        passenger[field] = item.querySelector(
                            `[name="${field}"]`
                        ).value;
                    }
                );

                return passenger;
            });

        renderPassengers(passengers);
    });

    // Modal controls.
    editForm.addEventListener('submit', saveBooking);

    if (closeButton) {
        closeButton.addEventListener('click', closeEditDialog);
    }

    if (cancelButton) {
        cancelButton.addEventListener('click', closeEditDialog);
    }

    // Refresh the current page without reloading the browser.
    refreshButton.addEventListener('click', () => {
        loadBookings(currentPage);
    });

    // Retry after a loading error.
    retryButton.addEventListener('click', () => {
        loadBookings(currentPage);
    });

    // Search within the currently displayed server page.
    searchInput.addEventListener('input', filterBookings);

    // Previous page.
    previousButton.addEventListener('click', () => {
        if (!isLoading && currentPage > 1) {
            loadBookings(currentPage - 1);
        }
    });

    // Next page.
    nextButton.addEventListener('click', () => {
        if (!isLoading && currentPage < totalPages) {
            loadBookings(currentPage + 1);
        }
    });

    // Select a specific page number without navigating.
    pageNumbersEl.addEventListener('click', (event) => {
        const button = event.target.closest('[data-page]');

        if (!button || isLoading) {
            return;
        }

        const page = Number(button.dataset.page);

        if (
            Number.isInteger(page) &&
            page >= 1 &&
            page <= totalPages &&
            page !== currentPage
        ) {
            loadBookings(page);
        }
    });

    // Close the dialog when Escape is pressed.
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !editModal.hidden) {
            closeEditDialog();
        }
    });

    // Load the first page when the dashboard opens.
    loadBookings(1);
});
