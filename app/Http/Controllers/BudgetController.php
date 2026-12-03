<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Budget;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\StockReceipt;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class BudgetController extends Controller
{
    /**
     * Build the full monthly budget vs. actual spending summary for a given YYYY-MM month.
     *
     * @return array<string, mixed>
     */
    public static function monthlySummary(string $month): array
    {
        $parsed = preg_match('/^\d{4}-\d{2}$/', $month)
            ? Carbon::createFromFormat('Y-m', $month)->startOfMonth()
            : Carbon::today()->startOfMonth();

        $monthKey = $parsed->format('Y-m');
        $monthLabel = $parsed->format('F Y');
        $from = $parsed->copy()->startOfMonth()->toDateString();
        $to = $parsed->copy()->endOfMonth()->toDateString();

        // Actual expenses grouped by expense_category_id for this month
        $spentByCategory = Expense::query()
            ->whereBetween('date_incurred', [$from, $to])
            ->select(
                'expense_category_id',
                DB::raw('COALESCE(SUM(amount), 0) as total_spent'),
                DB::raw('COUNT(*) as tx_count'),
            )
            ->groupBy('expense_category_id')
            ->get()
            ->keyBy('expense_category_id');

        // Actual inventory restock spending for this month
        $stockRestockSpent = round((float) StockReceipt::query()
            ->whereBetween('business_date', [$from, $to])
            ->sum('total_cost'), 2);
        $stockRestockCount = StockReceipt::query()
            ->whereBetween('business_date', [$from, $to])
            ->count();

        $budgets = Budget::query()
            ->with('expenseCategory')
            ->where('month', $monthKey)
            ->orderBy('id')
            ->get();

        $budgetedCategoryIds = [];
        $items = $budgets->map(function (Budget $b) use ($spentByCategory, $stockRestockSpent, $stockRestockCount, &$budgetedCategoryIds) {
            $spent = 0.0;
            $txCount = 0;

            if ($b->budget_type === 'inventory_restock') {
                $spent = $stockRestockSpent;
                $txCount = $stockRestockCount;
            } elseif ($b->budget_type === 'expense_category' && $b->expense_category_id) {
                $budgetedCategoryIds[] = $b->expense_category_id;
                $row = $spentByCategory->get($b->expense_category_id);
                $spent = round((float) ($row->total_spent ?? 0), 2);
                $txCount = (int) ($row->tx_count ?? 0);
            }

            $amount = round((float) $b->amount, 2);
            $remaining = round($amount - $spent, 2);
            $percent = $amount > 0 ? round(($spent / $amount) * 100, 1) : ($spent > 0 ? 100.0 : 0.0);

            if ($spent > $amount) {
                $status = 'over_budget';
            } elseif ($percent >= 80) {
                $status = 'near_limit';
            } else {
                $status = 'on_track';
            }

            return [
                'id' => $b->id,
                'month' => $b->month,
                'budget_type' => $b->budget_type,
                'expense_category_id' => $b->expense_category_id,
                'category_name' => $b->expenseCategory?->name,
                'name' => $b->name,
                'amount' => $amount,
                'spent' => $spent,
                'remaining' => $remaining,
                'percent_used' => $percent,
                'tx_count' => $txCount,
                'status' => $status,
                'notes' => $b->notes ?? '',
            ];
        })->values();

        // Detect unbudgeted expense categories that have spending this month
        $allCategories = ExpenseCategory::orderBy('name')->get()->keyBy('id');
        $unbudgeted = [];
        foreach ($spentByCategory as $catId => $row) {
            if (! in_array($catId, $budgetedCategoryIds, true) && (float) $row->total_spent > 0) {
                $cat = $allCategories->get($catId);
                $unbudgeted[] = [
                    'expense_category_id' => $catId,
                    'name' => $cat?->name ?? 'Uncategorized Expense',
                    'spent' => round((float) $row->total_spent, 2),
                    'tx_count' => (int) $row->tx_count,
                ];
            }
        }

        $totalBudget = round((float) $items->sum('amount'), 2);
        $totalBudgetedSpent = round((float) $items->sum('spent'), 2);
        $totalUnbudgetedSpent = round((float) collect($unbudgeted)->sum('spent'), 2);
        $totalRemaining = round($totalBudget - $totalBudgetedSpent, 2);
        $overallPercent = $totalBudget > 0 ? round(($totalBudgetedSpent / $totalBudget) * 100, 1) : 0.0;

        $overItems = $items->where('status', 'over_budget')->values();
        $nearItems = $items->where('status', 'near_limit')->values();

        if ($items->isEmpty()) {
            $overallStatus = 'not_set';
            $headline = "No monthly budgets set for {$monthLabel} yet.";
        } elseif ($totalBudgetedSpent > $totalBudget || $overItems->isNotEmpty()) {
            $overallStatus = 'over_budget';
            $overNames = $overItems->pluck('name')->take(2)->implode(', ');
            $headline = $overItems->isNotEmpty()
                ? "Over budget in {$overNames} ({$overItems->count()} ".($overItems->count() === 1 ? 'category' : 'categories').').'
                : "Total monthly spending exceeded the {$monthLabel} budget.";
        } elseif ($overallPercent >= 80 || $nearItems->isNotEmpty()) {
            $overallStatus = 'near_limit';
            $headline = "Nearing monthly limit ({$overallPercent}% of {$monthLabel} budget used).";
        } else {
            $overallStatus = 'on_track';
            $headline = "On track — {$overallPercent}% of your {$monthLabel} budget used so far.";
        }

        return [
            'month' => $monthKey,
            'month_label' => $monthLabel,
            'total_budget' => $totalBudget,
            'total_spent' => $totalBudgetedSpent,
            'total_remaining' => $totalRemaining,
            'percent_used' => $overallPercent,
            'status' => $overallStatus,
            'headline' => $headline,
            'over_budget_count' => $overItems->count(),
            'near_limit_count' => $nearItems->count(),
            'items' => $items,
            'unbudgeted' => $unbudgeted,
            'total_unbudgeted_spent' => $totalUnbudgetedSpent,
        ];
    }

    public function index(Request $request): Response
    {
        $month = $request->string('month')->toString() ?: Carbon::today()->format('Y-m');
        $budgetData = self::monthlySummary($month);

        $expenseCategories = ExpenseCategory::orderBy('name')->get(['id', 'name']);

        $prevMonth = Carbon::createFromFormat('Y-m', $budgetData['month'])->subMonth()->format('Y-m');
        $prevMonthCount = Budget::where('month', $prevMonth)->count();

        return Inertia::render('Budgets/Index', [
            'budget' => $budgetData,
            'expenseCategories' => $expenseCategories,
            'previousMonth' => [
                'month' => $prevMonth,
                'label' => Carbon::createFromFormat('Y-m', $prevMonth)->format('F Y'),
                'count' => $prevMonthCount,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user || ! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can create or customize budgets.');
        }

        $validated = $request->validate([
            'month' => ['required', 'regex:/^\d{4}-\d{2}$/'],
            'budget_type' => ['required', Rule::in(['expense_category', 'inventory_restock', 'custom'])],
            'expense_category_id' => ['nullable', 'integer', 'exists:expense_categories,id'],
            'name' => ['nullable', 'string', 'max:120'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $name = trim((string) ($validated['name'] ?? ''));

        if ($validated['budget_type'] === 'expense_category') {
            if (empty($validated['expense_category_id'])) {
                return back()->withErrors(['expense_category_id' => 'Please select an expense category.']);
            }
            $cat = ExpenseCategory::findOrFail($validated['expense_category_id']);
            if ($name === '') {
                $name = $cat->name;
            }
        } elseif ($validated['budget_type'] === 'inventory_restock') {
            $validated['expense_category_id'] = null;
            if ($name === '') {
                $name = 'Inventory & Stock Restock';
            }
        } else {
            $validated['expense_category_id'] = null;
            if ($name === '') {
                return back()->withErrors(['name' => 'Please enter a budget name.']);
            }
        }

        $budget = Budget::create([
            'month' => $validated['month'],
            'budget_type' => $validated['budget_type'],
            'expense_category_id' => $validated['expense_category_id'] ?? null,
            'name' => $name,
            'amount' => round((float) $validated['amount'], 2),
            'notes' => $validated['notes'] ?? null,
            'created_by' => $user->id,
        ]);

        AuditLog::create([
            'user_id' => $user->id,
            'action' => 'budget_created',
            'auditable_type' => 'budget',
            'auditable_id' => $budget->id,
            'reason' => "Set {$budget->month} budget for {$budget->name}: {$budget->amount}",
        ]);

        return back()->with('success', "Saved budget for {$budget->name}.");
    }

    public function update(Request $request, Budget $budget): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user || ! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can edit budgets.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $budget->update([
            'name' => trim($validated['name']),
            'amount' => round((float) $validated['amount'], 2),
            'notes' => $validated['notes'] ?? null,
        ]);

        AuditLog::create([
            'user_id' => $user->id,
            'action' => 'budget_updated',
            'auditable_type' => 'budget',
            'auditable_id' => $budget->id,
            'reason' => "Updated {$budget->month} budget for {$budget->name} to {$budget->amount}",
        ]);

        return back()->with('success', "Updated budget for {$budget->name}.");
    }

    public function destroy(Request $request, Budget $budget): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user || ! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can delete budgets.');
        }

        $name = $budget->name;
        $month = $budget->month;
        $id = $budget->id;
        $budget->delete();

        AuditLog::create([
            'user_id' => $user->id,
            'action' => 'budget_deleted',
            'auditable_type' => 'budget',
            'auditable_id' => $id,
            'reason' => "Removed {$month} budget for {$name}",
        ]);

        return back()->with('success', "Removed {$name} budget.");
    }

    public function copyPrevious(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user || ! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can copy budgets.');
        }

        $validated = $request->validate([
            'month' => ['required', 'regex:/^\d{4}-\d{2}$/'],
        ]);

        $targetMonth = $validated['month'];
        $prevMonth = Carbon::createFromFormat('Y-m', $targetMonth)->subMonth()->format('Y-m');

        $prevBudgets = Budget::where('month', $prevMonth)->get();
        if ($prevBudgets->isEmpty()) {
            return back()->with('error', "No budgets found in {$prevMonth} to copy.");
        }

        $copied = 0;
        foreach ($prevBudgets as $prev) {
            $exists = Budget::where('month', $targetMonth)
                ->where('budget_type', $prev->budget_type)
                ->where('expense_category_id', $prev->expense_category_id)
                ->where('name', $prev->name)
                ->exists();

            if (! $exists) {
                Budget::create([
                    'month' => $targetMonth,
                    'budget_type' => $prev->budget_type,
                    'expense_category_id' => $prev->expense_category_id,
                    'name' => $prev->name,
                    'amount' => $prev->amount,
                    'notes' => $prev->notes,
                    'created_by' => $user->id,
                ]);
                $copied++;
            }
        }

        return back()->with('success', "Copied {$copied} budget item".($copied === 1 ? '' : 's')." from {$prevMonth}.");
    }
}
