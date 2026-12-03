<?php

use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BudgetController;
use App\Http\Controllers\CashFlowController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\EmployeeController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\HistoryController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\PosController;
use App\Http\Controllers\RecycleController;
use App\Http\Controllers\ShopSettingsController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'show'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.attempt');
});
Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');

Route::middleware('auth')->group(function () {

    Route::get('/notifications', [AnalyticsController::class, 'notifications'])->name('notifications');

    // 0. Main Dashboard (Overview of All)
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

    // 1. Sales Transactions (Default Screen)
    Route::get('/', [PosController::class, 'index'])->name('sales.index');
    Route::get('/sales/calendar', [PosController::class, 'calendar']);
    Route::get('/sales/overview', [PosController::class, 'overview'])->name('sales.overview');
    Route::post('/sales/clear-day', [PosController::class, 'clearDay'])->name('sales.clear-day');
    Route::get('/sales/overview/export/{format}', [PosController::class, 'exportOverview'])
        ->whereIn('format', ['excel', 'doc', 'pdf', 'invoice'])
        ->name('sales.overview.export');
    Route::post('/sales', [PosController::class, 'storeSale'])->name('sales.store');
    Route::post('/sales/check-duplicate', [PosController::class, 'checkDuplicate'])->name('sales.check-duplicate');
    Route::post('/shifts/open', [PosController::class, 'openShift'])->name('shifts.open');
    Route::post('/shifts/{shift}/close', [PosController::class, 'closeShift'])->name('shifts.close');

    // 2. Sales History
    Route::get('/history', [HistoryController::class, 'index'])->name('history.index');
    Route::get('/history/export/{format}', [HistoryController::class, 'export'])
        ->whereIn('format', ['excel', 'doc', 'pdf'])
        ->name('history.export');
    Route::post('/sales/{sale}/void', [HistoryController::class, 'voidSale'])->name('sales.void');
    Route::post('/sales/{sale}/refund', [HistoryController::class, 'refund'])->name('sales.refund');

    // 3. Cash Flow
    Route::get('/cash-flow', [CashFlowController::class, 'index'])->name('cashflow.index');
    Route::get('/cash-flow/export/{format}', [CashFlowController::class, 'export'])
        ->whereIn('format', ['excel', 'doc', 'pdf'])
        ->name('cashflow.export');
    Route::post('/cash-flow/manual', [CashFlowController::class, 'storeManual'])->name('cashflow.manual');

    // 4. Inventory & Products
    Route::get('/inventory', [InventoryController::class, 'index'])->name('inventory.index');
    Route::post('/inventory/items', [InventoryController::class, 'storeItem'])->name('inventory.items.store');
    Route::post('/inventory/items/{inventoryItem}', [InventoryController::class, 'updateItem'])->name('inventory.items.update');
    Route::delete('/inventory/items/{inventoryItem}', [InventoryController::class, 'destroyItem'])->name('inventory.items.destroy');
    Route::post('/inventory/products', [InventoryController::class, 'storeProduct'])->name('inventory.products.store');
    Route::post('/inventory/products/{product}', [InventoryController::class, 'updateProduct'])->name('inventory.products.update');
    Route::delete('/inventory/products/{product}', [InventoryController::class, 'destroyProduct'])->name('inventory.products.destroy');
    Route::post('/inventory/sizes/{productSize}/recipe', [InventoryController::class, 'saveRecipeIngredient'])->name('inventory.recipe.save');
    Route::post('/inventory/receive', [InventoryController::class, 'receiveStock'])->name('inventory.receive');
    Route::post('/inventory/receipts/{stockReceipt}/pay', [InventoryController::class, 'payReceipt'])->name('inventory.receipts.pay');
    Route::post('/inventory/waste', [InventoryController::class, 'recordWaste'])->name('inventory.waste');
    Route::post('/inventory/count', [InventoryController::class, 'recordStockCount'])->name('inventory.count');

    // 5. Expenses
    Route::get('/expenses', [ExpenseController::class, 'index'])->name('expenses.index');
    Route::get('/expenses/manage', [ExpenseController::class, 'manage'])->name('expenses.manage');
    Route::post('/expenses/remove', [ExpenseController::class, 'remove'])->name('expenses.remove');
    Route::patch('/expenses/{expense}', [ExpenseController::class, 'edit'])->name('expenses.edit');
    Route::post('/expenses/goal', [ExpenseController::class, 'saveGoal'])->name('expenses.goal');
    Route::post('/expenses', [ExpenseController::class, 'store'])->name('expenses.store');
    Route::post('/expenses/{expense}/pay', [ExpenseController::class, 'markPaid'])->name('expenses.pay');

    // 6. Analytics Overview
    Route::get('/analytics', [AnalyticsController::class, 'index'])->name('analytics.index');

    // 6b. Monthly Budgets
    Route::get('/budgets', [BudgetController::class, 'index'])->name('budgets.index');
    Route::post('/budgets', [BudgetController::class, 'store'])->name('budgets.store');
    Route::patch('/budgets/{budget}', [BudgetController::class, 'update'])->name('budgets.update');
    Route::delete('/budgets/{budget}', [BudgetController::class, 'destroy'])->name('budgets.destroy');
    Route::post('/budgets/copy-previous', [BudgetController::class, 'copyPrevious'])->name('budgets.copy-previous');

    // 7. Employee & User Management
    Route::get('/employees', [EmployeeController::class, 'index'])->name('employees.index');
    Route::post('/employees', [EmployeeController::class, 'store'])->name('employees.store');
    Route::patch('/employees/{employee}', [EmployeeController::class, 'update'])->name('employees.update');
    Route::patch('/employees/{employee}/restrictions', [EmployeeController::class, 'updateRestrictions'])->name('employees.restrictions');
    Route::post('/employees/{employee}/toggle-active', [EmployeeController::class, 'toggleActive'])->name('employees.toggle-active');
    Route::delete('/employees/{employee}', [EmployeeController::class, 'destroy'])->name('employees.destroy');

    // Recycle Bin (Deleted Sales)
    Route::get('/recycle', [RecycleController::class, 'index'])->name('recycle.index');
    Route::post('/recycle/sales/{saleId}/restore', [RecycleController::class, 'restore'])->name('recycle.sales.restore');
    Route::delete('/recycle/sales/force-all', [RecycleController::class, 'forceDeleteAll'])->name('recycle.sales.force-all');
    Route::delete('/recycle/sales/{saleId}/force', [RecycleController::class, 'forceDelete'])->name('recycle.sales.force');

    // Settings
    Route::get('/settings', [ShopSettingsController::class, 'index'])->name('settings.index');
    Route::patch('/settings', [ShopSettingsController::class, 'update'])->name('settings.update');
    Route::patch('/settings/theme', [ShopSettingsController::class, 'updateTheme'])->name('settings.theme.update');
    Route::post('/settings/categories', [ShopSettingsController::class, 'storeCategory'])->name('settings.categories.store');
    Route::patch('/settings/accounts/{paymentAccount}', [ShopSettingsController::class, 'updateAccount'])->name('settings.accounts.update');
});
