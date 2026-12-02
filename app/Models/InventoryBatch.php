<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InventoryBatch extends Model
{
    protected $fillable = [
        'inventory_item_id',
        'batch_code',
        'packs_initial',
        'pack_size',
        'initial_qty',
        'remaining_qty',
        'cost_per_pack',
        'unit_cost',
        'received_date',
        'expiry_date',
        'stock_receipt_id',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'packs_initial' => 'float',
            'pack_size' => 'float',
            'initial_qty' => 'float',
            'remaining_qty' => 'float',
            'cost_per_pack' => 'float',
            'unit_cost' => 'float',
            'received_date' => 'date',
            'expiry_date' => 'date',
        ];
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }
}

