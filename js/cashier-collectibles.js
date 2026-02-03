
// Collectibles View Functions
if (!window.currentCollectiblesTab) {
    window.currentCollectiblesTab = 'active';
}

// Pagination
const COLLECTIBLES_PER_PAGE = 5;
let currentCollectiblesPage = 1;
let cachedAllCollectibles = null; // Cache for search

window.switchCollectiblesTab = function (tab) {
    window.currentCollectiblesTab = tab;
    currentCollectiblesPage = 1; // Reset to first page

    // Update tab button states
    const tabBtns = document.querySelectorAll('.collectibles-tab-btn');
    tabBtns.forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.tab === tab) {
            btn.classList.add('active');
        }
    });

    // Show/hide lists
    const activeList = document.getElementById('activeCollectiblesList');
    const archivesList = document.getElementById('archivesCollectiblesList');

    if (tab === 'active') {
        activeList.style.display = 'block';
        archivesList.style.display = 'none';
    } else {
        activeList.style.display = 'none';
        archivesList.style.display = 'block';
    }

    loadCollectibles();
};

window.loadCollectibles = async function () {
    currentCollectiblesPage = 1; // Reset to first page
    cachedAllCollectibles = null; // Clear cache on heavy reload
    await renderCollectibles();
};

async function renderCollectibles(preserveScroll = false) {
    const activeList = document.getElementById('activeCollectiblesList');
    const archivesList = document.getElementById('archivesCollectiblesList');
    const targetList = window.currentCollectiblesTab === 'active' ? activeList : archivesList;

    if (!targetList) {
        console.error('Target list element not found');
        return;
    }

    // Only show loading if NOT preserving scroll (searching)
    if (!preserveScroll) {
        targetList.innerHTML = '<div class="loading-spinner">Loading collectibles...</div>';
    }

    try {
        const user = auth.getCurrentUser();
        if (!user) {
            targetList.innerHTML = '<div class="empty-state"><p>Not logged in</p></div>';
            return;
        }

        // Get all collectibles (use cache if preserving scroll/searching)
        let allCollectibles;
        if (preserveScroll && cachedAllCollectibles) {
            allCollectibles = cachedAllCollectibles;
        } else {
            allCollectibles = await db.getAll('collectibles');
            cachedAllCollectibles = allCollectibles;
        }

        // Filter by cashier and storeId
        // Filter by cashier, storeId, and SEARCH QUERY
        let collectibles = allCollectibles.filter(c => {
            const matchesUser = c.cashier === user.username && c.storeId === user.storeId;
            if (!matchesUser) return false;

            // Search filter
            if (window.currentCollectiblesSearchQuery) {
                return (c.customerName || '').toLowerCase().includes(window.currentCollectiblesSearchQuery);
            }
            return true;
        });

        // Calculate stats
        let totalAmount = 0;
        let pendingCount = 0;

        // Separate active and archived
        const activeCollectibles = [];
        const archivedCollectibles = [];

        collectibles.forEach(c => {
            const total = parseFloat(c.totalAmount) || 0;
            const paid = parseFloat(c.paidAmount) || 0;
            const balance = total - paid;

            if (balance > 0) {
                totalAmount += balance;
                pendingCount++;
                activeCollectibles.push(c);
            } else {
                archivedCollectibles.push(c);
            }
        });

        // Update stats
        const totalEl = document.getElementById('totalCollectibles');
        const pendingEl = document.getElementById('pendingCollectibles');
        if (totalEl) totalEl.textContent = formatCurrency(totalAmount);
        if (pendingEl) pendingEl.textContent = pendingCount;

        // Select which list to display
        const displayList = window.currentCollectiblesTab === 'active' ? activeCollectibles : archivedCollectibles;

        // Sort by date descending
        displayList.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        // Render collectibles list with pagination
        if (displayList.length === 0) {
            targetList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">📋</div>
                    <h3>No ${window.currentCollectiblesTab === 'active' ? 'active' : 'archived'} collectibles</h3>
                    <p>No collectibles found</p>
                </div>
            `;
            return;
        }

        // Calculate pagination
        const totalPages = Math.ceil(displayList.length / COLLECTIBLES_PER_PAGE);
        const startIndex = (currentCollectiblesPage - 1) * COLLECTIBLES_PER_PAGE;
        const endIndex = startIndex + COLLECTIBLES_PER_PAGE;
        const paginatedCollectibles = displayList.slice(startIndex, endIndex);

        // Render paginated collectibles
        targetList.innerHTML = paginatedCollectibles.map(c => {
            const total = parseFloat(c.totalAmount) || 0;
            const paid = parseFloat(c.paidAmount) || 0;
            const balance = total - paid;

            let status = 'UNPAID';
            let statusColor = 'var(--danger)';
            if (paid >= total && total > 0) {
                status = 'PAID';
                statusColor = 'var(--success)';
            } else if (paid > 0) {
                status = 'PARTIAL';
                statusColor = 'var(--warning)';
            }

            const date = new Date(c.createdAt);
            const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

            return `
                <div class="collectible-card" style="background: white; border: 1px solid var(--gray-300); border-radius: var(--radius-lg); padding: 1.5rem; margin-bottom: 1rem; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
                    <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                        <div>
                            <div style="font-size: 1.1rem; font-weight: 600; color: var(--dark); margin-bottom: 0.25rem;">
                                ${escapeHtml(c.customerName) || 'Unknown Customer'}
                            </div>
                            <div style="font-size: 0.85rem; color: var(--gray-500);">
                                ${dateStr}
                            </div>
                        </div>
                        <div style="font-size: 1.25rem; font-weight: 700; color: var(--primary);">
                            ${formatCurrency(balance > 0 ? balance : total)}
                        </div>
                    </div>
                    </div>
                    <div style="display: flex; flex-wrap: wrap; gap: 1rem; justify-content: space-between; align-items: center; padding-top: 1rem; border-top: 1px solid var(--gray-200);">
                        <div style="font-size: 0.9rem; color: var(--gray-600); width: 100%; margin-bottom: 0.5rem;">
                            <span>${c.items ? c.items.length : 0} item${c.items && c.items.length !== 1 ? 's' : ''}</span>
                            <span style="margin: 0 0.5rem;">•</span>
                            <span>Total: ${formatCurrency(total)}</span>
                             <span style="float: right; padding: 0.25rem 0.75rem; border-radius: var(--radius); font-size: 0.75rem; font-weight: 600; background: ${statusColor}15; color: ${statusColor};">
                                ${status}
                            </span>
                        </div>
                        <div style="display: flex; gap: 0.5rem; width: 100%;">
                            ${balance > 0 ? `
                                <button class="btn btn-outline-primary btn-sm" onclick="addToExistingCollectible('${c.customerName}')" style="flex: 1; padding: 0.5rem; font-size: 0.85rem; white-space: nowrap;">
                                    <i class="ph ph-plus"></i> Add Items
                                </button>
                                <button class="btn btn-primary btn-sm" onclick="showCollectPaymentModal('${c.id}')" style="flex: 1; padding: 0.5rem; font-size: 0.85rem;">
                                    <i class="ph ph-money"></i> Collect
                                </button>
                            ` : ''}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        // Add pagination controls if more than one page
        if (totalPages > 1) {
            const paginationHTML = `
                <div class="pagination-controls" style="display: flex; align-items: center; justify-content: center; gap: 1rem; margin-top: 1.5rem; padding: 1rem;">
                    <button 
                        class="btn btn-secondary" 
                        onclick="changeCollectiblesPage(${currentCollectiblesPage - 1})"
                        ${currentCollectiblesPage === 1 ? 'disabled' : ''}
                        style="min-width: 80px; ${currentCollectiblesPage === 1 ? 'opacity: 0.5; cursor: not-allowed;' : ''}"
                    >
                        <i class="ph ph-caret-left"></i> Previous
                    </button>
                    
                    <span style="font-size: 0.9rem; color: var(--text-secondary); min-width: 100px; text-align: center;">
                        Page ${currentCollectiblesPage} of ${totalPages}
                    </span>
                    
                    <button 
                        class="btn btn-secondary" 
                        onclick="changeCollectiblesPage(${currentCollectiblesPage + 1})"
                        ${currentCollectiblesPage === totalPages ? 'disabled' : ''}
                        style="min-width: 80px; ${currentCollectiblesPage === totalPages ? 'opacity: 0.5; cursor: not-allowed;' : ''}"
                    >
                        Next <i class="ph ph-caret-right"></i>
                    </button>
                </div>
            `;
            targetList.innerHTML += paginationHTML;
        }

    } catch (error) {
        console.error('Error loading collectibles:', error);
        targetList.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <h3>Error loading collectibles</h3>
                <p>${error.message}</p>
            </div>
        `;
    }

    // Preserve scroll if requested (usually for search)
    if (preserveScroll && window.currentSearchScrollPos) {
        // We might need to wait for DOM update
        setTimeout(() => {
            // Just restore window or container scroll? 
            // Usually it's the specific view
            const view = document.getElementById('collectiblesView');
            // Or the search input's position
            if (document.activeElement && document.activeElement.id === 'collectiblesSearch') {
                document.activeElement.focus();
            }
        }, 0);
    }
}

// Pagination function
window.changeCollectiblesPage = function (page) {
    currentCollectiblesPage = page;
    renderCollectibles();

    // Scroll to top of collectibles view
    const collectiblesView = document.getElementById('collectiblesView');
    if (collectiblesView) {
        collectiblesView.scrollTop = 0;
    }
};

// Add Existing Customer Functions
window.showAddExistingCustomerModal = function () {
    const modal = document.getElementById('addExistingCustomerModal');
    if (modal) {
        modal.classList.add('active');
        modal.style.display = 'flex';
        // Focus name
        setTimeout(() => document.getElementById('existingCustomerName').focus(), 100);
    }
};

window.closeAddExistingCustomerModal = function () {
    const modal = document.getElementById('addExistingCustomerModal');
    if (modal) {
        modal.classList.remove('active');
        modal.style.display = 'none';
        // Reset inputs
        document.getElementById('existingCustomerName').value = '';
        document.getElementById('existingCustomerBalance').value = '';
        document.getElementById('existingCustomerNotes').value = '';
    }
};

window.saveExistingCustomerBalance = async function () {
    const nameInput = document.getElementById('existingCustomerName');
    const balanceInput = document.getElementById('existingCustomerBalance');
    const notesInput = document.getElementById('existingCustomerNotes');

    const customerName = nameInput.value.trim();
    const balance = parseFloat(balanceInput.value);
    const notes = notesInput.value.trim();

    if (!customerName) {
        showToast('Please enter customer name', 'warning');
        return;
    }

    if (isNaN(balance) || balance < 0) {
        showToast('Please enter a valid balance amount', 'warning');
        return;
    }

    showLoading('Saving record...');

    try {
        const user = auth.getCurrentUser();

        // Prepare the collectible data item
        const balanceItem = {
            productId: 'balance_migration',
            name: 'Opening Balance (Migrated)',
            price: balance,
            quantity: 1,
            total: balance
        };

        const allCollectibles = await db.getAll('collectibles');
        const existingCollectible = allCollectibles.find(c =>
            c.storeId === user.storeId &&
            c.customerName.toLowerCase() === customerName.toLowerCase() &&
            c.status !== 'paid'
        );

        if (existingCollectible) {
            existingCollectible.items.push(balanceItem);
            existingCollectible.totalAmount += balance;
            existingCollectible.updatedAt = new Date().toISOString();
            if (notes) {
                existingCollectible.notes = (existingCollectible.notes ? existingCollectible.notes + ' | ' : '') + notes;
            }
            existingCollectible.status = 'pending';

            await db.update('collectibles', existingCollectible);
            showToast('Merged with existing customer record', 'info');
        } else {
            const newCollectible = {
                customerName: customerName,
                items: [balanceItem],
                totalAmount: balance,
                paidAmount: 0,
                status: 'pending',
                notes: notes || 'Migrated Balance',
                cashier: user.username,
                cashierName: user.name || user.username,
                storeId: user.storeId,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            await db.add('collectibles', newCollectible);
            showToast('Customer record added', 'success');
        }

        closeAddExistingCustomerModal();
        loadCollectibles();

    } catch (error) {
        console.error('Error saving existing customer:', error);
        showToast('Error saving: ' + error.message, 'error');
    } finally {
        hideLoading();
    }
};

// Search Collectibles
window.filterCollectibles = function () {
    const searchInput = document.getElementById('collectiblesSearch');
    window.currentCollectiblesSearchQuery = searchInput ? searchInput.value.toLowerCase().trim() : '';
    // Reload currently viewed tab to apply filter locally
    // Since optimization is key, we should ideally not fetch DB again but filter rendered list.
    // BUT loadCollectibles() fetches all anyway (or from cache).

    // Let's modify loadCollectibles to respect a comprehensive search or re-implement renderCollectibles filter.
    // The renderCollectibles function already does fetching. We need to modify IT to filter.
    // So here we modify renderCollectibles logic actually. 
    // To do that without rewriting it fully, let's just use the loadCollectibles which calls render (and we will modify render next step if needed, OR just force reload which is 90% okay for small lists).
    // Actually, looking at renderCollectibles above (lines 60+), it gets all and filters by user.
    // We need to inject the search query filter there.

    window.currentSearchScrollPos = window.scrollY; // Or container scroll
    renderCollectibles(true); // This will pick up the global specific filter if we implement it inside render.
};
