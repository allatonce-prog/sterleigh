// Admin Dashboard Main Script
let currentTab = 'dashboard';

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    // Check authentication and role
    if (!auth.requireRole('admin')) return;

    // Display user name and store name
    const user = auth.getCurrentUser();
    document.getElementById('adminName').textContent = user.name || user.username;

    // Display store name if available
    if (user.storeName) {
        document.getElementById('adminStoreName').textContent = `📍 ${user.storeName}`;
    }

    // Identify user to Tawk.to Support
    if (typeof identifyTawkUser === 'function') {
        identifyTawkUser(user);
    }

    // Apply custom settings
    if (typeof getSettingsSync === 'function') {
        const settings = getSettingsSync();

        // Update sidebar logo
        const logoTitle = document.getElementById('adminLogoTitle');
        if (logoTitle) {
            logoTitle.textContent = `${settings.systemIcon} ${settings.systemName}`;
        }

        // Update page title
        document.title = `Admin Dashboard - ${settings.systemName}`;
    }

    // Setup mobile menu
    setupMobileMenu();

    // Initialize database
    showLoading('Loading dashboard...');
    try {
        await db.init();
        await loadDashboard();

        // Initialize store switcher
        if (typeof initStoreSwitcher === 'function') {
            await initStoreSwitcher();
        }

        hideLoading();
    } catch (error) {
        hideLoading();
        showToast('Error loading dashboard: ' + error.message, 'error');
    }

    // Setup navigation
    setupNavigation();
});

// Setup mobile menu
function setupMobileMenu() {
    const mobileMenuToggle = document.getElementById('mobileMenuToggle');
    const sidebar = document.querySelector('.admin-sidebar');
    const overlay = document.getElementById('overlay');

    if (!mobileMenuToggle || !sidebar || !overlay) return;

    // Toggle button click
    mobileMenuToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = sidebar.classList.contains('open');

        if (isOpen) {
            closeMobileMenu();
        } else {
            openMobileMenu();
        }
    });

    // Close when clicking outside sidebar (overlay area or main content)
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 1024 && sidebar.classList.contains('open')) {
            const isClickInsideSidebar = sidebar.contains(e.target);
            const isClickOnToggle = mobileMenuToggle.contains(e.target);

            if (!isClickInsideSidebar && !isClickOnToggle) {
                closeMobileMenu();
            }
        }
    });

    // Close menu when window resizes to desktop
    window.addEventListener('resize', () => {
        if (window.innerWidth > 1024) {
            closeMobileMenu();
        }
    });
}

// Open mobile menu - SIMPLE CLASS-BASED (iOS Compatible)
function openMobileMenu() {
    const sidebar = document.querySelector('.admin-sidebar');
    const overlay = document.getElementById('overlay');
    const mobileMenuToggle = document.getElementById('mobileMenuToggle');

    if (!sidebar || !overlay || !mobileMenuToggle) return;

    // Add classes
    sidebar.classList.add('open');
    overlay.classList.add('active');
    mobileMenuToggle.classList.add('active');

    // Update toggle icon
    const icon = mobileMenuToggle.querySelector('i');
    if (icon) {
        icon.className = 'ph ph-x';
    }
}

// Close mobile menu - SIMPLE CLASS-BASED
function closeMobileMenu() {
    const sidebar = document.querySelector('.admin-sidebar');
    const overlay = document.getElementById('overlay');
    const mobileMenuToggle = document.getElementById('mobileMenuToggle');

    if (!sidebar || !overlay || !mobileMenuToggle) return;

    // Remove classes
    sidebar.classList.remove('open');
    overlay.classList.remove('active');
    mobileMenuToggle.classList.remove('active');

    // Update toggle icon
    const icon = mobileMenuToggle.querySelector('i');
    if (icon) {
        icon.className = 'ph ph-list';
    }
}

// Setup navigation
function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item');

    navItems.forEach(item => {
        // iOS FIX: Use both click and touchend events
        const handleNavClick = (e) => {
            e.preventDefault();
            e.stopPropagation();

            const tab = item.dataset.tab;
            switchTab(tab);

            // Close mobile menu when switching tabs
            closeMobileMenu();
        };

        // Add both click and touch events for maximum iOS compatibility
        item.addEventListener('click', handleNavClick);
        item.addEventListener('touchend', handleNavClick, { passive: false });

        // iOS: Ensure item is always interactive
        item.style.cssText = `
            cursor: pointer !important;
            -webkit-tap-highlight-color: rgba(255,255,255,0.1) !important;
            -webkit-user-select: none !important;
            user-select: none !important;
            pointer-events: auto !important;
            position: relative !important;
            z-index: 100 !important;
        `;
    });
}

// Switch tab (optimized for mobile stability and white screen prevention)
async function switchTab(tab) {
    if (currentTab === tab) {
        // If already on this tab, force reload to fix white screen
        console.log('Force reloading current tab:', tab);
    }

    // Cleanup before switching (prevent memory leaks)
    try {
        if (window.mobileStability && typeof window.mobileStability.cleanupForTabSwitch === 'function') {
            window.mobileStability.cleanupForTabSwitch();
        }
    } catch (e) {
        console.warn('Mobile stability cleanup failed:', e);
    }

    // Clear any active charts/intervals from previous tab
    try {
        if (window.activeChartInstances) {
            window.activeChartInstances.forEach(chart => {
                try {
                    chart.destroy();
                } catch (e) {
                    console.warn('Error destroying chart:', e);
                }
            });
            window.activeChartInstances = [];
        }
    } catch (e) {
        console.warn('Chart cleanup failed:', e);
    }

    // Update navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.tab === tab);
    });

    // Update tabs with smooth transition
    const allTabs = document.querySelectorAll('.tabs');
    allTabs.forEach(tabContent => {
        tabContent.classList.remove('active');
        tabContent.style.display = 'none'; // CRITICAL FIX: Explicitly hide previous tabs

        // Store scroll position
        if (tabContent.scrollTop > 0) {
            tabContent.dataset.scrollTop = tabContent.scrollTop;
        }
    });

    // Hide all tabs
    document.querySelectorAll('.tabs').forEach(t => t.classList.remove('active'));

    // Stop dashboard auto-refresh when leaving dashboard
    if (currentTab === 'dashboard' && tab !== 'dashboard') {
        if (typeof stopDashboardAutoRefresh === 'function') {
            stopDashboardAutoRefresh();
        }
    }

    // Show selected tab
    const selectedTab = document.getElementById(`${tab}-tab`);
    if (selectedTab) {
        selectedTab.classList.add('active');
        // Force display to ensure visibility
        selectedTab.style.display = 'block';
        selectedTab.style.opacity = '1';

        // Reset scroll position of the main container
        const adminMain = document.querySelector('.admin-main');
        if (adminMain) {
            adminMain.scrollTop = 0;
        }
    } else {
        console.error(`Tab element not found: ${tab}-tab`);
        showToast('Error loading tab. Please refresh.', 'error');
        return;
    }

    // Update page title
    const titles = {
        dashboard: 'Dashboard',
        products: 'Products',
        inventory: 'Inventory Management',
        sales: 'Sales Records',
        collections: 'Daily Collections',
        expenses: 'Expenses Tracking',
        collectibles: 'Collectibles Monitoring',
        reports: 'Reports & Analytics',
        users: 'User Management',
        settings: 'System Settings',
        history: 'Stock Movement History'
    };
    document.getElementById('pageTitle').textContent = titles[tab] || tab;

    currentTab = tab;

    // Toggle Chat and Connection Status (Only visible on Dashboard)
    const connStatus = document.getElementById('connection-status');
    const isDashboard = (tab === 'dashboard');

    if (connStatus) {
        connStatus.style.display = isDashboard ? 'flex' : 'none';
    }

    if (window.Tawk_API) {
        if (isDashboard) {
            if (window.Tawk_API.showWidget) window.Tawk_API.showWidget();
        } else {
            if (window.Tawk_API.hideWidget) window.Tawk_API.hideWidget();
        }
    }

    // Load tab data with retry mechanism
    // showLoading('Loading...'); // REMOVED for faster feel

    let retryCount = 0;
    const maxRetries = 2;

    const loadWithRetry = async () => {
        try {
            await loadTabContent(tab);
            // hideLoading(); // REMOVED

            // Verify content was actually loaded
            if (selectedTab && !selectedTab.hasChildNodes()) {
                throw new Error('Tab content empty after load');
            }

        } catch (error) {
            console.error('Tab loading error (attempt ' + (retryCount + 1) + '):', error);

            if (retryCount < maxRetries) {
                retryCount++;
                console.log('Retrying tab load...');
                setTimeout(() => loadWithRetry(), 500);
            } else {
                // hideLoading(); // REMOVED
                showToast('Error loading data. Swipe down to refresh.', 'error');

                // Show error state in tab
                if (selectedTab) {
                    selectedTab.innerHTML = `
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 400px; color: var(--gray-600); padding: 2rem;">
                            <i class="ph ph-warning-circle" style="font-size: 4rem; margin-bottom: 1rem; color: var(--warning);"></i>
                            <h3>Failed to Load</h3>
                            <p style="margin-bottom: 1rem; text-align: center;">An error occurred while loading this page.</p>
                            <button class="btn btn-primary" onclick="switchTab('${tab}')">
                                <i class="ph ph-arrow-clockwise"></i> Try Again
                            </button>
                            <p style="margin-top: 1rem; font-size: 0.85rem; color: var(--gray-500);">Or swipe down to refresh</p>
                        </div>
                    `;
                }
            }
        }
    };

    // Execute immediately without idle callback for instant feel
    loadWithRetry();
}

// Separate function for loading tab content
async function loadTabContent(tab) {
    switch (tab) {
        case 'dashboard':
            // Always refresh dashboard to get latest data including deliveries
            await loadDashboardWithRange();
            break;
        case 'products':
            await loadProducts();
            break;
        case 'inventory':
            await loadInventory();
            break;
        case 'history':
            if (typeof loadStockMovements === 'function') {
                await loadStockMovements();
            } else {
                console.warn('loadStockMovements not found');
            }
            break;
        case 'sales':
            await loadSales();
            break;
        case 'collections':
            if (typeof loadCollections === 'function') {
                await loadCollections();
            } else {
                console.warn('loadCollections not found');
            }
            break;
        case 'expenses':
            await loadExpenses();
            break;
        case 'deliveries':
            await loadDeliveries();
            break;
        case 'collectibles':
            await loadCollectibles();
            break;
        case 'reports':
            await loadReports();
            break;
        case 'users':
            await loadUsers();
            break;
        case 'settings':
            await loadSettings();
            break;
    }
}

// Load dashboard
// Load dashboard
async function loadDashboard() {
    const products = await db.getAll('products');
    const transactions = await db.getAll('transactions');
    const expenses = await db.getAll('expenses');
    const collectibles = await db.getAll('collectibles');
    const users = await db.getAll('users');
    const userMap = {};
    users.forEach(u => {
        userMap[u.username] = u.name || u.username;
    });

    // Calculate stats
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayTransactions = transactions.filter(t => {
        const transDate = new Date(t.date);
        transDate.setHours(0, 0, 0, 0);
        return transDate.getTime() === today.getTime();
    });

    const todayExpensesList = expenses.filter(e => {
        const expenseDate = new Date(e.date);
        expenseDate.setHours(0, 0, 0, 0);
        return expenseDate.getTime() === today.getTime();
    });

    // Filter today's collectibles (unpaid only)
    const todayCollectiblesList = collectibles.filter(c => {
        // Collectibles use createdAt primarily, fallback to date
        const dateStr = c.createdAt || c.date;
        if (!dateStr) return false;

        const colDate = new Date(dateStr);
        colDate.setHours(0, 0, 0, 0);

        // We include all that were *created* today and are not fully paid immediately
        // (If it was created today and fully paid today instantly, it might be counted as just a sale? 
        // But usually collectibles start as unpaid/partial. If paidAmount < totalAmount it is outstanding debt)
        return colDate.getTime() === today.getTime();
    });

    const todaySales = todayTransactions.reduce((sum, t) => {
        // Handle both standard sales and collectible payments
        // Ensure values are numbers and default to 0 if invalid
        const total = Number(t.total) || Number(t.amount) || 0;
        return sum + total;
    }, 0);

    // Ensure expenses amount is treated as a number
    const todayExpensesTotal = todayExpensesList.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    // Calculate Today's Collectibles (New debt created today only)
    // This ensures that if an existing user has old collectibles, they are NOT added here.
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let todayCollectiblesCount = 0;

    const todayCollectiblesTotal = collectibles.reduce((sum, c) => {
        const cDate = new Date(c.createdAt || c.date);
        if (cDate >= startOfDay) {
            todayCollectiblesCount++;
            const totalAmount = Number(c.totalAmount) || 0;
            const paidAmount = Number(c.paidAmount) || 0;
            const balance = totalAmount - paidAmount;
            return sum + Math.max(0, balance);
        }
        return sum;
    }, 0);

    // Net Profit = Sales - Expenses (Collectibles excluded as requested)
    const todayNetProfit = todaySales - todayExpensesTotal;

    const lowStockThreshold = getLowStockThreshold();
    const lowStockItems = products.filter(p => p.stock <= lowStockThreshold).length;

    // Update stats
    const todaySalesEl = document.getElementById('todaySales');
    const todayExpensesEl = document.getElementById('todayExpensesDash');
    const todayNetProfitEl = document.getElementById('todayNetProfit');
    const netProfitIcon = document.getElementById('netProfitIcon');

    if (todaySalesEl) todaySalesEl.textContent = formatCurrency(todaySales);
    if (todayExpensesEl) todayExpensesEl.textContent = formatCurrency(todayExpensesTotal);

    // Update collectibles stat (Now displays TODAY'S NEW collectibles)
    const todayCollectiblesEl = document.getElementById('todayCollectibles');
    if (todayCollectiblesEl) {
        todayCollectiblesEl.textContent = formatCurrency(todayCollectiblesTotal);
    }

    // Update daily collectibles transaction count
    const todayCollectiblesCountEl = document.getElementById('todayCollectiblesCount');
    if (todayCollectiblesCountEl) {
        todayCollectiblesCountEl.textContent = todayCollectiblesCount;
    }

    // Calculate COLLECTED TODAY (payments received from customers today)
    const todayCollectedPayments = todayTransactions.filter(t => t.type === 'collectible_payment');
    const todayCollectedTotal = todayCollectedPayments.reduce((sum, t) => sum + (Number(t.total) || 0), 0);

    const todayCollectedEl = document.getElementById('todayCollected');
    if (todayCollectedEl) {
        todayCollectedEl.textContent = formatCurrency(todayCollectedTotal);
    }

    if (todayNetProfitEl) {
        todayNetProfitEl.textContent = formatCurrency(todayNetProfit);
        if (todayNetProfit < 0) {
            todayNetProfitEl.style.color = 'var(--danger)';
            if (netProfitIcon) {
                netProfitIcon.className = 'stat-icon danger';
                netProfitIcon.innerHTML = '<i class="ph ph-trend-down"></i>';
            }
        } else {
            todayNetProfitEl.style.color = 'var(--success-dark)';
            if (netProfitIcon) {
                netProfitIcon.className = 'stat-icon success';
                netProfitIcon.innerHTML = '<i class="ph ph-trend-up"></i>';
            }
        }
    }

    // document.getElementById('totalProducts').textContent = products.length; // REMOVED FROM UI
    // document.getElementById('lowStockItems').textContent = lowStockItems; // REMOVED FROM UI
    const totalTransactionsEl = document.getElementById('totalTransactions');
    if (totalTransactionsEl) {
        // Filter for sales transactions only (exclude collectible_payment)
        const salesTransactions = todayTransactions.filter(t => t.type !== 'collectible_payment');
        totalTransactionsEl.textContent = salesTransactions.length;
    }

    // Load recent transactions
    const recentTransactions = transactions
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 10);

    const tbody = document.getElementById('recentTransactions');
    if (recentTransactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="table-empty">No transactions yet</td></tr>';
    } else {
        tbody.innerHTML = recentTransactions.map(t => {
            // Determine cashier display name
            const cashierDisplay = t.cashierName || userMap[t.cashier] || t.cashier;

            return `
      <tr onclick="viewTransactionFromDashboard('${t.id}')" style="cursor: pointer;">
        <td>${formatTransactionId(t.id)}</td>
        <td>${formatDateTime(t.date)}</td>
        <td>${escapeHtml(cashierDisplay)}</td>
        <td>${t.items.length} items</td>
        <td>${formatCurrency(t.total)}</td>
        <td><span class="badge badge-primary">${escapeHtml(t.paymentMethod)}</span></td>
      </tr>
    `;
        }).join('');
    }

    // Initialize Charts
    if (typeof updateDashboardCharts === 'function') {
        updateDashboardCharts(transactions.length ? transactions : [], products);
    }

    // Start auto-refresh for real-time updates
    if (typeof startDashboardAutoRefresh === 'function') {
        startDashboardAutoRefresh();
    }
}

// Navigate to specific transaction
window.viewTransactionFromDashboard = function (id) {
    // 1. Switch to Sales tab
    switchTab('sales');

    // 2. Wait a moment for the tab to activate and potentially load data
    // Then trigger viewTransaction which is defined in js/admin/sales.js
    setTimeout(() => {
        if (typeof viewTransaction === 'function') {
            viewTransaction(id);
        } else {
            console.error('viewTransaction function not found');
            showToast('Error opening transaction details', 'error');
        }
    }, 100);
};
