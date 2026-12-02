<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SaleItem extends Model
{
    protected $fillable = [
        'sale_id',
        'product_id',
        'product_size_id',
        'product_name_snapshot',
        'size_name_snapshot',
        'quantity',
        'unit_price_snapshot',
        'line_discount',
        'line_total',
        'unit_cost_snapshot',
        'line_cogs',
        'has_missing_cost',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_price_snapshot' => 'float',
            'line_discount' => 'float',
            'line_total' => 'float',
            'unit_cost_snapshot' => 'float',
            'line_cogs' => 'float',
            'has_missing_cost' => 'boolean',
        ];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function addons(): HasMany
    {
        return $this->hasMany(SaleItemAddon::class);
    }
}
