document.addEventListener('DOMContentLoaded', () => {
    const stockListDiv = document.getElementById('stockList');
    const newItemBtn = document.getElementById('newItemBtn');
    const addItemModal = document.getElementById('addItemModal');
    const addItemFormModal = document.getElementById('addItemFormModal');
    const itemNameModalInput = document.getElementById('itemNameModal');
    const piecesPerBoxModalInput = document.getElementById('piecesPerBoxModal');
    const initialBoxesModalInput = document.getElementById('initialBoxesModal');
    const cancelAddItemModalBtn = document.getElementById('cancelAddItemModalBtn');
    const usageSheetDiv = document.getElementById('usageSheet');
    const saveUsageBtn = document.getElementById('saveUsageBtn');
    const searchBar = document.getElementById('searchBar');
    const autocompleteSuggestionsDiv = document.getElementById('autocompleteSuggestions');
    const clearSearchBtn = document.getElementById('clearSearchBtn');
    const exportPdfBtn = document.getElementById('exportPdfBtn');
    const exportCsvBtn = document.getElementById('exportCsvBtn');

    const navStocks = document.getElementById('navStocks');
    const navMovements = document.getElementById('navMovements');
    const navAddSheet = document.getElementById('navAddSheet');

    const stocksPage = document.getElementById('stocksPage');
    const movementsPage = document.getElementById('movementsPage');
    const addSheetPage = document.getElementById('addSheetPage');
    const movementsListDiv = document.getElementById('movementsList');

    const editUsageModal = document.getElementById('editUsageModal');
    const modalUsageItemsDiv = document.getElementById('modalUsageItems');
    const cancelEditBtn = document.getElementById('cancelEditBtn');
    const saveEditBtn = document.getElementById('saveEditBtn');

    const editItemModal = document.getElementById('editItemModal');
    const editItemForm = document.getElementById('editItemForm');
    const editItemNameInput = document.getElementById('editItemName');
    const editQuantityPerPackInput = document.getElementById('editPiecesPerBox');
    const editPacksToAddInput = document.getElementById('editPacksToAdd');
    const editUnitsToAddInput = document.getElementById('editUnitsToAdd');
    const cancelEditItemBtn = document.getElementById('cancelEditItemBtn');
    let currentEditItemId = null;

    let allItems = []; // Store all items for search and autocomplete
    let currentEditUsageId = null; // To store the ID of the usage entry being edited

    // Function to show a specific page and hide others
    function showPage(pageId) {
        const pages = [stocksPage, movementsPage, addSheetPage];
        pages.forEach(page => {
            if (page.id === pageId) {
                page.classList.remove('hidden');
            } else {
                page.classList.add('hidden');
            }
        });

        // Update active navigation link styling
        const navLinks = [navStocks, navMovements, navAddSheet];
        navLinks.forEach(link => {
            if (link.id === `nav${pageId.charAt(0).toUpperCase() + pageId.slice(1).replace('Page', '')}`) {
                link.classList.add('text-blue-200');
                link.classList.remove('text-white');
            } else {
                link.classList.add('text-white');
                link.classList.remove('text-blue-200');
            }
        });
    }

    // Event listeners for navigation
    navStocks.addEventListener('click', (e) => {
        e.preventDefault();
        showPage('stocksPage');
        fetchStockItems(); // Refresh stock data when navigating to stocks page
    });

    navMovements.addEventListener('click', (e) => {
        e.preventDefault();
        showPage('movementsPage');
        fetchUsageHistory(); // Fetch usage history when navigating to movements page
    });

    navAddSheet.addEventListener('click', (e) => {
        e.preventDefault();
        showPage('addSheetPage');
        fetchStockItems(); // Refresh items for usage sheet when navigating
    });

    // Function to fetch and display stock items
    async function fetchStockItems() {
        stockListDiv.innerHTML = '<p class="text-gray-500">Loading stock data...</p>';
        usageSheetDiv.innerHTML = '<p class="text-gray-500">Loading usage sheet...</p>';
        try {
            const response = await fetch('/api/inventory_items');
            allItems = await response.json(); // Store all items

            renderStockList(allItems);
            renderUsageSheet(allItems);

        } catch (error) {
            console.error('Error fetching stock items:', error);
            stockListDiv.innerHTML = '<p class="text-red-500">Failed to load stock data.</p>';
            usageSheetDiv.innerHTML = '<p class="text-red-500">Failed to load usage sheet.</p>';
        }
    }

    // Render the current stock list
    function renderStockList(itemsToRender) {
        stockListDiv.innerHTML = ''; // Clear previous content
        const searchTerm = searchBar.value.toLowerCase();
        const filteredItems = itemsToRender.filter(item =>
            item.name.toLowerCase().includes(searchTerm)
        );

        if (filteredItems.length === 0) {
            stockListDiv.innerHTML = '<p class="text-gray-500">No items found matching your search.</p>';
            return;
        }

        filteredItems.forEach(item => {
            const totalUnits = item.packs * item.quantity_per_pack + item.units;
            const currentPacks = Math.floor(totalUnits / item.quantity_per_pack);
            const remainingUnits = totalUnits % item.quantity_per_pack;

            const itemDiv = document.createElement('div');
            itemDiv.className = 'bg-gray-50 p-4 rounded-md shadow-sm flex flex-col md:flex-row justify-between items-center';
            itemDiv.innerHTML = `
                <div class="flex-grow mb-4 md:mb-0">
                    <h3 class="text-lg font-semibold text-gray-800">${item.name}<small class="text-gray-400 ml-3"> <em> In Pack : ${item.quantity_per_pack} </em></small></h3>
                    
                    <p class="text-gray-700">Current Stock: <span class="font-bold">${currentPacks} packs, ${totalUnits} units</span></p>
                </div>
                <div class="flex items-center space-x-2">
                    <button data-item-id="${item.id}"
                            class="edit-item-btn bg-transparent border border-yellow-500 text-yellow-500 p-2 rounded-md hover:bg-yellow-500 hover:text-white focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:ring-opacity-50">
                        Edit
                    </button>
                    <button data-item-id="${item.id}"
                            class="delete-item-btn bg-transparent border border-red-500 text-red-500 p-2 rounded-md hover:bg-red-500 hover:text-white focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-opacity-50">
                        Delete
                    </button>
                </div>
            `;
            stockListDiv.appendChild(itemDiv);
        });

        // Add event listeners for edit item buttons
        stockListDiv.querySelectorAll('.edit-item-btn').forEach(button => {
            button.addEventListener('click', (e) => {
                const itemId = e.target.dataset.itemId;
                const item = allItems.find(i => i.id == itemId);
                openEditItemModal(item);
            });
        });

        // Add event listeners for delete item buttons
        stockListDiv.querySelectorAll('.delete-item-btn').forEach(button => {
            button.addEventListener('click', async (e) => {
                const itemId = e.target.dataset.itemId;
                if (confirm('Are you sure you want to delete this item? This will also remove all associated stock and usage history.')) {
                    try {
                        const response = await fetch(`/api/inventory_items/${itemId}`, {
                            method: 'DELETE'
                        });
                        if (response.ok) {
                            fetchStockItems(); // Refresh the list
                        } else {
                            const errorData = await response.json();
                            alert(`Failed to delete item: ${errorData.error}`);
                        }
                    } catch (error) {
                        console.error('Error deleting item:', error);
                        alert('An error occurred while deleting the item.');
                    }
                }
            });
        });
    }

    // Render the daily usage sheet
    function renderUsageSheet(items) {
        usageSheetDiv.innerHTML = ''; // Clear previous content
        if (items.length === 0) {
            usageSheetDiv.innerHTML = '<p class="text-gray-500">No items to track usage for. Add some above!</p>';
            saveUsageBtn.disabled = true;
            return;
        }
        saveUsageBtn.disabled = false;

        items.forEach(item => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'bg-gray-50 p-4 rounded-md shadow-sm flex justify-between items-center';
            itemDiv.innerHTML = `
                <label for="usage-${item.id}" class="text-lg font-medium text-gray-800">${item.name}</label>
                <input type="number" id="usage-${item.id}" placeholder="Units Used" min="0" value="0"
                       data-item-id="${item.id}"
                       class="usage-input p-2 border border-gray-300 rounded-md w-32 text-right focus:outline-none focus:ring-1 focus:ring-purple-400">
            `;
            usageSheetDiv.appendChild(itemDiv);
        });
    }

    // Open Add Item Modal
    newItemBtn.addEventListener('click', () => {
        addItemModal.classList.remove('hidden');
    });

    // Close Add Item Modal
    cancelAddItemModalBtn.addEventListener('click', () => {
        addItemModal.classList.add('hidden');
        addItemFormModal.reset(); // Clear form fields on cancel
    });

    // Handle Add New Item form submission from modal
    addItemFormModal.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = itemNameModalInput.value.trim();
        const quantityPerPack = parseInt(piecesPerBoxModalInput.value);
        const initialBoxes = parseInt(initialBoxesModalInput.value);

        if (!name || isNaN(quantityPerPack) || quantityPerPack <= 0) {
            alert('Please enter a valid inventory item name and quantity per pack (must be a positive number).');
            return;
        }

        try {
            const response = await fetch('/api/inventory_items', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, quantity_per_pack: quantityPerPack })
            });
            if (response.ok) {
                itemNameModalInput.value = ''; // Clear form
                piecesPerBoxModalInput.value = '10'; // Reset to default
                initialBoxesModalInput.value = '0'; // Reset to default
                addItemModal.classList.add('hidden'); // Close modal
                fetchStockItems(); // Refresh the list
            } else {
                const errorData = await response.json();
                alert(`Failed to add inventory item: ${errorData.error}`);
            }
        } catch (error) {
            console.error('Error adding inventory item:', error);
            alert('An error occurred while adding the inventory item.');
        }
    });

    // Handle Save Daily Usage button click
    saveUsageBtn.addEventListener('click', async () => {
        const usageData = [];
        usageSheetDiv.querySelectorAll('.usage-input').forEach(input => {
            const inventoryItemId = input.dataset.itemId;
            const usedUnits = parseInt(input.value);
            if (!isNaN(usedUnits) && usedUnits > 0) {
                usageData.push({ inventory_item_id: inventoryItemId, used_units: usedUnits });
            }
        });

        if (usageData.length === 0) {
            alert('No usage entered. Please enter units used for at least one inventory item.');
            return;
        }

        const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format

        try {
            const response = await fetch('/api/usage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usage_data: usageData, usage_date: today })
            });
            if (response.ok) {
                alert('Daily usage saved and stock updated successfully!');
                fetchStockItems(); // Refresh the list
            } else {
                const errorData = await response.json();
                alert(`Failed to save usage: ${errorData.error}`);
            }
        } catch (error) {
            console.error('Error saving daily usage:', error);
            alert('An error occurred while saving daily usage.');
        }
    });

    // Autocomplete and Search functionality
    searchBar.addEventListener('input', () => {
        const searchTerm = searchBar.value.toLowerCase();
        autocompleteSuggestionsDiv.innerHTML = ''; // Clear previous suggestions

        if (searchTerm.length > 0) {
            clearSearchBtn.classList.remove('hidden');
        } else {
            clearSearchBtn.classList.add('hidden');
        }

        if (searchTerm.length > 0) {
            const filteredSuggestions = allItems.filter(item =>
                item.name.toLowerCase().includes(searchTerm)
            );

            filteredSuggestions.forEach(item => {
                const suggestionItem = document.createElement('div');
                suggestionItem.className = 'p-2 cursor-pointer hover:bg-gray-200 border-b border-gray-100 bg-white';
                suggestionItem.textContent = item.name;
                suggestionItem.addEventListener('click', () => {
                    searchBar.value = item.name;
                    autocompleteSuggestionsDiv.innerHTML = ''; // Clear suggestions
                    renderStockList(allItems); // Re-render with filtered results
                });
                autocompleteSuggestionsDiv.appendChild(suggestionItem);
            });
        }
        renderStockList(allItems); // Always re-render the stock list based on current search input
    });

    // Clear search bar functionality
    clearSearchBtn.addEventListener('click', () => {
        searchBar.value = '';
        clearSearchBtn.classList.add('hidden');
        autocompleteSuggestionsDiv.innerHTML = '';
        renderStockList(allItems); // Re-render with all items
    });

    // Clear search bar functionality
    clearSearchBtn.addEventListener('click', () => {
        searchBar.value = '';
        clearSearchBtn.classList.add('hidden');
        autocompleteSuggestionsDiv.innerHTML = '';
        renderStockList(allItems); // Re-render with all items
    });

    // Clear suggestions when clicking outside
    document.addEventListener('click', (e) => {
        if (!autocompleteSuggestionsDiv.contains(e.target) && e.target !== searchBar) {
            autocompleteSuggestionsDiv.innerHTML = '';
        }
    });

    // Function to fetch and display usage history
    async function fetchUsageHistory() {
        movementsListDiv.innerHTML = '<p class="text-gray-500">Loading usage history...</p>';
        try {
            const response = await fetch('/api/usage/history');
            const usageHistory = await response.json();
            renderUsageHistory(usageHistory);
        } catch (error) {
            console.error('Error fetching usage history:', error);
            movementsListDiv.innerHTML = '<p class="text-red-500">Failed to load usage history.</p>';
        }
    }

    // Render usage history
    function renderUsageHistory(usageHistory) {
        movementsListDiv.innerHTML = '';
        if (usageHistory.length === 0) {
            movementsListDiv.innerHTML = '<p class="text-gray-500">No usage history recorded yet.</p>';
            return;
        }

        // Group usage by date
        const groupedUsage = usageHistory.reduce((acc, entry) => {
            const date = entry.usage_date;
            if (!acc[date]) {
                acc[date] = [];
            }
            acc[date].push(entry);
            return acc;
        }, {});

        for (const date in groupedUsage) {
            const dateDiv = document.createElement('div');
            dateDiv.className = 'bg-gray-50 p-4 rounded-md shadow-sm mb-4';
            dateDiv.innerHTML = `
                <h3 class="text-xl font-semibold text-gray-800 mb-2">Usage on ${date}</h3>
                <ul class="list-disc pl-5 mb-4">
                    ${groupedUsage[date].map(entry => `
                        <li>${entry.item_name}: ${entry.used_units} units</li>
                    `).join('')}
                </ul>
                <button data-usage-date="${date}"
                        class="edit-usage-btn bg-purple-600 text-white p-2 rounded-md hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-opacity-50">
                    Edit
                </button>
            `;
            movementsListDiv.appendChild(dateDiv);
        }

        // Add event listeners for edit usage buttons
        movementsListDiv.querySelectorAll('.edit-usage-btn').forEach(button => {
            button.addEventListener('click', async (e) => {
                const usageDate = e.target.dataset.usageDate;
                await openEditUsageModal(usageDate);
            });
        });
    }

    // Open Edit Usage Modal
    async function openEditUsageModal(usageDate) {
        modalUsageItemsDiv.innerHTML = '<p class="text-gray-500">Loading usage details...</p>';
        editUsageModal.classList.remove('hidden');
        currentEditUsageId = usageDate; // Store the date for saving

        try {
            const response = await fetch(`/api/usage/history/${usageDate}`);
            const usageDetails = await response.json();

            modalUsageItemsDiv.innerHTML = '';
            if (usageDetails.length === 0) {
                modalUsageItemsDiv.innerHTML = '<p class="text-gray-500">No usage details for this date.</p>';
                return;
            }

            usageDetails.forEach(entry => {
                const itemDiv = document.createElement('div');
                itemDiv.className = 'flex justify-between items-center';
                itemDiv.innerHTML = `
                    <label for="modal-usage-${entry.inventory_item_id}" class="text-gray-700">${entry.item_name}</label>
                    <input type="number" id="modal-usage-${entry.inventory_item_id}" value="${entry.used_units}" min="0"
                           data-item-id="${entry.inventory_item_id}"
                           class="modal-usage-input p-2 border border-gray-300 rounded-md w-24 text-right">
                `;
                modalUsageItemsDiv.appendChild(itemDiv);
            });
        } catch (error) {
            console.error('Error fetching usage details for modal:', error);
            modalUsageItemsDiv.innerHTML = '<p class="text-red-500">Failed to load usage details.</p>';
        }
    }

    // Close Edit Usage Modal
    cancelEditBtn.addEventListener('click', () => {
        editUsageModal.classList.add('hidden');
        currentEditUsageId = null;
    });

    // Save Edited Usage
    saveEditBtn.addEventListener('click', async () => {
        const updatedUsageData = [];
        modalUsageItemsDiv.querySelectorAll('.modal-usage-input').forEach(input => {
            const inventoryItemId = input.dataset.itemId;
            const usedUnits = parseInt(input.value);
            if (!isNaN(usedUnits) && usedUnits >= 0) {
                updatedUsageData.push({ inventory_item_id: inventoryItemId, used_units: usedUnits });
            }
        });

        if (updatedUsageData.length === 0) {
            alert('No valid usage entered for update.');
            return;
        }

        try {
            const response = await fetch(`/api/usage/history/${currentEditUsageId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usage_data: updatedUsageData })
            });

            if (response.ok) {
                alert('Usage updated successfully!');
                editUsageModal.classList.add('hidden');
                fetchUsageHistory(); // Refresh usage history
                fetchStockItems(); // Refresh stock as well, as usage affects stock
            } else {
                const errorData = await response.json();
                alert(`Failed to update usage: ${errorData.error}`);
            }
        } catch (error) {
            console.error('Error saving edited usage:', error);
            alert('An error occurred while saving changes.');
        }
    });

    function openEditItemModal(item) {
        currentEditItemId = item.id;
        editItemNameInput.value = item.name;
        editQuantityPerPackInput.value = item.quantity_per_pack;
        editPacksToAddInput.value = 0;
        editUnitsToAddInput.value = 0; // Initialize new units field
        editItemModal.classList.remove('hidden');
    }

    function closeEditItemModal() {
        editItemModal.classList.add('hidden');
        currentEditItemId = null;
    }

    cancelEditItemBtn.addEventListener('click', closeEditItemModal);

    editItemForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = editItemNameInput.value.trim();
        const quantity_per_pack = parseInt(editQuantityPerPackInput.value);
        const packs_to_add = parseInt(editPacksToAddInput.value);
        const units_to_add = parseInt(editUnitsToAddInput.value); // Get new units value
        const updateMode = document.querySelector('input[name="updateMode"]:checked').value;

        if (!name || isNaN(quantity_per_pack) || quantity_per_pack <= 0 || isNaN(packs_to_add) || isNaN(units_to_add)) {
            alert('Please enter valid values for all fields.');
            return;
        }

        try {
            const response = await fetch(`/api/inventory_items/${currentEditItemId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, quantity_per_pack, packs_to_add, units_to_add, updateMode })
            });

            if (response.ok) {
                closeEditItemModal();
                fetchStockItems();
            } else {
                const errorData = await response.json();
                alert(`Failed to update inventory item: ${errorData.error}`);
            }
        } catch (error) {
            console.error('Error updating inventory item:', error);
            alert('An error occurred while updating the inventory item.');
        }
    });

    // Event listeners for export buttons
    exportPdfBtn.addEventListener('click', () => {
        window.open('/api/inventory_items/pdf', '_blank');
    });

    exportCsvBtn.addEventListener('click', () => {
        window.open('/api/inventory_items/csv', '_blank');
    });

    // Initial page load: show stocks page
    showPage('stocksPage');
    fetchStockItems();
});