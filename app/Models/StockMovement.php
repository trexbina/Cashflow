<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockMovement extends Model
{
    protected $fillable = [
        'inventory_item_id',
        'movement_type',
        'quantity_change',
        'unit_cost',
        'total_cost',
        'business_date',
        'source_type',
        'source_id',
        'notes',
        'recorded_by',
        'fifo_deductions',
    ];

    protected function casts(): array
    {
        return [
            'business_date' => 'date:Y-m-d',
            'fifo_deductions' => 'array',
            'quantity_change' => 'float',
            'unit_cost' => 'float',
            'total_cost' => 'float',
        ];
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }
}
