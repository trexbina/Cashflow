<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Addon extends Model
{
    protected $fillable = [
        'name',
        'selling_price',
        'inventory_item_id',
        'recipe_qty',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'selling_price' => 'float',
            'recipe_qty' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }
}
