<?php

namespace App\Http\Controllers;

use App\Models\Expense;
use App\Models\InventoryItem;
use App\Models\Sale;
use App\Models\User;
use App\Services\AnalyticsService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(
        private AnalyticsService $analytics,
    ) {}

    public function index(Request $request): Response
    {
        $period = in_array($request->string('period')->toString(), ['today', 'date', 'range', 'month', 'year'], true)
            ? $request->string('period')->toString()
            : 'today';

        $today = Carbon::today();
        $todayStr = $today->toDateString();
        $selectedMonth = $today->format('Y-m');
        $availableMonths = [];

        $selectedDate = $request->string('date')->toString() ?: $todayStr;
        $selectedFrom = $request->string('from_date')->toString() ?: $today->copy()->subDays(6)->toDateString();
        $selectedTo = $request->string('to_date')->toString() ?: $todayStr;

        if ($period === 'date') {
            $d = Carbon::parse($selectedDate);
            $fromDate = $d->toDateString();
            $toDate = $d->toDateString();
            $periodLabel = $d->format('F j, Y');
        } elseif ($period === 'range') {
            $dFrom = Carbon::parse($selectedFrom);
            $dTo = Carbon::parse($selectedTo);
            if ($dFrom->gt($dTo)) {
                [$dFrom, $dTo] = [$dTo, $dFrom];
            }
            $fromDate = $dFrom->toDateString();
            $toDate = $dTo->toDateString();
            $periodLabel = $dFrom->format('M j, Y').' – '.$dTo->format('M j, Y');
        } elseif ($period === 'month') {
            $saleDates = Sale::selectRaw('DATE(business_date) as d')->distinct();
            $expenseDates = Expense::selectRaw('DATE(date_incurred) as d')->distinct();
            $availableMonths = $saleDates->union($expenseDates)->toBase()->pluck('d')
                ->filter()->map(fn (string $date): string => substr($date, 0, 7))
                ->push($selectedMonth)->unique()->sortDesc()->values()->all();
            $requestedMonth = $request->query('month');
            if (in_array($requestedMonth, $availableMonths, true)) {
                $selectedMonth = $requestedMonth;
            }
            $monthStart = Carbon::createFromFormat('!Y-m', $selectedMonth);
            $fromDate = $monthStart->toDateString();
            $toDate = $monthStart->copy()->endOfMonth()->toDateString();
            $periodLabel = $monthStart->format('F Y');
        } elseif ($period === 'year') {
            $fromDate = $today->copy()->startOfYear()->toDateString();
            $toDate = $today->copy()->endOfYear()->toDateString();
            $periodLabel = $today->format('Y');
        } else {
            $fromDate = $todayStr;
            $toDate = $todayStr;
            $periodLabel = $today->format('F j, Y');
        }

        $summary = $this->analytics->periodSummary($fromDate, $toDate);
        $cashFlowAccounts = $this->analytics->cashFlowAccounts($fromDate, $toDate);

        $accounts = collect($cashFlowAccounts)->map(fn ($acc) => [
            'id' => $acc['id'],
            'name' => $acc['name'],
            'account_holder_name' => $acc['account_holder_name'] ?? null,
            'account_number' => $acc['account_number'] ?? null,
            'type' => $acc['type'],
            'opening_balance' => round((float) ($acc['opening_balance'] ?? 0), 2),
            'money_in' => round((float) ($acc['money_in'] ?? 0), 2),
            'money_out' => round((float) ($acc['money_out'] ?? 0), 2),
            'balance' => round((float) ($acc['closing_balance'] ?? $acc['current_balance'] ?? $acc['ending_balance'] ?? 0), 2),
        ])->values();

        $totalBeginningCash = round((float) $accounts->sum('opening_balance'), 2);
        $totalCashAvailable = round((float) $accounts->sum('balance'), 2);

        $inventoryItems = InventoryItem::where('is_active', true)->get();
        $onHandValue = round((float) $inventoryItems->sum(fn (InventoryItem $i) => max(0, (float) $i->stock_qty) * max(0, (float) $i->weighted_avg_cost)), 2);
        $outOfStockItems = $inventoryItems->filter(fn (InventoryItem $i) => (float) $i->stock_qty <= 0);
        $lowStockItems = $inventoryItems->filter(fn (InventoryItem $i) => (float) $i->stock_qty > 0 && (float) $i->stock_qty <= (float) $i->low_stock_threshold);

        $attentionItems = $inventoryItems
            ->filter(fn (InventoryItem $i) => (float) $i->stock_qty <= (float) $i->low_stock_threshold)
            ->sortBy('stock_qty')
            ->take(5)
            ->map(fn (InventoryItem $i) => [
                'id' => $i->id,
                'name' => $i->name,
                'stock_qty' => round((float) $i->stock_qty, 2),
                'recipe_unit' => $i->recipe_unit,
                'low_stock_threshold' => round((float) $i->low_stock_threshold, 2),
                'is_out' => (float) $i->stock_qty <= 0,
            ])
            ->values();

        $sevenStart = $today->copy()->subDays(6);
        $dailyRows = Sale::query()
            ->where('status', '!=', 'voided')
            ->whereBetween('business_date', [$sevenStart->toDateString(), $todayStr])
            ->select(
                'business_date',
                DB::raw('COUNT(*) as orders'),
                DB::raw('COALESCE(SUM(net_sales), 0) as net_sales'),
            )
            ->groupBy('business_date')
            ->get()
            ->keyBy(fn ($r) => Carbon::parse($r->business_date)->toDateString());

        $last7Days = [];
        $sevenDayTotal = 0.0;

        for ($i = 0; $i < 7; $i++) {
            $d = $sevenStart->copy()->addDays($i);
            $dStr = $d->toDateString();
            $row = $dailyRows->get($dStr);
            $daySales = round((float) ($row->net_sales ?? 0), 2);
            $dayOrders = (int) ($row->orders ?? 0);
            $sevenDayTotal += $daySales;
            $last7Days[] = [
                'date' => $dStr,
                'label' => $d->format('M j'),
                'day_short' => $d->format('D'),
                'sales' => $daySales,
                'orders' => $dayOrders,
                'is_today' => $dStr === $todayStr,
            ];
        }

        $recentSales = Sale::query()
            ->where('status', '!=', 'voided')
            ->with(['cashier', 'items'])
            ->latest('business_date')
            ->latest('id')
            ->limit(5)
            ->get()
            ->map(fn (Sale $s) => [
                'id' => $s->id,
                'receipt_number' => $s->receipt_number,
                'business_date' => $s->business_date?->toDateString(),
                'entered_at' => $s->entered_at?->toIso8601String() ?? $s->created_at?->toIso8601String(),
                'cashier_name' => $s->cashier?->name ?? 'Staff',
                'net_sales' => (float) $s->net_sales,
                'items_count' => (int) $s->items->sum('quantity'),
                'items_summary' => $s->items
                    ->map(fn ($i) => "{$i->quantity}× {$i->product_name_snapshot}")
                    ->implode(', '),
            ])
            ->values();

        $totalUsers = User::count();
        $activeUsers = User::where('is_active', true)->count();

        $monthlyBudget = BudgetController::monthlySummary($selectedMonth);

        $unpaidQuery = Expense::where('payment_status', 'unpaid');
        $unpaidExpenses = [
            'count' => (clone $unpaidQuery)->count(),
            'total_amount' => round((float) (clone $unpaidQuery)->sum('amount'), 2),
            'overdue_count' => (clone $unpaidQuery)
                ->whereNotNull('due_date')
                ->whereDate('due_date', '<', $todayStr)
                ->count(),
        ];

        return Inertia::render('Dashboard/Index', [
            'period' => $period,
            'periodLabel' => $periodLabel,
            'availableMonths' => $availableMonths,
            'today' => $todayStr,
            'filters' => [
                'month' => $selectedMonth,
                'date' => $selectedDate,
                'from_date' => $fromDate,
                'to_date' => $toDate,
            ],
            'summary' => [
                'net_sales' => round((float) ($summary['net_sales'] ?? 0), 2),
                'gross_sales' => round((float) ($summary['gross_sales'] ?? 0), 2),
                'cogs' => round((float) ($summary['cogs'] ?? 0), 2),
                'gross_profit' => round((float) ($summary['gross_profit'] ?? 0), 2),
                'gross_margin' => round((float) ($summary['gross_margin'] ?? 0), 1),
                'operating_expenses' => round((float) ($summary['operating_expenses'] ?? 0), 2),
                'operating_profit' => round((float) ($summary['operating_profit'] ?? 0), 2),
                'profit_goal' => round((float) ($summary['profit_goal'] ?? 0), 2),
                'profit_goal_variance' => round((float) ($summary['profit_goal_variance'] ?? 0), 2),
                'sale_count' => (int) ($summary['sale_count'] ?? 0),
                'expense_count' => count($summary['included_expenses'] ?? []),
                'top_products' => collect($summary['top_by_quantity'] ?? [])->take(5)->values(),
            ],
            'cash' => [
                'beginning_balance' => $totalBeginningCash,
                'total_available' => $totalCashAvailable,
                'money_in' => round((float) ($summary['consolidated_cash_in'] ?? 0), 2),
                'money_out' => round((float) ($summary['consolidated_cash_out'] ?? 0), 2),
                'net_cash_flow' => round((float) ($summary['net_cash_flow'] ?? 0), 2),
                'accounts' => $accounts,
            ],
            'inventory' => [
                'active_count' => $inventoryItems->count(),
                'on_hand_value' => $onHandValue,
                'low_stock_count' => $lowStockItems->count(),
                'out_of_stock_count' => $outOfStockItems->count(),
                'attention_items' => $attentionItems,
            ],
            'staff' => [
                'total' => $totalUsers,
                'active' => $activeUsers,
            ],
            'last7Days' => $last7Days,
            'sevenDayTotal' => round($sevenDayTotal, 2),
            'forecast' => $this->analytics->salesForecast(),
            'recentSales' => $recentSales,
            'monthlyBudget' => $monthlyBudget,
            'unpaidExpenses' => $unpaidExpenses,
        ]);
    }
}
