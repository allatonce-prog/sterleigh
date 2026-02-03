// Collectibles Management
const collectiblesPaginator = new PaginationManager(5);

let currentCollectiblesFilter = 'all';
let currentCollectiblesSearch = '';

// Load collectibles
async function loadCollectibles() {
    setupCollectiblesFilters(); // Ensure filters are active

    const listContainer = document.getElementById('collectiblesList');
    if (!listContainer) return;

    listContainer.innerHTML = '<div class="table-empty">Loading collectibles...</div>';

    try {
        const user = auth.getCurrentUser();
        const allCollectibles = await db.getAll('collectibles');
        let storeCollectibles = allCollectibles.filter(c => c.storeId === user.storeId);

        // Apply Search
        if (currentCollectiblesSearch) {
            const query = currentCollectiblesSearch.toLowerCase();
            storeCollectibles = storeCollectibles.filter(c =>
                (c.customerName && c.customerName.toLowerCase().includes(query))
            );
        }

        // Apply Date Filter
        storeCollectibles = filterCollectiblesByDate(storeCollectibles, currentCollectiblesFilter);

        // Sort by date (newest first)
        const sortedCollectibles = storeCollectibles.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        // Update stats
        updateCollectibleStats(sortedCollectibles);

        if (sortedCollectibles.length === 0) {
            listContainer.innerHTML = '<div class="table-empty">No collectibles found</div>';
            const container = document.getElementById('collectiblesPaginationContainer');
            if (container) container.innerHTML = '';
            return;
        }

        // Pagination
        const paginated = collectiblesPaginator.paginate(sortedCollectibles);
        const displayCollectibles = paginated.data;

        listContainer.innerHTML = displayCollectibles.map(c => {
            const balance = c.totalAmount - (c.paidAmount || 0);
            const statusClass = c.status === 'paid' ? 'badge-success' : (c.paidAmount > 0 ? 'badge-warning' : 'badge-danger');
            const statusText = c.status === 'paid' ? 'Paid' : (c.paidAmount > 0 ? 'Partial' : 'Unpaid');
            const dateStr = new Date(c.createdAt).toLocaleDateString();

            return `
                <div class="collectible-card" onclick="viewCollectibleDetails('${c.id}')">
                    <div class="collectible-header">
                        <div class="collectible-customer">${escapeHtml(c.customerName)}</div>
                        <div class="collectible-date">${dateStr}</div>
                    </div>
                    <div class="collectible-body">
                         <div class="collectible-items" style="font-size: 0.8rem;">${c.items.length} items</div>
                    </div>
                    <div class="collectible-footer">
                         <div style="text-align: left;">
                            <div style="font-size: 0.75rem; color: var(--gray-500);">Total</div>
                            <div class="collectible-amount" style="font-size: 0.9rem;">${formatCurrency(c.totalAmount)}</div>
                        </div>
                        <div style="text-align: right;">
                             <div style="font-size: 0.75rem; color: var(--gray-500);">Balance</div>
                             <div class="collectible-balance" style="font-size: 0.9rem; color: ${balance > 0 ? 'var(--danger)' : 'var(--success)'};">${formatCurrency(balance)}</div>
                        </div>
                    </div>
                     <div style="margin-top: 0.5rem; text-align: right;">
                        <span class="badge ${statusClass}" style="font-size: 0.7rem; padding: 0.2rem 0.5rem;">${statusText}</span>
                    </div>
                </div>
            `;
        }).join('');

        // Render Pagination Controls
        let paginationContainer = document.getElementById('collectiblesPaginationContainer');
        // listContainer is the grid. We want controls below it.
        if (!paginationContainer && listContainer) {
            paginationContainer = document.createElement('div');
            paginationContainer.id = 'collectiblesPaginationContainer';
            // listContainer is inside a .table-container (based on admin.html structure)
            // But let's verify. Yes, line 457 of admin.html shows it's inside .table-container
            listContainer.closest('.table-container').appendChild(paginationContainer);
        }

        collectiblesPaginator.renderControls('collectiblesPaginationContainer', paginated.totalPages, (page) => {
            collectiblesPaginator.setPage(page);
            loadCollectibles();
        });

        setupCollectiblesFilters();

    } catch (error) {
        console.error('Error loading collectibles:', error);
        listContainer.innerHTML = `<div class="table-empty">Error loading data: ${error.message}</div>`;
    }
}

function updateCollectibleStats(collectibles) {
    const totalAmount = collectibles.reduce((sum, c) => sum + c.totalAmount, 0);
    const totalPaid = collectibles.reduce((sum, c) => sum + (c.paidAmount || 0), 0);
    const totalOutstanding = totalAmount - totalPaid;

    const outstandingEl = document.getElementById('totalOutstandingAmount');

    if (outstandingEl) outstandingEl.textContent = formatCurrency(totalOutstanding);
}

// Filter collectibles helper
function filterCollectiblesByDate(collectibles, filter) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);
    const yesterdayEnd = new Date(todayStart);
    const last7DaysStart = new Date(todayStart);
    last7DaysStart.setDate(last7DaysStart.getDate() - 7);
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    return collectibles.filter(c => {
        const date = new Date(c.createdAt);

        switch (filter) {
            case 'today':
                return date >= todayStart;
            case 'yesterday':
                return date >= yesterdayStart && date < yesterdayEnd;
            case 'last7days':
                return date >= last7DaysStart;
            case 'thisMonth':
                return date >= thisMonthStart;
            case 'recent':
                // For recent, let's limit to last 30 days or just return all logic-wise if undefined limit
                return true;
            case 'all':
            default:
                return true;
        }
    });
}

function setupCollectiblesFilters() {
    const searchInput = document.getElementById('collectiblesSearch');
    const filterSelect = document.getElementById('collectiblesFilter');

    if (searchInput) {
        // Remove old listeners to avoid duplicates if called multiple times (though simple assignment overwrites property listeners, addEventListener accumulates. Better to check or use a flag, but simple check here)
        // Actually best place to call this is once. But loadCollectibles might be called multiple times.
        // Let's attach only if not already attached? Or just attach once in main admin.js?
        // For self-contained file, let's just make sure we don't duplicate logic. 
        // We will replace the element to clear listeners or just use onchange property which is singular.

        searchInput.oninput = debounce((e) => {
            currentCollectiblesSearch = e.target.value.trim();
            loadCollectibles();
        }, 300);
    }

    if (filterSelect) {
        filterSelect.onchange = (e) => {
            currentCollectiblesFilter = e.target.value;
            loadCollectibles();
        };
        // Set initial value
        if (filterSelect.value !== currentCollectiblesFilter) {
            filterSelect.value = currentCollectiblesFilter;
        }
    }
}

// View Collectible Details
window.viewCollectibleDetails = async function (id) {
    try {
        const collectible = await db.get('collectibles', id);
        if (!collectible) {
            showToast('Collectible not found', 'error');
            return;
        }

        // Create modal content
        const modal = document.createElement('div');
        modal.className = 'modal active';
        modal.style.zIndex = '10000';

        const balance = collectible.totalAmount - (collectible.paidAmount || 0);
        const statusClass = collectible.status === 'paid' ? 'badge-success' : (collectible.paidAmount > 0 ? 'badge-warning' : 'badge-danger');
        const statusText = collectible.status === 'paid' ? 'Paid' : (collectible.paidAmount > 0 ? 'Partial' : 'Unpaid');

        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h2>Collectible Details</h2>
                    <button class="modal-close" onclick="this.closest('.modal').remove()">×</button>
                </div>
                <div class="modal-body">
                    <div style="text-align: center; margin-bottom: 1.5rem;">
                        <div style="font-size: 1.5rem; font-weight: 700; margin-bottom: 0.25rem;">${escapeHtml(collectible.customerName)}</div>
                        <div style="color: var(--gray-500); font-size: 0.9rem;">
                            Created on ${new Date(collectible.createdAt).toLocaleString()}
                        </div>
                        <div style="margin-top: 0.5rem;">
                             <span class="badge ${statusClass}">${statusText}</span>
                        </div>
                    </div>

                    <div style="background: var(--light); border-radius: 8px; padding: 1rem; margin-bottom: 1.5rem;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                            <span style="color: var(--gray-600);">Total Amount</span>
                            <span style="font-weight: 600;">${formatCurrency(collectible.totalAmount)}</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                            <span style="color: var(--gray-600);">Paid Amount</span>
                            <span style="font-weight: 600; color: var(--success);">${formatCurrency(collectible.paidAmount || 0)}</span>
                        </div>
                        <div style="border-top: 1px dashed var(--gray-300); margin: 0.5rem 0;"></div>
                        <div style="display: flex; justify-content: space-between; font-size: 1.1rem;">
                            <span style="font-weight: 600;">Balance</span>
                            <span style="font-weight: 700; color: ${balance > 0 ? 'var(--danger)' : 'var(--success)'};">${formatCurrency(balance)}</span>
                        </div>
                    </div>

                    <h4 style="margin-bottom: 0.5rem; border-bottom: 1px solid var(--gray-200); padding-bottom: 0.5rem;">Items</h4>
                    <div style="max-height: 200px; overflow-y: auto; margin-bottom: 1rem;">
                        ${collectible.items.map(item => `
                            <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem; font-size: 0.9rem;">
                                <div>
                                    <div>${escapeHtml(item.name)}</div>
                                    <div style="font-size: 0.8rem; color: var(--gray-500);">
                                        ${item.quantity} x ${formatCurrency(item.price)}
                                    </div>
                                </div>
                                <div style="font-weight: 500;">
                                    ${formatCurrency(item.total)}
                                </div>
                            </div>
                        `).join('')}
                    </div>

                    ${collectible.notes ? `
                        <div style="margin-top: 1rem;">
                            <h4 style="font-size: 0.9rem; margin-bottom: 0.25rem;">Notes</h4>
                            <div style="background: #fff; border: 1px solid var(--gray-200); padding: 0.75rem; border-radius: 4px; font-size: 0.9rem; color: var(--gray-700);">
                                ${escapeHtml(collectible.notes)}
                            </div>
                        </div>
                    ` : ''}
                    
                    <div style="margin-top: 1rem; font-size: 0.85rem; color: var(--gray-500); text-align: right;">
                        Processed by: ${collectible.cashierName || collectible.cashier}
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="this.closest('.modal').remove()">Close</button>

                </div>
            </div>
        `;

        document.body.appendChild(modal);

    } catch (error) {
        console.error('Error viewing collectible:', error);
        showToast('Error loading details', 'error');
    }
};

// Helper for direct payment from details
window.showPaymentModalFromInfo = function (id) {
    // Check if we are in admin context, payment might differ or re-use logic.
    // For now, let's just close details and rely on standard flow or just show a toast that 
    // payment recording is a cashier function? 
    // Looking at the codebase, admins CAN see payments but recording might be better in cashier view or we need to add admin payment logic.
    // The user didn't ask for payment logic here, just "details error".
    // I'll leave the button but just close the modal for now or show "feature not available".
    // Actually, usually admin monitors. Let's just remove the button logic or redirect.
    // Ideally admin should be able to record payment too. 

    // For now, let's keep it simple and just show a message.
    showToast('Please use Cashier interface to record payments.', 'info');
};
