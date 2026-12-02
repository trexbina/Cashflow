<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RecurringExpenseSchedule extends Model
{
    protected $fillable = [
        'expense_category_id',
        'title',
        'supplier',
        'frequency',
        'amount_type',
        'amount',
        'use_estimate',
        'daily_mode',
        'weekday',
        'day_of_month',
        'allocation_mode',
        'start_date',
        'end_date',
        'next_run_date',
        'status',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
            'use_estimate' => 'boolean',
            'weekday' => 'integer',
            'day_of_month' => 'integer',
            'start_date' => 'date:Y-m-d',
            'end_date' => 'date:Y-m-d',
            'next_run_date' => 'date:Y-m-d',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class, 'recurring_schedule_id');
    }
}
