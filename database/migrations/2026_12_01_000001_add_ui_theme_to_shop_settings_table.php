<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('shop_settings', 'ui_theme')) {
            Schema::table('shop_settings', function (Blueprint $table) {
                $table->string('ui_theme', 32)->default('klein')->after('currency_symbol');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('shop_settings', 'ui_theme')) {
            Schema::table('shop_settings', function (Blueprint $table) {
                $table->dropColumn('ui_theme');
            });
        }
    }
};
