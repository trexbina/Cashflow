<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InventoryPriceHistory extends Model
{
    protected $fillable = [
        'inventory_item_id',
        'old_unit_cost',
        'new_unit_cost',
        'old_pack_cost',
        'new_pack_cost',
        'source',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'old_unit_cost' => 'float',
            'new_unit_cost' => 'float',
            'old_pack_cost' => 'float',
            'new_pack_cost' => 'float',
        ];
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

