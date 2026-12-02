<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InventoryItem extends Model
{
    protected $fillable = [
        'name',
        'sku',
        'image_url',
        'kind',
        'purchase_unit',
        'recipe_unit',
        'conversion_factor',
        'stock_qty',
        'weighted_avg_cost',
        'low_stock_threshold',
        'reorder_qty',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'conversion_factor' => 'float',
            'stock_qty' => 'float',
            'weighted_avg_cost' => 'float',
            'low_stock_threshold' => 'float',
            'reorder_qty' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function batches(): HasMany
    {
        return $this->hasMany(InventoryBatch::class);
    }

    public function priceHistories(): HasMany
    {
        return $this->hasMany(InventoryPriceHistory::class);
    }

    public function recipeIngredients(): HasMany
    {
        return $this->hasMany(RecipeIngredient::class);
    }
}
