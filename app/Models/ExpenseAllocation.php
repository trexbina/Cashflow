<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExpenseAllocation extends Model
{
    protected $fillable = [
        'expense_id',
        'allocation_date',
        'amount',
    ];

    protected function casts(): array
    {
        return [
            'allocation_date' => 'date:Y-m-d',
            'amount' => 'float',
        ];
    }

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }
}
