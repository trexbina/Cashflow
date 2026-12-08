<?php

namespace App\Http\Controllers;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\PaymentAccount;
use App\Models\Shift;
use App\Models\ShopSetting;
use App\Services\AnalyticsService;
use App\Services\ExpenseService;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ExpenseController extends Controller
{
    public function __construct(
        private ExpenseService $expenseService,
        private AnalyticsService $analytics,
    ) {}

    public function index(Request $request): Response|RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user || ! $user->hasPermission('can_access_finance')) {
            return redirect()->route('sales.index')->with('error', 'You do not have permission to access Finance.');
        }

        $filters = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
            'end' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:date'],
            'period' => ['sometimes', 'in:day,month,year,range'],
        ]);
        $selectedDate = $filters['date'] ?? now()->toDateString();
        $period = $filters['period'] ?? 'day';
        $anchor = Carbon::parse($selectedDate);
        [$from, $to] = match ($period) {
            'month' => [$anchor->copy()->startOfMonth()->toDateString(), $anchor->copy()->endOfMonth()->toDateString()],
            'year' => [$anchor->copy()->startOfYear()->toDateString(), $anchor->copy()->endOfYear()->toDateString()],
            'range' => [$selectedDate, $filters['end'] ?? $selectedDate],
            default => [$selectedDate, $selectedDate],
        };

        $expenses = Expense::with(['category', 'paymentAccount', 'shift', 'recorder', 'allocations'])
            ->latest('date_incurred')
            ->latest('id')
            ->where(fn ($q) => $q->whereBetween('date_incurred', [$from, $to])->orWhereBetween('date_paid', [$from, $to]))
            ->get();

        $unpaidExpenses = Expense::with(['category', 'shift'])
            ->where('payment_status', 'unpaid')
            ->orderBy('date_incurred')
            ->get();

        $dailySummary = $this->analytics->periodSummary($from, $to, withExpenseDays: in_array($period, ['month', 'year'], true));
        $breakdown = [];
        if ($period === 'month' || $period === 'year') {
            for ($day = Carbon::parse($from); $day->toDateString() <= $to; $day->addDay()) {
                $key = $period === 'year' ? $day->format('Y-m') : $day->toDateString();
                $breakdown[$key] = round(($breakdown[$key] ?? 0) + ($dailySummary['expense_days'][$day->toDateString()] ?? 0), 2);
            }
        }
        unset($dailySummary['expense_days']);

        $paidTodayTotal = round((float) Expense::where('payment_status', 'paid')
            ->whereBetween('date_paid', [$from, $to])
            ->sum('amount'), 2);

        $stillOwedTotal = round((float) $unpaidExpenses->sum('amount'), 2);

        $goalUnits = [
            'daily' => ['daily' => 1.0, 'monthly' => 30.0, 'yearly' => 360.0],
            'monthly' => ['daily' => 1 / 30, 'monthly' => 1.0, 'yearly' => 12.0],
            'yearly' => ['daily' => 1 / 360, 'monthly' => 1 / 12, 'yearly' => 1.0],
        ];

        $monthStart = $anchor->copy()->startOfMonth()->toDateString();
        $monthEnd = $anchor->copy()->endOfMonth()->toDateString();
        $currentMonthSummary = $period === 'month'
            ? $dailySummary
            : $this->analytics->periodSummary($monthStart, $monthEnd);

        return Inertia::render('Expenses/Index', [
            'expenses' => $expenses,
            'unpaidExpenses' => $unpaidExpenses,
            'dailySummary' => $dailySummary,
            'totals' => [
                'expense_for_period' => $dailySummary['operating_expenses'],
                'paid_this_period' => $paidTodayTotal,
                'still_owed' => $stillOwedTotal,
            ],
            'currentMonthExpenses' => (float) ($currentMonthSummary['operating_expenses'] ?? 0),
            'currentMonthLabel' => $anchor->format('F Y'),
            'categories' => ExpenseCategory::where('is_active', true)->orderBy('sort_order')->get(['id', 'name']),
            'paymentAccounts' => PaymentAccount::where('is_active', true)->orderBy('sort_order')->get(['id', 'name', 'type']),
            'shifts' => Shift::latest('business_date')->latest('id')->limit(20)->get(['id', 'business_date', 'shift_label', 'status']),
            'breakdown' => $breakdown,
            'period' => $period,
            'from' => $from,
            'to' => $to,
            'goalUnits' => $goalUnits,
            'goal' => ShopSetting::current()->only(['profit_goal_period', 'expense_markup_percent', 'profit_goal_amount']),
            'selectedDate' => $selectedDate,
            'today' => now()->toDateString(),
        ]);
    }

    private function managementDates(Request $request): array
    {
        abort_unless($request->user()?->isOwner(), 403);
        $data = $request->validate([
            'scope' => ['required', 'in:day,range,all'],
            'from' => ['exclude_if:scope,all', 'required', 'date_format:Y-m-d'],
            'to' => ['exclude_unless:scope,range', 'required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);

        return [$data['from'] ?? null, $data['to'] ?? $data['from'] ?? null];
    }

    public function manage(Request $request): Response
    {
        [$from, $to] = $this->managementDates($request);
        $rows = [];
        foreach (Expense::with('allocations', 'category')->orderByDesc('date_incurred')->get() as $expense) {
            $dates = $this->expenseService->datedAmounts($expense);
            $matched = array_filter($dates, fn ($date) => ! $from || ($date >= $from && $date <= $to), ARRAY_FILTER_USE_KEY);
            if ($matched) {
                $rows[] = ['id' => $expense->id, 'title' => $expense->title, 'date' => $expense->date_incurred->toDateString(),
                    'category' => $expense->category?->name, 'amount' => $expense->amount, 'dates' => array_keys($dates), 'mode' => count($dates) === 1 ? 'single_day' : ($expense->allocation_mode === 'calendar_days' || ($expense->allocation_rule === 'spread_daily' && $expense->allocation_mode === 'single_day') ? 'calendar_days' : 'selected_days'), 'matched' => round(array_sum($matched), 2)];
            }
        }

        return Inertia::render('Expenses/Manage', ['rows' => $rows, 'scope' => $request->input('scope'), 'from' => $from, 'to' => $to]);
    }

    public function edit(Request $request, Expense $expense): RedirectResponse
    {
        abort_unless($request->user()?->isOwner(), 403);
        $data = $request->validate(['title' => ['required', 'string', 'max:150'], 'amount' => ['required', 'numeric', 'decimal:0,2', 'between:0.01,9999999999.99'], 'mode' => ['sometimes', 'in:single_day,calendar_days,selected_days'], 'dates' => ['required_with:mode', 'array', 'min:1'], 'dates.*' => ['required', 'date_format:Y-m-d', 'distinct']]);
        DB::transaction(function () use ($expense, $data) {
            $expense = Expense::lockForUpdate()->findOrFail($expense->id);
            $dates = $this->expenseService->datedAmounts($expense);
            $keys = $data['dates'] ?? array_keys($dates);
            sort($keys);
            if (isset($data['mode'])) {
                $span = Carbon::parse($keys[0])->diffInDays(Carbon::parse(end($keys))) + 1;
                if (($data['mode'] === 'single_day' && count($keys) !== 1) || ($data['mode'] === 'calendar_days' && count($keys) != $span)) {
                    throw ValidationException::withMessages(['dates' => 'Choose dates that match the coverage mode.']);
                }
            }
            if ((float) $data['amount'] !== $expense->amount || $keys !== array_keys($dates)) {
                $dates = array_fill_keys($keys, 0);
                $cents = (int) round($data['amount'] * 100);
                foreach (array_keys($dates) as $i => $day) {
                    $dates[$day] = (intdiv($cents, count($dates)) + ($i < $cents % count($dates) ? 1 : 0)) / 100;
                }
            }
            $expense->title = $data['title'];
            $this->expenseService->saveDatedAmounts($expense, $dates, $data['mode'] ?? null);
        });

        return back()->with('success', 'Expense updated.');
    }

    public function remove(Request $request): RedirectResponse
    {
        [$from,$to] = $this->managementDates($request);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        DB::transaction(function () use ($data, $from, $to) {
            foreach (Expense::whereIn('id', $data['ids'])->orderBy('id')->lockForUpdate()->get() as $expense) {
                $dates = $this->expenseService->datedAmounts($expense);
                $keep = array_filter($dates, fn ($date) => $from && ($date < $from || $date > $to), ARRAY_FILTER_USE_KEY);
                if (count($keep) !== count($dates)) {
                    $this->expenseService->saveDatedAmounts($expense, $keep);
                }
            }
        });

        return back()->with('success', 'Selected expense amounts removed.');
    }

    public function saveGoal(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isOwner(), 403);
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'between:0,9999999999.99'],
        ]);
        $monthly = round((float) $data['amount'], 2);

        ShopSetting::current()->update([
            'profit_goal_period' => 'monthly',
            'profit_goal_amount' => $monthly,
            'daily_profit_goal' => round($monthly / 30, 2),
            'monthly_profit_goal' => $monthly,
            'yearly_profit_goal' => round($monthly * 12, 2),
            'expense_markup_percent' => 0,
        ]);

        return back()->with('success', 'Monthly profit goal saved.');
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();

        $validated = $request->validate([
            'expense_category_id' => ['nullable', 'required_without:custom_category_name', 'exists:expense_categories,id'],
            'custom_category_name' => ['nullable', 'required_without:expense_category_id', 'string', 'max:80'],
            'title' => ['nullable', 'string', 'max:150'],
            'supplier' => ['nullable', 'string', 'max:120'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'date_incurred' => ['required', 'date'],
            'coverage_start_date' => ['nullable', 'date'],
            'coverage_end_date' => ['nullable', 'date'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'payment_status' => ['required', 'in:paid,unpaid'],
            'date_paid' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'payment_account_id' => ['nullable', 'required_if:payment_status,paid', 'exists:payment_accounts,id'],
            'is_recurring' => ['sometimes', 'boolean'],
            'recurrence_interval' => ['nullable', 'in:daily,weekly,monthly,quarterly,yearly'],
            'allocation_mode' => ['nullable', 'in:single_day,calendar_days,business_days,selected_days'],
            'selected_dates' => ['nullable', 'array'],
            'selected_dates.*' => ['date'],
            'allocation_rule' => ['nullable', 'in:none,spread_daily'],
            'allocation_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'is_estimated' => ['sometimes', 'boolean'],
            'receipt_ref' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (! empty($validated['custom_category_name'])) {
            $customName = trim($validated['custom_category_name']);
            $cat = ExpenseCategory::firstOrCreate(
                ['name' => $customName],
                ['sort_order' => ((int) ExpenseCategory::max('sort_order')) + 1]
            );
            $validated['expense_category_id'] = $cat->id;
        }

        // Default title to category name if description left blank
        if (empty($validated['title'])) {
            $cat = ExpenseCategory::find($validated['expense_category_id']);
            $validated['title'] = $cat?->name ?? 'Operating Expense';
        }

        // Auto-attach active shift if cashier is recording during a shift and shift_id omitted
        if (empty($validated['shift_id'])) {
            $openShift = Shift::where('status', 'open')->latest('opened_at')->first();
            if ($openShift && $openShift->business_date->toDateString() === $validated['date_incurred']) {
                $validated['shift_id'] = $openShift->id;
            }
        }

        $this->expenseService->recordExpense($validated, $user);

        return back()->with('success', "Operating expense '{$validated['title']}' recorded.");
    }

    public function markPaid(Request $request, Expense $expense): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can mark unpaid expenses as paid.');
        }

        $validated = $request->validate([
            'payment_account_id' => ['required', 'exists:payment_accounts,id'],
            'date_paid' => ['required', 'date'],
        ]);

        $account = PaymentAccount::findOrFail($validated['payment_account_id']);
        $shiftId = $account->type === 'drawer' ? Shift::where('status', 'open')->latest('opened_at')->value('id') : null;

        $this->expenseService->markPaid($expense, $account, $validated['date_paid'], $shiftId, $user);

        return back()->with('success', "Marked '{$expense->title}' as paid and recorded cash outflow.");
    }
}
