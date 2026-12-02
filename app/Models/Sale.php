<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Sale extends Model
{
    use SoftDeletes;
    protected $fillable = [
        'receipt_number',
        'idempotency_key',
        'business_date',
        'shift_id',
        'cashier_id',
        'entry_source',
        'notebook_reference',
        'entered_at',
        'gross_sales',
        'discount_amount',
        'tax_amount',
        'net_sales',
        'total_collected',
        'total_cogs',
        'has_missing_cost',
        'status',
        'is_late_entry',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'business_date' => 'date:Y-m-d',
            'entered_at' => 'datetime',
            'gross_sales' => 'float',
            'discount_amount' => 'float',
            'tax_amount' => 'float',
            'net_sales' => 'float',
            'total_collected' => 'float',
            'total_cogs' => 'float',
            'has_missing_cost' => 'boolean',
            'is_late_entry' => 'boolean',
        ];
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SalePayment::class);
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(Refund::class);
    }
}
