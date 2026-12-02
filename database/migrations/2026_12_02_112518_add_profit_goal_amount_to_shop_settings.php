<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('shop_settings', function (Blueprint $table) {
            $table->decimal('profit_goal_amount', 12, 2)->default(2000);
        });
        DB::table('shop_settings')->update(['profit_goal_amount' => DB::raw("CASE profit_goal_period WHEN 'monthly' THEN monthly_profit_goal WHEN 'yearly' THEN yearly_profit_goal ELSE daily_profit_goal END")]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('shop_settings', function (Blueprint $table) {
            $table->dropColumn('profit_goal_amount');
        });
    }
};
