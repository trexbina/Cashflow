<?php

namespace App\Services;

use App\Models\CashMovement;
use App\Models\Expense;
use App\Models\ExpenseAllocation;
use App\Models\PaymentAccount;
use App\Models\ShopSetting;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class ExpenseService
{
    public function recordExpense(array $data, User $actor): Expense
    {
        return DB::transaction(function () use ($data, $actor) {
            $paymentStatus = $data['payment_status'] ?? 'paid';
            $dateIncurred = $data['date_incurred'] ?? now()->toDateString();
            $coverageStart = $data['coverage_start_date'] ?? $dateIncurred;
            $coverageEnd = $data['coverage_end_date'] ?? $coverageStart;
            $allocationMode = $data['allocation_mode'] ?? (
                ($data['allocation_rule'] ?? 'none') === 'spread_daily' ? 'calendar_days' : 'single_day'
            );

            $datePaid = $paymentStatus === 'paid' ? ($data['date_paid'] ?? $dateIncurred) : null;
            $account = $paymentStatus === 'paid'
                ? PaymentAccount::findOrFail($data['payment_account_id'])
                : null;

            $expense = Expense::create([
                'expense_category_id' => $data['expense_category_id'],
                'title' => $data['title'],
                'supplier' => $data['supplier'] ?? null,
                'amount' => round((float) $data['amount'], 2),
                'date_incurred' => $dateIncurred,
                'coverage_start_date' => $coverageStart,
                'coverage_end_date' => $coverageEnd,
                'shift_id' => $data['shift_id'] ?? null,
                'payment_status' => $paymentStatus,
                'date_paid' => $datePaid,
                'due_date' => $paymentStatus === 'unpaid' ? ($data['due_date'] ?? $dateIncurred) : null,
                'payment_account_id' => $account?->id,
                'is_recurring' => (bool) ($data['is_recurring'] ?? false),
                'recurrence_interval' => $data['recurrence_interval'] ?? null,
                'allocation_rule' => $allocationMode === 'single_day' ? 'none' : 'spread_daily',
                'allocation_mode' => $allocationMode,
                'allocation_days' => max(1, (int) ($data['allocation_days'] ?? 1)),
                'is_estimated' => (bool) ($data['is_estimated'] ?? false),
                'receipt_ref' => $data['receipt_ref'] ?? null,
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $actor->id,
            ]);

            $this->rebuildAllocations($expense, $data['selected_dates'] ?? []);

            if ($paymentStatus === 'paid' && $account) {
                CashMovement::create([
                    'business_date' => $datePaid,
                    'shift_id' => $expense->shift_id,
                    'payment_account_id' => $account->id,
                    'direction' => 'out',
                    'movement_type' => 'expense_payment',
                    'amount' => $expense->amount,
                    'source_type' => 'expense',
                    'source_id' => $expense->id,
                    'description' => "Expense: {$expense->title}",
                    'recorded_by' => $actor->id,
                ]);
            }

            return $expense->load(['category', 'paymentAccount', 'shift', 'allocations']);
        });
    }

    public function rebuildAllocations(Expense $expense, array $selectedDates = []): void
    {
        $expense->allocations()->delete();

        $start = Carbon::parse($expense->coverage_start_date ?? $expense->date_incurred)->startOfDay();
        $end = Carbon::parse($expense->coverage_end_date ?? $start)->startOfDay();
        if ($end->lt($start)) {
            $end = $start->copy();
        }

        $mode = $expense->allocation_mode ?? 'single_day';
        $dates = [];

        if ($mode === 'selected_days' && ! empty($selectedDates)) {
            $dates = collect($selectedDates)
                ->map(fn ($d) => Carbon::parse($d)->toDateString())
                ->unique()
                ->sort()
                ->values()
                ->all();
        } elseif ($mode === 'single_day' || $start->equalTo($end)) {
            $dates[] = $start->toDateString();
        } else {
            $closedWeekdays = ShopSetting::current()->closed_weekdays ?? [];
            $cursor = $start->copy();
            while ($cursor->lte($end)) {
                if ($mode === 'business_days' && in_array($cursor->dayOfWeek, $closedWeekdays, true)) {
                    $cursor->addDay();

                    continue;
                }
                $dates[] = $cursor->toDateString();
                $cursor->addDay();
            }
            if (empty($dates)) {
                $dates[] = $start->toDateString();
            }
        }

        $count = count($dates);
        $totalCents = (int) round((float) $expense->amount * 100);
        $baseCents = intdiv($totalCents, $count);
        $remainder = $totalCents - ($baseCents * $count);

        $rows = [];
        $now = now();
        foreach ($dates as $idx => $d) {
            $cents = $baseCents + ($idx < $remainder ? 1 : 0);
            $rows[] = [
                'expense_id' => $expense->id,
                'allocation_date' => $d,
                'amount' => round($cents / 100, 2),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        ExpenseAllocation::insert($rows);
    }

    public function datedAmounts(Expense $expense): array
    {
        $dates = [];
        foreach ($expense->allocations as $row) {
            $dates[$row->allocation_date->toDateString()] = $row->amount;
        }
        if (! $dates) {
            $days = $expense->allocation_rule === 'spread_daily' ? max(1, $expense->allocation_days) : 1;
            $rate = $expense->amount / $days;
            for ($i = 0; $i < $days; $i++) {
                $dates[$expense->date_incurred->copy()->addDays($i)->toDateString()] = round($rate * ($i + 1), 2) - round($rate * $i, 2);
            }
        }
        ksort($dates);

        return $dates;
    }

    public function saveDatedAmounts(Expense $expense, array $dates, ?string $mode = null): void
    {
        $payment = CashMovement::where('source_type', 'expense')->where('source_id', $expense->id)->where('movement_type', 'expense_payment');
        if (! $dates) {
            $payment->delete();
            $expense->delete();

            return;
        }
        $expense->amount = round(array_sum($dates), 2);
        $expense->coverage_start_date = array_key_first($dates);
        $expense->coverage_end_date = array_key_last($dates);
        $expense->allocation_days = count($dates);
        if ($mode !== null) {
            $expense->allocation_mode = $mode;
            $expense->allocation_rule = $mode === 'single_day' ? 'none' : 'spread_daily';
        } elseif (array_keys($dates) !== array_keys($this->datedAmounts($expense))) {
            $expense->allocation_mode = count($dates) === 1 ? 'single_day' : 'selected_days';
        }
        $expense->save();
        $expense->allocations()->delete();
        foreach ($dates as $day => $amount) {
            $expense->allocations()->create(['allocation_date' => $day, 'amount' => $amount]);
        }
        $payment->update(['amount' => $expense->amount, 'description' => 'Expense: '.$expense->title]);
    }

    public function markPaid(Expense $expense, PaymentAccount $account, string $datePaid, ?int $shiftId, User $actor): Expense
    {
        return DB::transaction(function () use ($expense, $account, $datePaid, $shiftId, $actor) {
            $expense = Expense::lockForUpdate()->findOrFail($expense->id);
            if ($expense->payment_status === 'paid') {
                return $expense;
            }

            $expense->payment_status = 'paid';
            $expense->date_paid = $datePaid;
            $expense->payment_account_id = $account->id;
            $expense->save();

            CashMovement::create([
                'business_date' => $datePaid,
                'shift_id' => $shiftId ?? $expense->shift_id,
                'payment_account_id' => $account->id,
                'direction' => 'out',
                'movement_type' => 'expense_payment',
                'amount' => $expense->amount,
                'source_type' => 'expense',
                'source_id' => $expense->id,
                'description' => "Paid expense: {$expense->title}",
                'recorded_by' => $actor->id,
            ]);

            return $expense;
        });
    }
}
