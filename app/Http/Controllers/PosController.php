<?php

namespace App\Http\Controllers;

use App\Models\Addon;
use App\Models\AuditLog;
use App\Models\CashMovement;
use App\Models\Expense;
use App\Models\PaymentAccount;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Shift;
use App\Models\ShopSetting;
use App\Models\User;
use App\Services\AnalyticsService;
use App\Services\SalesService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class PosController extends Controller
{
    public function __construct(
        private SalesService $salesService,
        private AnalyticsService $analytics,
    ) {}

    public function index(): Response
    {
        $products = Product::where('is_active', true)
            ->orderBy('sort_order')
            ->with(['sizes' => fn ($q) => $q->where('is_active', true)->with(['recipeIngredients.inventoryItem', 'finishedGood'])])
            ->get()
            ->map(function (Product $p) {
                return [
                    'id' => $p->id,
                    'name' => $p->name,
                    'category' => $p->category,
                    'color_tag' => $p->color_tag,
                    'image_url' => $p->image_url,
                    'sizes' => $p->sizes
                        ->sortBy(fn ($s) => match (strtolower($s->size_name)) {
                            'small' => 1,
                            'regular', '12 oz' => 2,
                            'large', '16 oz' => 3,
                            default => 4,
                        })
                        ->map(function ($s) {
                            $cost = $s->computeRecipeCost();

                            return [
                                'id' => $s->id,
                                'size_name' => $s->size_name,
                                'selling_price' => (float) $s->selling_price,
                                'recipe_cost' => round($cost['cost'], 2),
                                'has_missing_cost' => $cost['has_missing_cost'],
                            ];
                        })->values(),
                ];
            });

        $addons = Addon::where('is_active', true)->orderBy('id')->get(['id', 'name', 'selling_price']);
        $accounts = PaymentAccount::where('is_active', true)->orderBy('sort_order')->get(['id', 'name', 'code', 'type']);

        $openShift = Shift::where('status', 'open')->latest('opened_at')->first();
        $openShiftSummary = $openShift ? $this->analytics->shiftSummary($openShift) : null;

        $recentShifts = Shift::with(['opener', 'closer'])
            ->latest('business_date')
            ->latest('id')
            ->limit(15)
            ->get()
            ->map(fn (Shift $s) => [
                'id' => $s->id,
                'business_date' => $s->business_date->toDateString(),
                'shift_label' => $s->shift_label,
                'status' => $s->status,
                'is_revised' => (bool) $s->is_revised,
                'opening_float' => (float) $s->opening_float,
                'expected_drawer_cash' => $s->expected_drawer_cash !== null ? (float) $s->expected_drawer_cash : null,
                'actual_drawer_cash' => $s->actual_drawer_cash !== null ? (float) $s->actual_drawer_cash : null,
                'cash_variance' => $s->cash_variance !== null ? (float) $s->cash_variance : null,
            ]);

        return Inertia::render('Sales/Index', [
            'products' => $products,
            'addons' => $addons,
            'paymentAccounts' => $accounts,
            'openShiftSummary' => $openShiftSummary,
            'recentShifts' => $recentShifts,
            'today' => now()->toDateString(),
        ]);
    }

    public function calendar(Request $request): JsonResponse
    {
        $month = $request->validate(['month' => ['required', 'date_format:Y-m']])['month'];
        $start = Carbon::createFromFormat('!Y-m', $month);
        $summary = $this->analytics->periodSummary($start->toDateString(), $start->copy()->endOfMonth()->toDateString(), withExpenseDays: true);
        $profits = array_map(fn ($expense) => -$expense, $summary['expense_days']);
        foreach ($summary['daily_breakdown'] as $day) {
            $profits[$day['date']] = round(($profits[$day['date']] ?? 0) + $day['gross_profit'], 2);
        }

        return response()->json((object) $profits);
    }

    public function overview(Request $request): Response
    {
        $view = $request->string('view')->toString() ?: 'day';
        if (! in_array($view, ['day', 'range', 'month', 'year'], true)) {
            $view = 'day';
        }

        $today = now()->toDateString();
        $selectedDate = $request->string('date')->toString() ?: $today;
        $fromParam = $request->string('from_date')->toString() ?: now()->subDays(14)->toDateString();
        $toParam = $request->string('to_date')->toString() ?: $today;
        $selectedMonth = $request->string('month')->toString() ?: now()->format('Y-m');
        $selectedYear = $request->string('year')->toString() ?: now()->format('Y');

        if ($view === 'range') {
            $start = Carbon::parse($fromParam)->startOfDay();
            $end = Carbon::parse($toParam)->startOfDay();
            if ($end->lt($start)) {
                [$start, $end] = [$end, $start];
            }
            $fromDate = $start->toDateString();
            $toDate = $end->toDateString();
            $days = $start->diffInDays($end) + 1;
            $periodLabel = $start->format('M j, Y').' – '.$end->format('M j, Y')." ({$days} days)";
        } elseif ($view === 'month') {
            $base = Carbon::createFromFormat('!Y-m', $selectedMonth)->startOfMonth();
            $fromDate = $base->toDateString();
            $toDate = $base->copy()->endOfMonth()->toDateString();
            $periodLabel = $base->format('F Y');
        } elseif ($view === 'year') {
            $base = Carbon::createFromDate((int) $selectedYear, 1, 1);
            $fromDate = $base->copy()->startOfYear()->toDateString();
            $toDate = $base->copy()->endOfYear()->toDateString();
            $periodLabel = "Year {$selectedYear}";
        } else {
            $fromDate = $selectedDate;
            $toDate = $selectedDate;
            $periodLabel = Carbon::parse($selectedDate)->format('F j, Y');
        }

        $summary = $this->analytics->periodSummary($fromDate, $toDate);

        $sales = Sale::with(['items', 'payments.paymentAccount', 'cashier'])
            ->where('status', '!=', 'voided')
            ->whereBetween('business_date', [$fromDate, $toDate])
            ->latest('business_date')
            ->latest('id')
            ->limit(100)
            ->get();

        // Products sold list (with picture, size, quantity, unit price, net sales, Cost of Goods Sale, gross profit)
        $productMeta = Product::all(['id', 'name', 'category', 'image_url'])->keyBy('id');
        $saleIds = $sales->pluck('id');
        $productsSold = SaleItem::whereIn('sale_id', $saleIds)
            ->get()
            ->groupBy(fn (SaleItem $it) => $it->product_name_snapshot.'||'.$it->size_name_snapshot)
            ->map(function ($group) use ($productMeta) {
                /** @var SaleItem $first */
                $first = $group->first();
                $meta = $first->product_id ? $productMeta->get($first->product_id) : null;
                $qty = (int) $group->sum('quantity');
                $netSales = round((float) $group->sum('line_total'), 2);
                $cogs = round((float) $group->sum('line_cogs'), 2);

                return [
                    'key' => $first->product_name_snapshot.'-'.$first->size_name_snapshot,
                    'product_name' => $first->product_name_snapshot,
                    'size_name' => $first->size_name_snapshot,
                    'category' => $meta?->category ?? 'Menu Item',
                    'image_url' => $meta?->image_url ?? null,
                    'unit_price' => (float) $first->unit_price_snapshot,
                    'quantity' => $qty,
                    'net_sales' => $netSales,
                    'cogs' => $cogs,
                    'gross_profit' => round($netSales - $cogs, 2),
                ];
            })
            ->sortByDesc('quantity')
            ->values();

        // Available dates, months, and years from sales and expenses
        $saleDates = Sale::selectRaw('DATE(business_date) as d')->distinct()->pluck('d');
        $expenseDates = Expense::selectRaw('DATE(date_incurred) as d')->distinct()->pluck('d');
        $allDates = $saleDates->merge($expenseDates)->filter()->unique()->sortDesc()->values();

        $availableMonths = $allDates
            ->map(fn ($d) => substr((string) $d, 0, 7))
            ->push(now()->format('Y-m'))
            ->unique()
            ->sortDesc()
            ->values();

        $availableYears = $allDates
            ->map(fn ($d) => substr((string) $d, 0, 4))
            ->push(now()->format('Y'))
            ->unique()
            ->sortDesc()
            ->values();

        return Inertia::render('Sales/Overview', [
            'view' => $view,
            'periodLabel' => $periodLabel,
            'summary' => $summary,
            'sales' => $sales,
            'productsSold' => $productsSold,
            'filters' => [
                'date' => $selectedDate,
                'from_date' => $fromDate,
                'to_date' => $toDate,
                'month' => $selectedMonth,
                'year' => $selectedYear,
            ],
            'availableMonths' => $availableMonths,
            'availableYears' => $availableYears,
            'today' => $today,
        ]);
    }

    public function exportOverview(Request $request, string $format): HttpResponse
    {
        $view = $request->string('view')->toString() ?: 'day';
        $today = now()->toDateString();
        $selectedDate = $request->string('date')->toString() ?: $today;
        $fromParam = $request->string('from_date')->toString() ?: now()->subDays(14)->toDateString();
        $toParam = $request->string('to_date')->toString() ?: $today;
        $selectedMonth = $request->string('month')->toString() ?: now()->format('Y-m');
        $selectedYear = $request->string('year')->toString() ?: now()->format('Y');

        if ($view === 'range') {
            $start = Carbon::parse($fromParam)->startOfDay();
            $end = Carbon::parse($toParam)->startOfDay();
            if ($end->lt($start)) {
                [$start, $end] = [$end, $start];
            }
            $fromDate = $start->toDateString();
            $toDate = $end->toDateString();
            $days = $start->diffInDays($end) + 1;
            $periodLabel = $start->format('M j, Y').' – '.$end->format('M j, Y')." ({$days} days)";
        } elseif ($view === 'month') {
            $base = Carbon::createFromFormat('!Y-m', $selectedMonth)->startOfMonth();
            $fromDate = $base->toDateString();
            $toDate = $base->copy()->endOfMonth()->toDateString();
            $periodLabel = $base->format('F Y');
        } elseif ($view === 'year') {
            $base = Carbon::createFromDate((int) $selectedYear, 1, 1);
            $fromDate = $base->copy()->startOfYear()->toDateString();
            $toDate = $base->copy()->endOfYear()->toDateString();
            $periodLabel = "Year {$selectedYear}";
        } else {
            $fromDate = $selectedDate;
            $toDate = $selectedDate;
            $periodLabel = Carbon::parse($selectedDate)->format('F j, Y');
        }

        $summary = $this->analytics->periodSummary($fromDate, $toDate);
        $sales = Sale::with(['items', 'payments.paymentAccount'])
            ->where('status', '!=', 'voided')
            ->whereBetween('business_date', [$fromDate, $toDate])
            ->latest('business_date')
            ->latest('id')
            ->get();

        $settings = ShopSetting::current();

        if ($format === 'invoice') {
            return response(view('exports.sales-invoice', [
                'shopName' => $settings->shop_name,
                'currencySymbol' => $settings->currency_symbol,
                'periodLabel' => $periodLabel,
                'invoiceNo' => 'INV-'.str_replace('-', '', $fromDate).($fromDate !== $toDate ? '-'.str_replace('-', '', $toDate) : ''),
                'sales' => $sales->sortBy('id')->values(),
            ])->render(), 200, ['Content-Type' => 'text/html; charset=UTF-8']);
        }

        $html = view('exports.sales-overview-report', [
            'shopName' => $settings->shop_name,
            'currencySymbol' => $settings->currency_symbol,
            'currencyCode' => $settings->currency_code,
            'periodLabel' => $periodLabel,
            'summary' => $summary,
            'sales' => $sales,
            'isPdf' => $format === 'pdf',
        ])->render();

        $filenameBase = 'sales-overview-'.$fromDate.'-to-'.$toDate;

        if ($format === 'excel') {
            return response("\xEF\xBB\xBF".$html, 200, [
                'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filenameBase}.xls\"",
            ]);
        }
        if ($format === 'doc') {
            return response("\xEF\xBB\xBF".$html, 200, [
                'Content-Type' => 'application/msword; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filenameBase}.doc\"",
            ]);
        }

        return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    public function clearDay(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can clear sales for a date.');
        }

        $validated = $request->validate([
            'business_date' => ['required', 'date'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $date = $validated['business_date'];
        $reason = trim((string) ($validated['reason'] ?? '')) ?: "Cleared sales for {$date} (moved to Recycle Bin)";

        $count = DB::transaction(function () use ($date, $reason, $user) {
            $sales = Sale::whereDate('business_date', $date)->get();
            foreach ($sales as $sale) {
                CashMovement::where('source_type', 'sale')
                    ->where('source_id', $sale->id)
                    ->delete();

                $sale->delete();

                AuditLog::create([
                    'user_id' => $user->id,
                    'action' => 'sales_cleared_to_recycle',
                    'auditable_type' => 'sale',
                    'auditable_id' => $sale->id,
                    'reason' => "{$sale->receipt_number} ({$date}): {$reason}",
                ]);
            }

            return $sales->count();
        });

        if ($count === 0) {
            return back()->with('warning', "No sales found on {$date} to clear.");
        }

        return back()->with('success', "Moved {$count} sale(s) from {$date} to Recycle Bin. You can restore them anytime in Recycle.");
    }

    public function checkDuplicate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'business_date' => ['required', 'date'],
            'total_collected' => ['required', 'numeric', 'min:0'],
            'notebook_reference' => ['nullable', 'string', 'max:100'],
        ]);

        $matches = $this->salesService->findLikelyDuplicates(
            $validated['business_date'],
            (float) $validated['total_collected'],
            $validated['notebook_reference'] ?? null
        );

        return response()->json(['matches' => $matches]);
    }

    public function storeSale(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        $settings = ShopSetting::current();

        $validated = $request->validate([
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'entry_source' => ['required', 'in:pos,notebook'],
            'business_date' => ['required', 'date'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'cashier_id' => ['nullable', 'exists:users,id'],
            'notebook_reference' => ['nullable', 'string', 'max:100'],
            'order_discount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_size_id' => ['required', 'exists:product_sizes,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.line_discount' => ['nullable', 'numeric', 'min:0'],
            'items.*.addon_ids' => ['nullable', 'array'],
            'items.*.addon_ids.*' => ['integer', 'exists:addons,id'],
            'payments' => ['required', 'array', 'min:1'],
            'payments.*.payment_account_id' => ['required', 'exists:payment_accounts,id'],
            'payments.*.amount' => ['required', 'numeric', 'min:0.01'],
        ]);

        if ($validated['entry_source'] === 'notebook' && ! $user->isOwner() && ! $settings->cashier_can_enter_notebook) {
            return back()->with('error', 'Cashiers are not allowed to enter notebook sales. Ask the Owner.');
        }

        $sale = $this->salesService->recordSale($validated, $user);

        return back()->with('success', "Sale {$sale->receipt_number} saved ({$settings->currency_symbol}".number_format($sale->total_collected, 2).').');
    }

    public function openShift(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();

        if (Shift::where('status', 'open')->exists()) {
            return back()->with('error', 'A shift is already open. Close it before opening a new one.');
        }

        $validated = $request->validate([
            'business_date' => ['required', 'date'],
            'shift_label' => ['required', 'string', 'max:60'],
            'opening_float' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $shift = Shift::create([
            'business_date' => $validated['business_date'],
            'shift_label' => $validated['shift_label'],
            'opened_by' => $user->id,
            'opened_at' => now(),
            'status' => 'open',
            'opening_float' => round((float) $validated['opening_float'], 2),
            'notes' => $validated['notes'] ?? null,
        ]);

        AuditLog::create([
            'user_id' => $user->id,
            'action' => 'shift_opened',
            'auditable_type' => 'shift',
            'auditable_id' => $shift->id,
            'after_state' => $shift->toArray(),
        ]);

        return back()->with('success', "Opened {$shift->shift_label} with float ".number_format($shift->opening_float, 2).'.');
    }

    public function closeShift(Request $request, Shift $shift): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();

        if ($shift->status === 'closed') {
            return back()->with('error', 'This shift is already closed.');
        }

        $validated = $request->validate([
            'actual_drawer_cash' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $expected = $this->analytics->calculateExpectedDrawerCash($shift);
        $actual = round((float) $validated['actual_drawer_cash'], 2);
        $variance = round($actual - $expected, 2);

        $before = $shift->toArray();
        $shift->update([
            'status' => 'closed',
            'closed_by' => $user->id,
            'closed_at' => now(),
            'expected_drawer_cash' => $expected,
            'actual_drawer_cash' => $actual,
            'cash_variance' => $variance,
            'notes' => $validated['notes'] ?? $shift->notes,
        ]);

        AuditLog::create([
            'user_id' => $user->id,
            'action' => 'shift_closed',
            'auditable_type' => 'shift',
            'auditable_id' => $shift->id,
            'before_state' => $before,
            'after_state' => $shift->fresh()->toArray(),
        ]);

        $varianceLabel = $variance < 0
            ? 'shortage of '.number_format(abs($variance), 2)
            : ($variance > 0 ? 'overage of '.number_format($variance, 2) : 'exact match');

        return back()->with('success', "Closed {$shift->shift_label}. Expected ".number_format($expected, 2).', counted '.number_format($actual, 2)." ({$varianceLabel}).");
    }

    public function switchUser(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'user_id' => ['required', 'exists:users,id'],
        ]);

        $target = User::findOrFail($validated['user_id']);
        Auth::login($target);

        return back()->with('success', "Switched active user to {$target->name} ({$target->role}).");
    }
}
