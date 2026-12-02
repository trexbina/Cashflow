<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            CoffeeShopSeeder::class,
            CafeCatalogSeeder::class,
            DrinkSizeSeeder::class,
        ]);
    }
}
