<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductSize extends Model
{
    protected $fillable = [
        'product_id',
        'finished_good_id',
        'size_name',
        'selling_price',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'selling_price' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function finishedGood(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class, 'finished_good_id');
    }

    public function recipeIngredients(): HasMany
    {
        return $this->hasMany(RecipeIngredient::class);
    }

    public function computeRecipeCost(): array
    {
        if ($this->finished_good_id !== null) {
            $cost = (float) $this->finishedGood->weighted_avg_cost;

            return ['cost' => $cost, 'has_missing_cost' => $cost <= 0];
        }

        $ingredients = $this->relationLoaded('recipeIngredients')
            ? $this->recipeIngredients
            : $this->recipeIngredients()->with('inventoryItem')->get();

        if ($ingredients->isEmpty()) {
            return ['cost' => 0.0, 'has_missing_cost' => true];
        }

        $cost = 0.0;
        $missing = false;

        foreach ($ingredients as $ri) {
            $item = $ri->inventoryItem;
            if (! $item || (float) $item->weighted_avg_cost <= 0) {
                $missing = true;
            } else {
                $cost += (float) $ri->quantity * (float) $item->weighted_avg_cost;
            }
        }

        return [
            'cost' => round($cost, 6),
            'has_missing_cost' => $missing,
        ];
    }
}
