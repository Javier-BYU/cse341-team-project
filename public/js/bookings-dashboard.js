
// Loads, displays, filters, edits, and deletes bookings through the API.
document.addEventListener('DOMContentLoaded', () => {
    const dashboard = document.getElementById('bookings-dashboard');

    const loadingEl = document.getElementById('bookings-loading');
    const errorEl = document.getElementById('bookings-error');
    const errorMessageEl = document.getElementById(
        'bookings-error-message'
    );
    const emptyEl = document.getElementById('bookings-empty');
    const filterEmptyEl = document.getElementById(
        'bookings-filter-empty'
    );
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

    const ticketClassFilter = document.getElementById(
        'bookings-ticket-class-filter'
    );
    const startDateFilter = document.getElementById(
        'bookings-start-date'
    );
    const endDateFilter = document.getElementById(
        'bookings-end-date'
    );
    const clearFiltersButton = document.getElementById(
        'bookings-clear-filters'
    );

    const paginationEl = document.getElementById('bookings-pagination');
    const previousButton = document.getElementById('bookings-previous');
    const nextButton = document.getElementById('bookings-next');
    const pageIndicator = document.getElementById(
        'bookings-page-indicator'
    );

    const actionsHeading = document.getElementById(
        'bookings-actions-heading'
    );

    const editModal = document.getElementById('booking-edit-modal');
    const editForm = document.getElementById('booking-edit-form');
    const editReference = document.getElementById(
        'booking-edit-reference'
    );
    const editSchedule = document.getElementById(
        'booking-edit-schedule'
    );
    const editTrip = document.getElementById('booking-edit-trip');
    const editTicket = document.getElementById('booking-edit-ticket');
    const editDay = document.getElementById('booking-edit-day');
    const passengerEditor = document.getElementById(
        'booking-passenger-editor'
    );
    const addPassengerButton = document.getElementById(
        'booking-add-passenger'
    );
    const editSaveButton = document.getElementById('booking-edit-save');
    const editCloseButton = document.getElementById('booking-edit-close');
    const editCancelButton = document.getElementById('booking-edit-cancel');
    const formErrorEl = document.getElementById('booking-form-error');

    if (
        !dashboard || !loadingEl || !errorEl || !errorMessageEl
        || !emptyEl || !noResultsEl || !tableEl || !listEl
        || !countEl || !passengersCountEl || !templateEl
        || !refreshButton || !retryButton || !updatedEl
        || !searchInput || !paginationEl || !previousButton
        || !nextButton || !pageIndicator
    ) {
        console.error('The bookings dashboard is missing required elements.');
        return;
    }

    const pageSize = 10;

    const isAdmin = dashboard.dataset.isAdmin === 'true';

    const currentUserEmail = (
        dashboard.dataset.userEmail || ''
    ).trim().toLowerCase();

    let currentPage = 1;
    let totalPages = 1;
    let isLoading = false;
    let isSaving = false;
    let editingBookingId = null;

    const bookingsById = new Map();

    // Normalizes email addresses before comparing ownership.
    const normalizeEmail = (email) => (
        typeof email === 'string'
            ? email.trim().toLowerCase()
            : ''
    );

    // Determines whether the signed-in user can manage a booking.
    const canManageBooking = (booking) => {
        if (!booking) {
            return false;
        }

        if (isAdmin) {
            return true;
        }

        if (
            !currentUserEmail
            || !Array.isArray(booking.passengers)
        ) {
            return false;
        }

        return booking.passengers.some((passenger) => (
            normalizeEmail(passenger?.email) === currentUserEmail
        ));
    };

    // Checks whether any server-side filter is currently selected.
    const hasActiveFilters = () => (
        Boolean(ticketClassFilter?.value)
        || Boolean(startDateFilter?.value)
        || Boolean(endDateFilter?.value)
    );

    // Disables filter controls while bookings are loading.
    const setFiltersDisabled = (disabled) => {
        if (ticketClassFilter) {
            ticketClassFilter.disabled = disabled;
        }

        if (startDateFilter) {
            startDateFilter.disabled = disabled;
        }

        if (endDateFilter) {
            endDateFilter.disabled = disabled;
        }

        if (clearFiltersButton) {
            clearFiltersButton.disabled = disabled;
        }
    };

    // Updates pagination without hiding it when there is only one page.
    const updatePagination = () => {
        paginationEl.hidden = false;

        pageIndicator.textContent = `Page ${currentPage} of ${totalPages}`;

        previousButton.disabled = isLoading || currentPage <= 1;
        nextButton.disabled = isLoading || currentPage >= totalPages;
    };

    // Searches the bookings currently displayed on this page.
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

        noResultsEl.hidden = rows.length === 0 || visibleRows > 0;
        tableEl.hidden = rows.length === 0 || visibleRows === 0;
    };

    // Safely reads API JSON responses.
    const readApiResponse = async (response) => {
        let payload = {};

        try {
            payload = await response.json();
        } catch {
            payload = {};
        }

        if (!response.ok) {
            throw new Error(
                payload.error
                || payload.message
                || `Request failed (${response.status}).`
            );
        }

        return payload;
    };

    // Loads available ticket classes from the API.
    const loadTicketClasses = async () => {
        if (!ticketClassFilter) {
            return;
        }

        try {
            const response = await fetch('/api/ticket-classes', {
                headers: {
                    Accept: 'application/json'
                }
            });

            const payload = await readApiResponse(response);

            const ticketClasses = Array.isArray(payload)
                ? payload
                : payload.ticketClasses
                    || payload.classes
                    || payload.data
                    || [];

            if (!Array.isArray(ticketClasses)) {
                throw new Error('The ticket-class response is invalid.');
            }

            const fragment = document.createDocumentFragment();

            ticketClasses.forEach((ticketClass) => {
                const classValue = typeof ticketClass === 'string'
                    ? ticketClass
                    : ticketClass.class
                        || ticketClass.ticketClass
                        || ticketClass.name;

                const classLabel = typeof ticketClass === 'string'
                    ? ticketClass
                    : ticketClass.name
                        || ticketClass.class
                        || ticketClass.ticketClass;

                if (!classValue) {
                    return;
                }

                const option = document.createElement('option');

                option.value = classValue;
                option.textContent = classLabel;

                fragment.append(option);
            });

            const firstOption = ticketClassFilter.options[0];

            if (firstOption) {
                ticketClassFilter.replaceChildren(
                    firstOption,
                    fragment
                );
            } else {
                const allOption = document.createElement('option');

                allOption.value = '';
                allOption.textContent = 'All ticket classes';

                ticketClassFilter.replaceChildren(
                    allOption,
                    fragment
                );
            }
        } catch (error) {
            console.error('Unable to load ticket classes:', error);
        }
    };

    // Displays an error inside the edit form.
    const showFormError = (message) => {
        if (!formErrorEl) {
            return;
        }

        formErrorEl.textContent = message;
        formErrorEl.hidden = false;
    };

    // Clears the edit form error.
    const clearFormError = () => {
        if (!formErrorEl) {
            return;
        }

        formErrorEl.textContent = '';
        formErrorEl.hidden = true;
    };

    // Creates the passenger input fields safely.
    const createPassengerRow = (passenger = {}) => {
        const row = document.createElement('fieldset');
        row.className = 'booking-passenger-row';

        const heading = document.createElement('legend');
        heading.textContent = 'Passenger';
        row.append(heading);

        const fields = [
            {
                name: 'firstName',
                label: 'First Name',
                value: passenger.firstName || '',
                type: 'text'
            },
            {
                name: 'lastName',
                label: 'Last Name',
                value: passenger.lastName || '',
                type: 'text'
            },
            {
                name: 'email',
                label: 'Email Address',
                value: passenger.email || '',
                type: 'email'
            },
            {
                name: 'phone',
                label: 'Phone Number',
                value: passenger.phone || '',
                type: 'tel'
            }
        ];

        const grid = document.createElement('div');
        grid.className = 'booking-passenger-grid';

        fields.forEach((field) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'booking-form-field';

            const label = document.createElement('label');
            label.textContent = field.label;

            const input = document.createElement('input');
            input.type = field.type;
            input.name = field.name;
            input.value = field.value;
            input.required = true;
            input.autocomplete = 'off';

            const inputId = [
                'passenger',
                field.name,
                Date.now(),
                Math.random().toString(36).slice(2)
            ].join('-');

            label.htmlFor = inputId;
            input.id = inputId;

            wrapper.append(label, input);
            grid.append(wrapper);
        });

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'booking-remove-passenger';
        removeButton.textContent = 'Remove Passenger';
        removeButton.setAttribute(
            'aria-label',
            'Remove this passenger'
        );

        removeButton.addEventListener('click', () => {
            const passengerRows = passengerEditor.querySelectorAll(
                '.booking-passenger-row'
            );

            if (passengerRows.length <= 1) {
                showFormError(
                    'A booking must contain at least one passenger.'
                );
                return;
            }

            row.remove();
            updatePassengerControls();
            clearFormError();
        });

        row.append(grid, removeButton);

        return row;
    };

    // Updates passenger controls based on the number of passengers.
    const updatePassengerControls = () => {
        if (!passengerEditor || !addPassengerButton) {
            return;
        }

        const rows = passengerEditor.querySelectorAll(
            '.booking-passenger-row'
        );

        addPassengerButton.disabled = rows.length >= 8;

        rows.forEach((row) => {
            const removeButton = row.querySelector(
                '.booking-remove-passenger'
            );

            if (removeButton) {
                removeButton.disabled = rows.length <= 1;
            }
        });
    };

    // Adds a passenger to the edit form.
    const addPassenger = (passenger = {}) => {
        if (!passengerEditor) {
            return;
        }

        const currentCount = passengerEditor.querySelectorAll(
            '.booking-passenger-row'
        ).length;

        if (currentCount >= 8) {
            showFormError(
                'A booking cannot contain more than 8 passengers.'
            );
            return;
        }

        passengerEditor.append(createPassengerRow(passenger));

        updatePassengerControls();
        clearFormError();
    };

    // Creates the passenger data submitted to the API.
    const collectPassengers = () => {
        if (!passengerEditor) {
            return [];
        }

        const rows = passengerEditor.querySelectorAll(
            '.booking-passenger-row'
        );

        return Array.from(rows).map((row) => ({
            firstName: row.querySelector('[name="firstName"]').value.trim(),
            lastName: row.querySelector('[name="lastName"]').value.trim(),
            email: row.querySelector('[name="email"]').value.trim(),
            phone: row.querySelector('[name="phone"]').value.trim()
        }));
    };

    // Opens the edit dialog for a booking the user is allowed to manage.
    const openEditDialog = (booking) => {
        if (
            !canManageBooking(booking)
            || !editModal || !editForm || !editReference
            || !editSchedule || !editTrip || !editTicket
            || !editDay || !passengerEditor
        ) {
            return;
        }

        editingBookingId = booking.id;

        editReference.textContent = booking.id;
        editSchedule.value = booking.scheduleId ?? '';
        editTrip.value = booking.tripId ?? '';
        editTicket.value = booking.ticketClass ?? '';
        editDay.value = String(booking.selectedDay || '').slice(0, 10);

        passengerEditor.replaceChildren();

        const passengers = Array.isArray(booking.passengers)
            ? booking.passengers
            : [];

        passengers.forEach((passenger) => {
            addPassenger(passenger);
        });

        if (passengers.length === 0) {
            addPassenger();
        }

        clearFormError();

        editModal.hidden = false;
        document.body.classList.add('booking-modal-open');

        editSchedule.focus();
    };

    // Closes the edit dialog.
    const closeEditDialog = () => {
        if (isSaving || !editModal || !editForm) {
            return;
        }

        editModal.hidden = true;
        document.body.classList.remove('booking-modal-open');

        editingBookingId = null;

        editForm.reset();
        passengerEditor?.replaceChildren();
        clearFormError();
    };

    // Creates the booking table rows.
    const displayBookings = (bookings) => {
        const fragment = document.createDocumentFragment();

        bookingsById.clear();

        if (actionsHeading) {
            actionsHeading.hidden = false;
        }

        bookings.forEach((booking) => {
            const row = templateEl.content.cloneNode(true);
            const tableRow = row.querySelector('tr');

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

            const actionCell = row.querySelector(
                '.booking-actions-cell'
            );

            // Only administrators and existing passengers see the controls.
            const canManage = canManageBooking(booking);

            if (actionCell) {
                actionCell.hidden = !canManage;
            }

            tableRow.dataset.bookingId = String(booking.id);

            bookingsById.set(String(booking.id), booking);

            const searchText = [
                booking.id,
                booking.tripId,
                booking.scheduleId,
                booking.ticketClass,
                booking.selectedDay,
                ...(booking.passengers || []).flatMap((passenger) => [
                    passenger.firstName,
                    passenger.lastName,
                    passenger.email,
                    passenger.phone
                ])
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            tableRow.dataset.search = searchText;

            fragment.append(row);
        });

        listEl.replaceChildren(fragment);
    };

    // Loads bookings for the requested page using the selected filters.
    const loadBookings = async (page = currentPage) => {
        if (isLoading) {
            return;
        }

        isLoading = true;

        loadingEl.hidden = false;
        errorEl.hidden = true;
        emptyEl.hidden = true;

        if (filterEmptyEl) {
            filterEmptyEl.hidden = true;
        }

        noResultsEl.hidden = true;
        tableEl.hidden = true;
        updatedEl.hidden = true;

        refreshButton.disabled = true;

        setFiltersDisabled(true);
        updatePagination();

        try {
            const params = new URLSearchParams({
                page: String(page),
                limit: String(pageSize)
            });

            if (ticketClassFilter?.value) {
                params.set('ticketClass', ticketClassFilter.value);
            }

            if (startDateFilter?.value) {
                params.set('startDate', startDateFilter.value);
            }

            if (endDateFilter?.value) {
                params.set('endDate', endDateFilter.value);
            }

            const response = await fetch(`/api/bookings?${params}`, {
                headers: {
                    Accept: 'application/json'
                }
            });

            const payload = await readApiResponse(response);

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

            if (currentPage > totalPages) {
                isLoading = false;
                await loadBookings(totalPages);
                return;
            }

            countEl.textContent = total;

            const totalPassengers = bookings.reduce(
                (pageTotal, booking) => (
                    pageTotal + (booking.passengers?.length || 0)
                ),
                0
            );

            passengersCountEl.textContent = totalPassengers;

            displayBookings(bookings);

            if (bookings.length === 0) {
                tableEl.hidden = true;

                if (hasActiveFilters() && filterEmptyEl) {
                    filterEmptyEl.hidden = false;
                } else {
                    emptyEl.hidden = false;
                }
            } else {
                emptyEl.hidden = true;

                if (filterEmptyEl) {
                    filterEmptyEl.hidden = true;
                }

                tableEl.hidden = false;
                filterBookings();
            }

            updatedEl.textContent =
                `Last updated: ${new Date().toLocaleString()}`;

            updatedEl.hidden = false;
        } catch (error) {
            console.error('Unable to load bookings:', error);

            errorMessageEl.textContent = error.message;
            errorEl.hidden = false;
        } finally {
            isLoading = false;

            loadingEl.hidden = true;
            refreshButton.disabled = false;

            setFiltersDisabled(false);
            updatePagination();
        }
    };

    // Handles booking edits and deletions for authorized users.
    listEl.addEventListener('click', async (event) => {
        const actionButton = event.target.closest('[data-action]');

        if (!actionButton) {
            return;
        }

        const row = actionButton.closest('tr');
        const bookingId = row?.dataset.bookingId;

        if (!bookingId) {
            return;
        }

        const booking = bookingsById.get(String(bookingId));

        if (!booking || !canManageBooking(booking)) {
            window.alert(
                'You are not allowed to manage this booking.'
            );
            return;
        }

        if (actionButton.dataset.action === 'edit') {
            openEditDialog(booking);
            return;
        }

        if (actionButton.dataset.action === 'delete') {
            const confirmed = window.confirm(
                `Are you sure you want to delete booking ${bookingId}? This action cannot be undone.`
            );

            if (!confirmed) {
                return;
            }

            actionButton.disabled = true;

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

                const payload = await readApiResponse(response);

                window.alert(
                    payload.message || 'Booking deleted successfully.'
                );

                await loadBookings(currentPage);
            } catch (error) {
                console.error('Unable to delete booking:', error);

                window.alert(error.message);
                actionButton.disabled = false;
            }
        }
    });

    // Attaches edit-form behavior when the form exists.
    if (
        editForm && editModal && editReference && editSchedule
        && editTrip && editTicket && editDay && passengerEditor
        && addPassengerButton && editSaveButton
        && editCloseButton && editCancelButton
    ) {
        editForm.addEventListener('submit', async (event) => {
            event.preventDefault();

            if (!editingBookingId || isSaving) {
                return;
            }

            const booking = bookingsById.get(String(editingBookingId));

            if (!booking || !canManageBooking(booking)) {
                showFormError(
                    'You are not allowed to update this booking.'
                );
                return;
            }

            clearFormError();

            const passengers = collectPassengers();

            if (passengers.length < 1 || passengers.length > 8) {
                showFormError(
                    'A booking must contain between 1 and 8 passengers.'
                );
                return;
            }

            const bookingData = {
                scheduleId: Number(editSchedule.value),
                tripId: editTrip.value.trim(),
                ticketClass: editTicket.value.trim(),
                selectedDay: editDay.value,
                passengers
            };

            if (
                !Number.isSafeInteger(bookingData.scheduleId)
                || bookingData.scheduleId <= 0
            ) {
                showFormError('Please enter a valid schedule ID.');
                return;
            }

            if (!bookingData.tripId || !bookingData.ticketClass) {
                showFormError(
                    'Please provide a valid trip ID and ticket class.'
                );
                return;
            }

            isSaving = true;
            editSaveButton.disabled = true;
            editSaveButton.textContent = 'Saving...';

            try {
                const response = await fetch(
                    `/api/bookings/${encodeURIComponent(editingBookingId)}`,
                    {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                            Accept: 'application/json'
                        },
                        body: JSON.stringify(bookingData)
                    }
                );

                const payload = await readApiResponse(response);

                window.alert(
                    payload.message || 'Booking updated successfully.'
                );

                editModal.hidden = true;
                document.body.classList.remove('booking-modal-open');
                editingBookingId = null;

                await loadBookings(currentPage);
            } catch (error) {
                console.error('Unable to update booking:', error);

                showFormError(error.message);
            } finally {
                isSaving = false;
                editSaveButton.disabled = false;
                editSaveButton.textContent = 'Save Changes';
            }
        });

        addPassengerButton.addEventListener('click', () => {
            addPassenger();
        });

        editCloseButton.addEventListener('click', closeEditDialog);
        editCancelButton.addEventListener('click', closeEditDialog);

        editModal.addEventListener('click', (event) => {
            if (event.target === editModal) {
                closeEditDialog();
            }
        });

        document.addEventListener('keydown', (event) => {
            if (
                event.key === 'Escape'
                && !editModal.hidden
                && !isSaving
            ) {
                closeEditDialog();
            }
        });
    }

    refreshButton.addEventListener('click', () => {
        loadBookings(currentPage);
    });

    retryButton.addEventListener('click', () => {
        loadBookings(currentPage);
    });

    searchInput.addEventListener('input', filterBookings);

    if (ticketClassFilter) {
        ticketClassFilter.addEventListener('change', () => {
            loadBookings(1);
        });
    }

    if (startDateFilter) {
        startDateFilter.addEventListener('change', () => {
            loadBookings(1);
        });
    }

    if (endDateFilter) {
        endDateFilter.addEventListener('change', () => {
            loadBookings(1);
        });
    }

    if (clearFiltersButton) {
        clearFiltersButton.addEventListener('click', () => {
            if (ticketClassFilter) {
                ticketClassFilter.value = '';
            }

            if (startDateFilter) {
                startDateFilter.value = '';
            }

            if (endDateFilter) {
                endDateFilter.value = '';
            }

            loadBookings(1);
        });
    }

    previousButton.addEventListener('click', () => {
        if (currentPage > 1 && !isLoading) {
            loadBookings(currentPage - 1);
        }
    });

    nextButton.addEventListener('click', () => {
        if (currentPage < totalPages && !isLoading) {
            loadBookings(currentPage + 1);
        }
    });

    paginationEl.hidden = false;
    updatePagination();

    const initializeDashboard = async () => {
        await loadTicketClasses();
        await loadBookings(1);
    };

    initializeDashboard();
});
