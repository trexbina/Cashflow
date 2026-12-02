<?php

namespace Database\Seeders;

use App\Models\InventoryItem;
use App\Models\Product;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DrinkSizeSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $drinks = Product::whereIn('category', ['Coffee', 'Espresso', 'Non-Coffee', 'Soda Mix'])->lockForUpdate()->get();
            foreach ($drinks as $drink) {
                foreach (['Regular' => '12 oz', 'Large' => '16 oz'] as $old => $new) {
                    $legacy = $drink->sizes()->where('size_name', $old)->first();
                    if ($legacy) {
                        $legacy->update($drink->sizes()->where('size_name', $new)->exists()
                            ? ['is_active' => false] : ['size_name' => $new]);
                    }
                }
                $small = $drink->sizes()->where('size_name', '12 oz')->first();
                $large = $drink->sizes()->where('size_name', '16 oz')->first();
                if ($small && $large) {
                    if ($drink->name === 'Americano') {
                        $large->recipeIngredients()->firstOrCreate(['inventory_item_id' => InventoryItem::where('sku', 'ING-WATER')->sole()->id], ['quantity' => 327]);
                    }

                    continue;
                }

                $source = $small ?? $large;
                if (! $source) {
                    continue;
                }
                $premium = $drink->category === 'Soda Mix' ? 15 : 20;
                $target = $drink->sizes()->create([
                    'size_name' => $small ? '16 oz' : '12 oz',
                    'selling_price' => $source->selling_price + ($small ? $premium : -$premium),
                ]);
                foreach ($source->recipeIngredients()->with('inventoryItem')->get() as $line) {
                    $item = $line->inventoryItem;
                    if ($item->kind === 'packaging' && $item->sku !== 'PKG-STRAW') {
                        continue;
                    }
                    $target->recipeIngredients()->create([
                        'inventory_item_id' => $item->id,
                        'quantity' => $item->kind === 'packaging' ? $line->quantity : round($line->quantity * ($small ? 4 / 3 : 3 / 4), 2),
                    ]);
                }
                $cup = InventoryItem::where('sku', $small ? 'PKG-CUP16' : 'PKG-CUP12')->sole();
                $target->recipeIngredients()->create(['inventory_item_id' => $cup->id, 'quantity' => 1]);
            }
        });
    }
}
