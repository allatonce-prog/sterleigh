// ============================================================
//  Item Sales — Units Sold per Product
//  Filters: Today | This Week | This Month
// ============================================================

let itemSalesCurrentFilter = 'month'; // default view
const itemSalesPaginator = new PaginationManager(15);
let itemSalesSearchTerm = '';

// ---- Entry point called by switchTab('item-sales') ----------
async function loadItemSales() {
    renderItemSalesFilterButtons();
    await refreshItemSales();
    setupItemSalesSearch();
}

// ---- Core loader --------------------------------------------
async function refreshItemSales() {
    const container = document.getElementById('itemSalesTableBody');
    const statsContainer = document.getElementById('itemSalesStats');
    if (!container) return;

    // *** CRITICAL: Snapshot filter BEFORE any await so async timing
    //     never causes a stale-read of the module-level variable ***
    const activeFilter = itemSalesCurrentFilter;

    container.innerHTML = `<tr><td colspan="4" class="table-empty">Loading...</td></tr>`;

    try {
        const user = auth.getCurrentUser();

        // Fetch data
        const [transactions, products] = await Promise.all([
            db.getAll('transactions'),
            db.getAll('products')
        ]);

        // Filter by store & exclude voided & collectible payments
        const storeTransactions = transactions.filter(t =>
            t.storeId === user.storeId &&
            t.status !== 'voided' &&
            t.type !== 'collectible_payment'
        );

        // Get date range using snapshotted filter value
        const { startDate, endDate, dateRangeLabel } = getItemSalesDateRange(activeFilter);

        console.log(`[ItemSales] Filter: ${activeFilter} | Range: ${startDate.toLocaleDateString()} → ${endDate.toLocaleDateString()} | Total txns before filter: ${storeTransactions.length}`);

        // Filter by date range — strict < endDate so tomorrow-midnight is excluded
        const rangeTransactions = storeTransactions.filter(t => {
            if (!t.date) return false;
            const d = new Date(t.date);
            return d >= startDate && d < endDate;
        });

        console.log(`[ItemSales] Transactions in range: ${rangeTransactions.length}`);

        // Build product map for quick lookup
        const productMap = {};
        products.forEach(p => { productMap[p.id] = p; });

        // Aggregate units sold per product
        const salesMap = {};
        rangeTransactions.forEach(t => {
            if (!t.items || !Array.isArray(t.items)) return;
            t.items.forEach(item => {
                const key = item.productId || item.name; // fallback to name if no id
                if (!key) return;
                if (!salesMap[key]) {
                    salesMap[key] = {
                        productId: item.productId,
                        name: item.name || 'Unknown',
                        category: productMap[item.productId]?.category || '—',
                        image: productMap[item.productId]?.image || null,
                        unitsSold: 0,
                        revenue: 0
                    };
                }
                salesMap[key].unitsSold += Number(item.quantity) || 0;
                salesMap[key].revenue += Number(item.subtotal) || Number(item.total) || 0;
            });
        });

        // Convert to array, sort by units sold desc
        let salesArray = Object.values(salesMap).sort((a, b) => b.unitsSold - a.unitsSold);

        // Total units sold (for stats)
        const totalUnitsSold = salesArray.reduce((s, p) => s + p.unitsSold, 0);
        const totalRevenue = salesArray.reduce((s, p) => s + p.revenue, 0);

        // Update stats bar — use snapshotted filter
        if (statsContainer) {
            statsContainer.innerHTML = `
                <div class="item-sales-stat-chip">
                    <i class="ph ph-package"></i>
                    <span><strong>${salesArray.length}</strong> products sold</span>
                </div>
                <div class="item-sales-stat-chip">
                    <i class="ph ph-shopping-bag-open"></i>
                    <span><strong>${totalUnitsSold}</strong> units — ${dateRangeLabel}</span>
                </div>
                <div class="item-sales-stat-chip success">
                    <i class="ph ph-currency-dollar"></i>
                    <span><strong>${formatCurrency(totalRevenue)}</strong> revenue</span>
                </div>
            `;
        }

        // Apply search filter
        if (itemSalesSearchTerm) {
            const q = itemSalesSearchTerm.toLowerCase();
            salesArray = salesArray.filter(p =>
                p.name.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q)
            );
        }

        if (salesArray.length === 0) {
            container.innerHTML = `<tr><td colspan="4" class="table-empty">No sales data for this period</td></tr>`;
            const paginationEl = document.getElementById('itemSalesPagination');
            if (paginationEl) paginationEl.innerHTML = '';
            return;
        }

        // Max units for progress bar
        const maxUnits = salesArray[0]?.unitsSold || 1;

        // Paginate
        const paginated = itemSalesPaginator.paginate(salesArray);
        const rows = paginated.data;

        container.innerHTML = rows.map((p, i) => {
            const overall_rank = (itemSalesPaginator.currentPage - 1) * 15 + i + 1;
            const pct = Math.round((p.unitsSold / maxUnits) * 100);
            const imgHtml = p.image
                ? `<img src="${p.image}" alt="" style="width:36px;height:36px;object-fit:cover;border-radius:6px;flex-shrink:0;">`
                : `<div style="width:36px;height:36px;background:var(--gray-100);border-radius:6px;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:1.1rem;">📦</div>`;

            return `
                <tr>
                    <td style="width:48px;text-align:center;">
                        <span class="item-sales-rank rank-${overall_rank <= 3 ? overall_rank : 'rest'}">${overall_rank}</span>
                    </td>
                    <td>
                        <div style="display:flex;align-items:center;gap:0.75rem;">
                            ${imgHtml}
                            <div>
                                <div style="font-weight:600;color:var(--dark);line-height:1.2;">${escapeHtml(p.name)}</div>
                                <div style="font-size:0.78rem;color:var(--gray-500);">${escapeHtml(p.category)}</div>
                            </div>
                        </div>
                    </td>
                    <td>
                        <div style="min-width:120px;">
                            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:3px;">
                                <span style="font-weight:700;color:var(--primary);font-size:1rem;">${p.unitsSold}</span>
                                <span style="color:var(--gray-400);">${pct}%</span>
                            </div>
                            <div style="height:5px;background:var(--gray-100);border-radius:3px;overflow:hidden;">
                                <div style="width:${pct}%;height:100%;background:var(--primary);border-radius:3px;transition:width 0.4s;"></div>
                            </div>
                        </div>
                    </td>
                    <td style="text-align:right;font-weight:600;color:var(--success-dark);">
                        ${formatCurrency(p.revenue)}
                    </td>
                </tr>
            `;
        }).join('');

        // Render pagination
        itemSalesPaginator.renderControls('itemSalesPagination', paginated.totalPages, (page) => {
            itemSalesPaginator.setPage(page);
            refreshItemSales();
        });

    } catch (err) {
        console.error('Error loading item sales:', err);
        container.innerHTML = `<tr><td colspan="4" class="table-empty">Error loading data: ${err.message}</td></tr>`;
    }
}

// ---- Date range helper --------------------------------------
function getItemSalesDateRange(filter) {
    const now = new Date();
    let startDate, endDate, dateRangeLabel;

    const fmt = (d) => d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

    switch (filter) {
        case 'today': {
            // Start = midnight today, End = midnight tomorrow (exclusive <)
            startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
            endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
            dateRangeLabel = fmt(startDate);
            break;
        }
        case 'week': {
            // Start = last Sunday midnight, End = next Sunday midnight (exclusive <)
            const dayOfWeek = now.getDay(); // 0=Sun
            startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek, 0, 0, 0, 0);
            endDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + 7, 0, 0, 0, 0);
            dateRangeLabel = `${fmt(startDate)} – ${fmt(new Date(endDate - 1))}`;
            break;
        }
        case 'month':
        default: {
            // Start = 1st of month midnight, End = 1st of next month midnight (exclusive <)
            startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
            dateRangeLabel = now.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
            break;
        }
    }

    return { startDate, endDate, dateRangeLabel };
}

// ---- Filter buttons UI --------------------------------------
function renderItemSalesFilterButtons() {
    const btns = document.querySelectorAll('.item-sales-filter-btn');
    btns.forEach(btn => {
        const isActive = btn.dataset.filter === itemSalesCurrentFilter;
        btn.classList.toggle('active', isActive);
        btn.style.background = isActive ? 'var(--primary)' : 'white';
        btn.style.color = isActive ? 'white' : 'var(--gray-700)';
        btn.style.borderColor = isActive ? 'var(--primary)' : 'var(--gray-300)';
    });
}

// Exposed to HTML onclick
window.switchItemSalesFilter = function (filter) {
    itemSalesCurrentFilter = filter;
    itemSalesPaginator.setPage(1);
    renderItemSalesFilterButtons();
    refreshItemSales();
};

// ---- Search setup -------------------------------------------
function setupItemSalesSearch() {
    const input = document.getElementById('itemSalesSearch');
    if (!input) return;
    // Use oninput (not addEventListener) so no duplicate handlers on re-entry
    input.oninput = debounce((e) => {
        itemSalesSearchTerm = e.target.value.trim();
        itemSalesPaginator.setPage(1);
        refreshItemSales();
    }, 300);
}

// Expose
window.loadItemSales = loadItemSales;
