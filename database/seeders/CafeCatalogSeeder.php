<?php

namespace Database\Seeders;

use App\Models\InventoryItem;
use App\Models\Product;
use App\Models\ProductSize;
use App\Models\RecipeIngredient;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use PDO;
use RuntimeException;

class CafeCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $source = new PDO('sqlite::memory:');
        $source->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_OBJ);
        $source->exec(file_get_contents(database_path('catalog/cafe-reference.sql')));

        DB::transaction(function () use ($source) {
            $items = [];
            foreach ($source->query('SELECT * FROM ref_cafe_ingredients') as $row) {
                $kind = $row->category === 'Packaging' ? 'packaging' : 'ingredient';
                $sku = ($kind === 'packaging' ? 'PKG-' : 'ING-').$row->ingredient_id;
                $items[$row->ingredient_id] = $this->inventory($row, $sku, $kind, $row->unit_cost);
            }

            $boxes = [];
            foreach ($source->query('SELECT * FROM ref_cafe_finished_goods') as $row) {
                $boxes[$row->product_id] = $this->inventory($row, 'BOX-'.$row->product_id, 'finished_good', $row->cost_per_box);
            }

            $sizes = [];
            foreach ($source->query('SELECT * FROM ref_cafe_menu') as $row) {
                $product = Product::firstOrCreate(['name' => $row->name], ['category' => $row->category]);
                $serving = match ($row->category) {
                    'Coffee' => '12 oz',
                    'Soda Mix' => '16 oz',
                    'Snack' => 'Tray',
                    default => 'Box',
                };
                $sizes[$row->menu_id] = ProductSize::firstOrCreate(
                    ['product_id' => $product->id, 'size_name' => $serving],
                    ['selling_price' => $row->selling_price, 'finished_good_id' => $row->product_id ? $boxes[$row->product_id]->id : null]
                );
            }

            foreach ($source->query('SELECT * FROM ref_cafe_bom') as $row) {
                RecipeIngredient::firstOrCreate(
                    ['product_size_id' => $sizes[$row->menu_id]->id, 'inventory_item_id' => $items[$row->ingredient_id]->id],
                    ['quantity' => $row->qty_deducted_per_order]
                );
            }
        });
    }

    private function inventory(object $row, string $sku, string $kind, float $cost): InventoryItem
    {
        $item = InventoryItem::firstOrCreate(['sku' => $sku], [
            'name' => $row->name,
            'kind' => $kind,
            'purchase_unit' => $row->unit,
            'recipe_unit' => $row->unit,
            'conversion_factor' => 1,
            'stock_qty' => $row->stock_qty,
            'weighted_avg_cost' => $cost,
            'low_stock_threshold' => $row->reorder_level,
        ]);
        if ($item->recipe_unit !== $row->unit || $item->kind !== $kind) {
            throw new RuntimeException("Incompatible catalog SKU {$sku}");
        }
        if ($item->wasRecentlyCreated) {
            $item->batches()->create([
                'batch_code' => 'OPEN-'.$sku,
                'packs_initial' => $row->stock_qty,
                'pack_size' => 1,
                'initial_qty' => $row->stock_qty,
                'remaining_qty' => $row->stock_qty,
                'cost_per_pack' => $cost,
                'unit_cost' => $cost,
                'received_date' => today(),
            ]);
            $item->movements()->create([
                'movement_type' => 'opening_balance',
                'quantity_change' => $row->stock_qty,
                'unit_cost' => $cost,
                'total_cost' => round($cost * $row->stock_qty, 2),
                'business_date' => today(),
                'source_type' => 'cafe_catalog',
            ]);
        }

        return $item;
    }
}
