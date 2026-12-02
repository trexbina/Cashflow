<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Expense extends Model
{
    protected $fillable = [
        'expense_category_id',
        'title',
        'supplier',
        'amount',
        'date_incurred',
        'coverage_start_date',
        'coverage_end_date',
        'shift_id',
        'payment_status',
        'date_paid',
        'due_date',
        'payment_account_id',
        'is_recurring',
        'recurrence_interval',
        'allocation_rule',
        'allocation_mode',
        'allocation_days',
        'is_estimated',
        'actualized_at',
        'recurring_schedule_id',
        'scheduled_for_date',
        'source_type',
        'source_id',
        'receipt_ref',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
            'date_incurred' => 'date:Y-m-d',
            'coverage_start_date' => 'date:Y-m-d',
            'coverage_end_date' => 'date:Y-m-d',
            'date_paid' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'scheduled_for_date' => 'date:Y-m-d',
            'actualized_at' => 'datetime',
            'is_recurring' => 'boolean',
            'is_estimated' => 'boolean',
            'allocation_days' => 'integer',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    public function paymentAccount(): BelongsTo
    {
        return $this->belongsTo(PaymentAccount::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(RecurringExpenseSchedule::class, 'recurring_schedule_id');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(ExpenseAllocation::class);
    }
}
