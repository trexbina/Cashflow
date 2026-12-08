<?php

namespace App\Services;

use App\Models\CashMovement;
use App\Models\Expense;
use App\Models\PaymentAccount;
use App\Models\Product;
use App\Models\Refund;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SalePayment;
use App\Models\Shift;
use App\Models\ShopSetting;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class AnalyticsService
{
    /**
     * @return array{weeks: int, total: float, previous_week: float, days: list<array{date: string, label: string, estimate: float}>}|null
     */
    public function salesForecast(): ?array
    {
        $today = Carbon::today();
        $sales = Sale::where('status', '!=', 'voided')->where('business_date', '<', $today->toDateString());
        $firstSale = (clone $sales)->min('business_date');
        $weeks = $firstSale ? min(4, intdiv((int) Carbon::parse($firstSale)->startOfDay()->diffInDays($today), 7)) : 0;
        if ($weeks < 2) {
            return null;
        }

        $start = $today->copy()->subWeeks($weeks)->toDateString();
        $dailySales = $sales->where('business_date', '>=', $start)
            ->selectRaw('DATE(business_date) as day, SUM(gross_sales - discount_amount) as amount')
            ->groupByRaw('DATE(business_date)')->toBase()->pluck('amount', 'day');
        $dailyRefunds = Refund::whereRelation('sale', 'status', '!=', 'voided')
            ->where('business_date', '>=', $start)->where('business_date', '<', $today->toDateString())
            ->selectRaw('DATE(business_date) as day, SUM(amount) as amount')
            ->groupByRaw('DATE(business_date)')->toBase()->pluck('amount', 'day');

        $days = [];
        $previousWeek = 0.0;
        for ($offset = 0; $offset < 7; $offset++) {
            $date = $today->copy()->addDays($offset);
            $weekdayTotal = 0.0;
            for ($week = 1; $week <= $weeks; $week++) {
                $day = $date->copy()->subWeeks($week)->toDateString();
                $actual = (float) $dailySales->get($day, 0) - (float) $dailyRefunds->get($day, 0);
                $weekdayTotal += $actual;
                if ($week === 1) {
                    $previousWeek += $actual;
                }
            }
            $days[] = ['date' => $date->toDateString(), 'label' => $date->format('D, M j'), 'estimate' => round($weekdayTotal / $weeks, 2)];
        }

        return ['weeks' => $weeks, 'total' => round(array_sum(array_column($days, 'estimate')), 2), 'previous_week' => round($previousWeek, 2), 'days' => $days];
    }

    private function profitTarget(ShopSetting $settings, Carbon $start, Carbon $end, float $expenses): float
    {
        $fixed = $settings->profit_goal_amount * $this->goalUnits($settings->profit_goal_period ?? 'monthly', $start, $end);

        return round($fixed, 2);
    }

    public function goalUnits(string $period, Carbon $start, Carbon $end): float
    {
        $days = $start->diffInDays($end) + 1;

        if ($period === 'yearly') {
            return $days / 360;
        }

        if ($period === 'monthly') {
            return $days / 30;
        }

        return (float) $days;
    }

    public function calculateExpectedDrawerCash(Shift $shift): float
    {
        $drawerAccountIds = PaymentAccount::where('type', 'drawer')->pluck('id');
        if ($drawerAccountIds->isEmpty()) {
            return round((float) $shift->opening_float, 2);
        }

        $in = (float) CashMovement::where('shift_id', $shift->id)
            ->whereIn('payment_account_id', $drawerAccountIds)
            ->where('direction', 'in')
            ->sum('amount');

        $out = (float) CashMovement::where('shift_id', $shift->id)
            ->whereIn('payment_account_id', $drawerAccountIds)
            ->where('direction', 'out')
            ->sum('amount');

        return round((float) $shift->opening_float + $in - $out, 2);
    }

    public function shiftSummary(Shift $shift): array
    {
        $sales = Sale::where('shift_id', $shift->id)
            ->where('status', '!=', 'voided')
            ->with(['payments.paymentAccount'])
            ->get();

        $refunds = Refund::whereRelation('sale', 'status', '!=', 'voided')->where('shift_id', $shift->id)->get();

        $grossSales = round((float) $sales->sum('gross_sales'), 2);
        $discounts = round((float) $sales->sum('discount_amount'), 2);
        $taxCollected = round((float) $sales->sum('tax_amount'), 2);
        $salesReturns = round((float) $refunds->sum('amount'), 2);
        $netSales = round($grossSales - $discounts - $salesReturns, 2);

        $rawCogs = (float) $sales->sum('total_cogs');
        $recoveredCogs = (float) $refunds->sum('recovered_cogs');
        $cogs = round(max(0, $rawCogs - $recoveredCogs), 2);
        $grossProfit = round($netSales - $cogs, 2);

        $shiftExpensesCollection = Expense::with('category')
            ->where('shift_id', $shift->id)
            ->get();
        $shiftExpenses = round((float) $shiftExpensesCollection->sum('amount'), 2);

        // Shared daily expenses (same business date, not assigned to a specific shift)
        $excludedShared = Expense::with('category')
            ->whereDate('date_incurred', $shift->business_date->toDateString())
            ->whereNull('shift_id')
            ->get()
            ->map(fn (Expense $e) => [
                'id' => $e->id,
                'title' => $e->title,
                'category' => $e->category?->name ?? 'General',
                'amount' => (float) $e->amount,
                'allocation_rule' => $e->allocation_rule,
            ])
            ->values()
            ->all();

        $operatingProfit = round($grossProfit - $shiftExpenses, 2);

        $hasMissingCost = $sales->contains(fn (Sale $s) => (bool) $s->has_missing_cost);
        $isProvisional = $hasMissingCost || count($excludedShared) > 0;
        $provisionalReasons = [];
        if ($hasMissingCost) {
            $provisionalReasons[] = 'One or more items sold have missing recipe or ingredient cost.';
        }
        if (count($excludedShared) > 0) {
            $provisionalReasons[] = 'Shared daily operating expenses are excluded from individual shift results and counted once in the daily report.';
        }

        // Sales by payment method
        $saleIds = $sales->pluck('id');
        $byPayment = SalePayment::whereIn('sale_id', $saleIds)
            ->with('paymentAccount')
            ->get()
            ->groupBy('payment_account_id')
            ->map(function (Collection $group) {
                $acc = $group->first()->paymentAccount;

                return [
                    'account_id' => $acc->id,
                    'account_name' => $acc->name,
                    'account_type' => $acc->type,
                    'amount' => round((float) $group->sum('amount'), 2),
                ];
            })
            ->values()
            ->all();

        $expectedDrawerCash = $this->calculateExpectedDrawerCash($shift);
        $actualDrawerCash = $shift->actual_drawer_cash !== null ? round((float) $shift->actual_drawer_cash, 2) : null;
        $variance = $actualDrawerCash !== null ? round($actualDrawerCash - $expectedDrawerCash, 2) : null;

        $dailyGoal = $this->profitTarget(ShopSetting::current(), $shift->business_date, $shift->business_date, $shiftExpenses);
        $goalVariance = round($operatingProfit - $dailyGoal, 2);

        return [
            'shift_id' => $shift->id,
            'business_date' => $shift->business_date->toDateString(),
            'shift_label' => $shift->shift_label,
            'status' => $shift->status,
            'is_revised' => (bool) $shift->is_revised,
            'revised_reason' => $shift->revised_reason,
            'sale_count' => $sales->count(),
            'gross_sales' => $grossSales,
            'discounts' => $discounts,
            'sales_returns' => $salesReturns,
            'tax_collected' => $taxCollected,
            'net_sales' => $netSales,
            'cogs' => $cogs,
            'gross_profit' => $grossProfit,
            'operating_expenses' => $shiftExpenses,
            'operating_profit' => $operatingProfit,
            'daily_profit_goal' => $dailyGoal,
            'profit_goal_variance' => $goalVariance,
            'is_provisional' => $isProvisional,
            'provisional_reasons' => $provisionalReasons,
            'excluded_shared_expenses' => $excludedShared,
            'sales_by_payment' => $byPayment,
            'opening_float' => round((float) $shift->opening_float, 2),
            'expected_drawer_cash' => $expectedDrawerCash,
            'actual_drawer_cash' => $actualDrawerCash,
            'cash_variance' => $variance,
        ];
    }

    /**
     * Computes operating profit/loss & cash flow directly from underlying records
     * so overlapping shifts and daily summaries can never be counted twice.
     */
    public function periodSummary(string $fromDate, string $toDate, ?int $shiftId = null, bool $withExpenseDays = false): array
    {
        $salesQuery = Sale::query()
            ->where('status', '!=', 'voided')
            ->whereBetween('business_date', [$fromDate, $toDate]);
        if ($shiftId) {
            $salesQuery->where('shift_id', $shiftId);
        }
        $sales = $salesQuery->get();
        $saleIds = $sales->pluck('id');

        $refundsQuery = Refund::whereRelation('sale', 'status', '!=', 'voided')->whereBetween('business_date', [$fromDate, $toDate]);
        if ($shiftId) {
            $refundsQuery->where('shift_id', $shiftId);
        }
        $refunds = $refundsQuery->get();

        $grossSales = round((float) $sales->sum('gross_sales'), 2);
        $discounts = round((float) $sales->sum('discount_amount'), 2);
        $taxCollected = round((float) $sales->sum('tax_amount'), 2);
        $salesReturns = round((float) $refunds->sum('amount'), 2);
        $netSales = round($grossSales - $discounts - $salesReturns, 2);

        $cogs = round(max(0, (float) $sales->sum('total_cogs') - (float) $refunds->sum('recovered_cogs')), 2);
        $grossProfit = round($netSales - $cogs, 2);
        $grossMargin = $netSales > 0 ? round(($grossProfit / $netSales) * 100, 1) : 0.0;

        // Operating expenses for the period (handling explicit daily spread allocation)
        $periodStart = Carbon::parse($fromDate)->startOfDay();
        $periodEnd = Carbon::parse($toDate)->startOfDay();

        $inPeriod = fn ($q) => $q->whereBetween('allocation_date', [$fromDate, $toDate]);
        $expensesQuery = Expense::with(['category', 'allocations' => $inPeriod])
            ->where(fn ($q) => $q->whereHas('allocations', $inPeriod)
                ->orWhere(fn ($legacy) => $legacy->doesntHave('allocations')
                    ->where('date_incurred', '<=', $toDate)
                    ->where(fn ($dates) => $dates->where('date_incurred', '>=', $fromDate)
                        ->orWhere('allocation_rule', 'spread_daily'))));
        if ($shiftId) {
            $expensesQuery->where('shift_id', $shiftId);
        }
        $allExpenses = $expensesQuery->get();

        $operatingExpenses = 0.0;
        $includedExpenses = [];
        $expenseDays = [];
        $addDay = function (string $date, float $amount) use (&$expenseDays): void {
            $expenseDays[$date] = round(($expenseDays[$date] ?? 0) + $amount, 2);
        };

        foreach ($allExpenses as $exp) {
            // Prefer exact penny-accurate ExpenseAllocation rows when present
            $allocs = $exp->allocations;

            if ($allocs->isNotEmpty()) {
                if ($withExpenseDays) {
                    foreach ($allocs as $allocation) {
                        $addDay($allocation->allocation_date->toDateString(), $allocation->amount);
                    }
                }
                $allocated = round((float) $allocs->sum('amount'), 2);
                $operatingExpenses += $allocated;
                $includedExpenses[] = [
                    'id' => $exp->id,
                    'title' => $exp->title,
                    'category' => $exp->category?->name ?? 'General',
                    'date_incurred' => $exp->date_incurred->toDateString(),
                    'full_amount' => (float) $exp->amount,
                    'period_amount' => $allocated,
                    'allocation_note' => $allocs->count() > 1 || $allocated < (float) $exp->amount
                        ? "Allocated share ({$allocs->count()} day(s))"
                        : null,
                ];

                continue;
            }

            $incurred = Carbon::parse($exp->date_incurred)->startOfDay();
            if (! $shiftId && $exp->allocation_rule === 'spread_daily' && $exp->allocation_days > 1) {
                $allocStart = $incurred->copy();
                $allocEnd = $incurred->copy()->addDays($exp->allocation_days - 1);
                $overlapStart = $allocStart->greaterThan($periodStart) ? $allocStart : $periodStart;
                $overlapEnd = $allocEnd->lessThan($periodEnd) ? $allocEnd : $periodEnd;

                if ($overlapStart->lte($overlapEnd)) {
                    $overlapDays = $overlapStart->diffInDays($overlapEnd) + 1;
                    $share = $exp->amount / $exp->allocation_days;
                    $offset = (int) $allocStart->diffInDays($overlapStart);
                    // Cumulative rounding makes adjacent periods add up to the original bill.
                    $allocated = round($share * ($offset + $overlapDays), 2) - round($share * $offset, 2);
                    if ($withExpenseDays) {
                        for ($day = $overlapStart->copy(); $day->lte($overlapEnd); $day->addDay(), $offset++) {
                            $addDay($day->toDateString(), round($share * ($offset + 1), 2) - round($share * $offset, 2));
                        }
                    }
                    $operatingExpenses += $allocated;
                    $includedExpenses[] = [
                        'id' => $exp->id,
                        'title' => $exp->title,
                        'category' => $exp->category?->name ?? 'General',
                        'date_incurred' => $exp->date_incurred->toDateString(),
                        'full_amount' => (float) $exp->amount,
                        'period_amount' => $allocated,
                        'allocation_note' => "{$overlapDays}/{$exp->allocation_days} days allocated",
                    ];
                }
            } else {
                if ($incurred->betweenIncluded($periodStart, $periodEnd)) {
                    if ($withExpenseDays) {
                        $addDay($incurred->toDateString(), $exp->amount);
                    }
                    $operatingExpenses += (float) $exp->amount;
                    $includedExpenses[] = [
                        'id' => $exp->id,
                        'title' => $exp->title,
                        'category' => $exp->category?->name ?? 'General',
                        'date_incurred' => $exp->date_incurred->toDateString(),
                        'full_amount' => (float) $exp->amount,
                        'period_amount' => (float) $exp->amount,
                        'allocation_note' => null,
                    ];
                }
            }
        }

        $operatingExpenses = round($operatingExpenses, 2);
        $operatingProfit = round($grossProfit - $operatingExpenses, 2);
        $hasMissingCost = $sales->contains(fn (Sale $s) => (bool) $s->has_missing_cost)
            || $allExpenses->contains(fn (Expense $e) => (bool) $e->is_estimated);

        $settings = ShopSetting::current();
        $profitGoal = $this->profitTarget($settings, $periodStart, $periodEnd, $operatingExpenses);
        $profitGoalVariance = round($operatingProfit - $profitGoal, 2);

        // Best-selling by quantity & highest gross profit by amount
        $items = SaleItem::whereIn('sale_id', $saleIds)->get();
        $productCategoriesById = Product::whereIn('id', $items->pluck('product_id')->filter()->unique())
            ->pluck('category', 'id');

        $productStats = $items->groupBy('product_name_snapshot')->map(function (Collection $group, string $name) use ($productCategoriesById) {
            $qty = (int) $group->sum('quantity');
            $revenue = round((float) $group->sum('line_total'), 2);
            $cost = round((float) $group->sum('line_cogs'), 2);
            $gp = round($revenue - $cost, 2);
            $productId = $group->pluck('product_id')->filter()->first();
            $category = $productId ? ($productCategoriesById[$productId] ?? 'Uncategorized') : 'Uncategorized';

            return [
                'product_name' => $name,
                'category' => $category,
                'quantity' => $qty,
                'net_sales' => $revenue,
                'cogs' => $cost,
                'gross_profit' => $gp,
            ];
        })->values();

        $topByQty = $productStats->sortByDesc('quantity')->values()->all();
        $topByProfit = $productStats->sortByDesc('gross_profit')->take(8)->values()->all();

        // Consolidated cash flow (EXCLUDING internal transfers)
        $cashQuery = CashMovement::whereBetween('business_date', [$fromDate, $toDate]);
        if ($shiftId) {
            $cashQuery->where('shift_id', $shiftId);
        }
        $movements = $cashQuery->get();

        $consolidatedIn = round((float) $movements
            ->where('direction', 'in')
            ->whereNotIn('movement_type', ['transfer_in', 'transfer_out'])
            ->sum('amount'), 2);

        $consolidatedOut = round((float) $movements
            ->where('direction', 'out')
            ->whereNotIn('movement_type', ['transfer_in', 'transfer_out'])
            ->sum('amount'), 2);

        $netCashFlow = round($consolidatedIn - $consolidatedOut, 2);

        // Daily breakdown for chart/table (covers full period including Year & Custom ranges)
        $dailyRows = [];
        $activeDates = $sales->map(fn (Sale $s) => $s->business_date->toDateString())
            ->merge($refunds->map(fn (Refund $r) => $r->business_date->toDateString()))
            ->unique()
            ->sort()
            ->values();

        foreach ($activeDates as $d) {
            $daySales = $sales->filter(fn (Sale $s) => $s->business_date->toDateString() === $d);
            $dayRefunds = $refunds->filter(fn (Refund $r) => $r->business_date->toDateString() === $d);
            $dNet = round((float) $daySales->sum('gross_sales') - (float) $daySales->sum('discount_amount') - (float) $dayRefunds->sum('amount'), 2);
            $dCogs = round(max(0, (float) $daySales->sum('total_cogs') - (float) $dayRefunds->sum('recovered_cogs')), 2);
            $dGp = round($dNet - $dCogs, 2);
            if ($dNet != 0 || $dCogs > 0) {
                $dailyRows[] = [
                    'date' => $d,
                    'net_sales' => $dNet,
                    'cogs' => $dCogs,
                    'gross_profit' => $dGp,
                    'sale_count' => $daySales->count(),
                ];
            }
        }

        // Hourly breakdown for single-day / shift view (real sale timestamps)
        $hourlyRows = [];
        if ($fromDate === $toDate) {
            $byHour = [];
            foreach ($sales as $s) {
                $ts = $s->entered_at ?? $s->created_at;
                $hour = $ts ? (int) $ts->format('G') : 12;
                $net = (float) $s->gross_sales - (float) $s->discount_amount;
                $byHour[$hour] = ($byHour[$hour] ?? 0.0) + $net;
            }
            ksort($byHour);
            foreach ($byHour as $hour => $val) {
                $hourlyRows[] = [
                    'hour' => $hour,
                    'label' => Carbon::createFromTime($hour, 0)->format('g A'),
                    'net_sales' => round($val, 2),
                ];
            }
        }

        // Monthly breakdown for Year view (Jan–Dec)
        $monthlyRows = [];
        $monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        $byMonth = array_fill(1, 12, 0.0);
        foreach ($sales as $s) {
            $m = (int) $s->business_date->format('n');
            $byMonth[$m] += (float) $s->gross_sales - (float) $s->discount_amount;
        }
        foreach ($refunds as $r) {
            $m = (int) $r->business_date->format('n');
            $byMonth[$m] -= (float) $r->amount;
        }
        for ($m = 1; $m <= 12; $m++) {
            $monthlyRows[] = [
                'month' => $m,
                'label' => $monthNames[$m - 1],
                'net_sales' => round($byMonth[$m], 2),
            ];
        }

        return [
            'from_date' => $fromDate,
            'to_date' => $toDate,
            'shift_id' => $shiftId,
            'sale_count' => $sales->count(),
            'gross_sales' => $grossSales,
            'discounts' => $discounts,
            'sales_returns' => $salesReturns,
            'tax_collected' => $taxCollected,
            'net_sales' => $netSales,
            'cogs' => $cogs,
            'gross_profit' => $grossProfit,
            'gross_margin' => $grossMargin,
            'operating_expenses' => $operatingExpenses,
            'operating_profit' => $operatingProfit,
            'profit_goal' => $profitGoal,
            'profit_goal_variance' => $profitGoalVariance,
            'is_provisional' => $hasMissingCost,
            'consolidated_cash_in' => $consolidatedIn,
            'consolidated_cash_out' => $consolidatedOut,
            'net_cash_flow' => $netCashFlow,
            'top_by_quantity' => $topByQty,
            'top_by_profit' => $topByProfit,
            'included_expenses' => $includedExpenses,
            'expense_days' => $expenseDays,
            'daily_breakdown' => $dailyRows,
            'hourly_breakdown' => $hourlyRows,
            'monthly_breakdown' => $monthlyRows,
        ];
    }

    public function cashFlowAccounts(string $fromDate, string $toDate): array
    {
        $accounts = PaymentAccount::where('is_active', true)->orderBy('sort_order')->get();
        $result = [];

        foreach ($accounts as $acc) {
            $priorIn = (float) CashMovement::where('payment_account_id', $acc->id)
                ->whereDate('business_date', '<', $fromDate)
                ->where('direction', 'in')
                ->sum('amount');
            $priorOut = (float) CashMovement::where('payment_account_id', $acc->id)
                ->whereDate('business_date', '<', $fromDate)
                ->where('direction', 'out')
                ->sum('amount');
            $opening = round((float) $acc->opening_balance + $priorIn - $priorOut, 2);

            $periodIn = round((float) CashMovement::where('payment_account_id', $acc->id)
                ->whereBetween('business_date', [$fromDate, $toDate])
                ->where('direction', 'in')
                ->sum('amount'), 2);
            $periodOut = round((float) CashMovement::where('payment_account_id', $acc->id)
                ->whereBetween('business_date', [$fromDate, $toDate])
                ->where('direction', 'out')
                ->sum('amount'), 2);
            $closing = round($opening + $periodIn - $periodOut, 2);

            $result[] = [
                'id' => $acc->id,
                'name' => $acc->name,
                'account_holder_name' => $acc->account_holder_name,
                'account_number' => $acc->account_number,
                'code' => $acc->code,
                'type' => $acc->type,
                'opening_balance' => $opening,
                'money_in' => $periodIn,
                'money_out' => $periodOut,
                'closing_balance' => $closing,
            ];
        }

        return $result;
    }
}
