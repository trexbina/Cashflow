<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Shift extends Model
{
    protected $fillable = [
        'business_date',
        'shift_label',
        'opened_by',
        'closed_by',
        'opened_at',
        'closed_at',
        'status',
        'opening_float',
        'expected_drawer_cash',
        'actual_drawer_cash',
        'cash_variance',
        'is_revised',
        'revised_reason',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'business_date' => 'date:Y-m-d',
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
            'opening_float' => 'float',
            'expected_drawer_cash' => 'float',
            'actual_drawer_cash' => 'float',
            'cash_variance' => 'float',
            'is_revised' => 'boolean',
        ];
    }

    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function sales(): HasMany
    {
        return $this->hasMany(Sale::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function cashMovements(): HasMany
    {
        return $this->hasMany(CashMovement::class);
    }
}
