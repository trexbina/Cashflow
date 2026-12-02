<?php

namespace Database\Seeders;

use App\Models\Addon;
use App\Models\ExpenseCategory;
use App\Models\InventoryItem;
use App\Models\PaymentAccount;
use App\Models\Product;
use App\Models\ProductSize;
use App\Models\RecipeIngredient;
use App\Models\ShopSetting;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class CoffeeShopSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => 'owner@brewledger.local'],
            [
                'name' => 'Maya Santos (Owner)',
                'role' => 'owner',
                'password' => Hash::make('password'),
            ]
        );

        User::updateOrCreate(
            ['email' => 'cashier@brewledger.local'],
            [
                'name' => 'Leo Cruz (Cashier)',
                'role' => 'cashier',
                'password' => Hash::make('password'),
            ]
        );

        ShopSetting::current();

        $accounts = [
            ['code' => 'cash_drawer', 'name' => 'Cash Drawer', 'type' => 'drawer', 'opening_balance' => 0, 'sort_order' => 1],
            ['code' => 'e_wallet', 'name' => 'E-Wallet', 'type' => 'ewallet', 'opening_balance' => 0, 'sort_order' => 2],
            ['code' => 'card_clearing', 'name' => 'Card Clearing', 'type' => 'card', 'opening_balance' => 0, 'sort_order' => 3],
            ['code' => 'bank', 'name' => 'Business Bank', 'type' => 'bank', 'opening_balance' => 0, 'sort_order' => 4],
        ];
        foreach ($accounts as $acc) {
            PaymentAccount::firstOrCreate(['code' => $acc['code']], $acc);
        }

        $categories = [
            'Rent',
            'Wages',
            'Utilities',
            'Cleaning Supplies',
            'Repairs',
            'Payment Processing Fees',
            'Other Operating',
        ];
        foreach ($categories as $idx => $name) {
            ExpenseCategory::firstOrCreate(['name' => $name], ['sort_order' => $idx + 1]);
        }

        // Ingredients & Packaging
        $beans = InventoryItem::firstOrCreate(['sku' => 'ING-BEANS'], [
            'name' => 'Espresso Beans',
            'kind' => 'ingredient',
            'purchase_unit' => 'kg',
            'recipe_unit' => 'g',
            'conversion_factor' => 1000,
            'stock_qty' => 5000,
            'weighted_avg_cost' => 0.50, // 500 per kg
            'low_stock_threshold' => 1000,
            'reorder_qty' => 5,
        ]);

        $milk = InventoryItem::firstOrCreate(['sku' => 'ING-MILK'], [
            'name' => 'Whole Milk',
            'kind' => 'ingredient',
            'purchase_unit' => 'L',
            'recipe_unit' => 'ml',
            'conversion_factor' => 1000,
            'stock_qty' => 20000,
            'weighted_avg_cost' => 0.10, // 100 per L
            'low_stock_threshold' => 4000,
            'reorder_qty' => 12,
        ]);

        $oatMilk = InventoryItem::firstOrCreate(['sku' => 'ING-OAT'], [
            'name' => 'Oat Milk',
            'kind' => 'ingredient',
            'purchase_unit' => 'L',
            'recipe_unit' => 'ml',
            'conversion_factor' => 1000,
            'stock_qty' => 6000,
            'weighted_avg_cost' => 0.18, // 180 per L
            'low_stock_threshold' => 2000,
            'reorder_qty' => 6,
        ]);

        $syrup = InventoryItem::firstOrCreate(['sku' => 'ING-VANILLA'], [
            'name' => 'Vanilla Syrup',
            'kind' => 'ingredient',
            'purchase_unit' => 'bottle',
            'recipe_unit' => 'ml',
            'conversion_factor' => 750,
            'stock_qty' => 1500,
            'weighted_avg_cost' => 0.40,
            'low_stock_threshold' => 400,
            'reorder_qty' => 2,
        ]);

        $matcha = InventoryItem::firstOrCreate(['sku' => 'ING-MATCHA'], [
            'name' => 'Ceremonial Matcha',
            'kind' => 'ingredient',
            'purchase_unit' => 'pack',
            'recipe_unit' => 'g',
            'conversion_factor' => 250,
            'stock_qty' => 500,
            'weighted_avg_cost' => 2.00,
            'low_stock_threshold' => 100,
            'reorder_qty' => 2,
        ]);

        $cup12 = InventoryItem::firstOrCreate(['sku' => 'PKG-CUP12'], [
            'name' => '12oz Cup & Lid',
            'kind' => 'packaging',
            'purchase_unit' => 'pack',
            'recipe_unit' => 'pcs',
            'conversion_factor' => 100,
            'stock_qty' => 500,
            'weighted_avg_cost' => 6.00,
            'low_stock_threshold' => 100,
            'reorder_qty' => 5,
        ]);

        $cup16 = InventoryItem::firstOrCreate(['sku' => 'PKG-CUP16'], [
            'name' => '16oz Cup & Lid',
            'kind' => 'packaging',
            'purchase_unit' => 'pack',
            'recipe_unit' => 'pcs',
            'conversion_factor' => 100,
            'stock_qty' => 400,
            'weighted_avg_cost' => 7.50,
            'low_stock_threshold' => 80,
            'reorder_qty' => 4,
        ]);

        // Add-ons
        Addon::firstOrCreate(['name' => 'Extra Espresso Shot'], [
            'selling_price' => 30,
            'inventory_item_id' => $beans->id,
            'recipe_qty' => 18,
        ]);
        Addon::firstOrCreate(['name' => 'Oat Milk Upgrade'], [
            'selling_price' => 25,
            'inventory_item_id' => $oatMilk->id,
            'recipe_qty' => 180,
        ]);
        Addon::firstOrCreate(['name' => 'Vanilla Syrup'], [
            'selling_price' => 20,
            'inventory_item_id' => $syrup->id,
            'recipe_qty' => 20,
        ]);

        // Products + Sizes + Recipes
        $latte = Product::firstOrCreate(['name' => 'Latte'], [
            'category' => 'Espresso',
            'color_tag' => 'amber',
            'sort_order' => 1,
        ]);
        $latteReg = ProductSize::firstOrCreate(
            ['product_id' => $latte->id, 'size_name' => 'Regular'],
            ['selling_price' => 100]
        );
        // Exact cost: 18*0.50 (9) + 200*0.10 (20) + 1*6.00 (6) = 35.00
        RecipeIngredient::firstOrCreate(['product_size_id' => $latteReg->id, 'inventory_item_id' => $beans->id], ['quantity' => 18]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $latteReg->id, 'inventory_item_id' => $milk->id], ['quantity' => 200]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $latteReg->id, 'inventory_item_id' => $cup12->id], ['quantity' => 1]);

        $latteLg = ProductSize::firstOrCreate(
            ['product_id' => $latte->id, 'size_name' => 'Large'],
            ['selling_price' => 130]
        );
        RecipeIngredient::firstOrCreate(['product_size_id' => $latteLg->id, 'inventory_item_id' => $beans->id], ['quantity' => 24]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $latteLg->id, 'inventory_item_id' => $milk->id], ['quantity' => 280]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $latteLg->id, 'inventory_item_id' => $cup16->id], ['quantity' => 1]);

        $americano = Product::firstOrCreate(['name' => 'Americano'], [
            'category' => 'Espresso',
            'color_tag' => 'stone',
            'sort_order' => 2,
        ]);
        $amerReg = ProductSize::firstOrCreate(['product_id' => $americano->id, 'size_name' => 'Regular'], ['selling_price' => 85]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $amerReg->id, 'inventory_item_id' => $beans->id], ['quantity' => 18]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $amerReg->id, 'inventory_item_id' => $cup12->id], ['quantity' => 1]);

        $amerLg = ProductSize::firstOrCreate(['product_id' => $americano->id, 'size_name' => 'Large'], ['selling_price' => 105]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $amerLg->id, 'inventory_item_id' => $beans->id], ['quantity' => 24]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $amerLg->id, 'inventory_item_id' => $cup16->id], ['quantity' => 1]);

        $cappuccino = Product::firstOrCreate(['name' => 'Cappuccino'], [
            'category' => 'Espresso',
            'color_tag' => 'orange',
            'sort_order' => 3,
        ]);
        $capReg = ProductSize::firstOrCreate(['product_id' => $cappuccino->id, 'size_name' => 'Regular'], ['selling_price' => 105]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $capReg->id, 'inventory_item_id' => $beans->id], ['quantity' => 18]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $capReg->id, 'inventory_item_id' => $milk->id], ['quantity' => 160]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $capReg->id, 'inventory_item_id' => $cup12->id], ['quantity' => 1]);

        $matchaLatte = Product::firstOrCreate(['name' => 'Matcha Latte'], [
            'category' => 'Non-Coffee',
            'color_tag' => 'emerald',
            'sort_order' => 4,
        ]);
        $matchaReg = ProductSize::firstOrCreate(['product_id' => $matchaLatte->id, 'size_name' => 'Regular'], ['selling_price' => 135]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $matchaReg->id, 'inventory_item_id' => $matcha->id], ['quantity' => 6]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $matchaReg->id, 'inventory_item_id' => $milk->id], ['quantity' => 200]);
        RecipeIngredient::firstOrCreate(['product_size_id' => $matchaReg->id, 'inventory_item_id' => $cup12->id], ['quantity' => 1]);

        $croissant = Product::firstOrCreate(['name' => 'Butter Croissant'], [
            'category' => 'Pastries',
            'color_tag' => 'rose',
            'sort_order' => 5,
        ]);
        // Intentionally left without a recipe so missing-cost warning is visible
        ProductSize::firstOrCreate(['product_id' => $croissant->id, 'size_name' => 'Single'], ['selling_price' => 95]);
    }
}
