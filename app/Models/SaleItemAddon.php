<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SaleItemAddon extends Model
{
    protected $fillable = [
        'sale_item_id',
        'addon_id',
        'addon_name_snapshot',
        'unit_price_snapshot',
        'unit_cost_snapshot',
        'quantity',
    ];

    protected function casts(): array
    {
        return [
            'unit_price_snapshot' => 'float',
            'unit_cost_snapshot' => 'float',
            'quantity' => 'integer',
        ];
    }

    public function saleItem(): BelongsTo
    {
        return $this->belongsTo(SaleItem::class);
    }
}
