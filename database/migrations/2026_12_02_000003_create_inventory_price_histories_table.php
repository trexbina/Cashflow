<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_price_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inventory_item_id')->constrained('inventory_items')->cascadeOnDelete();
            $table->decimal('old_unit_cost', 12, 6)->default(0);
            $table->decimal('new_unit_cost', 12, 6)->default(0);
            $table->decimal('old_pack_cost', 12, 2)->default(0);
            $table->decimal('new_pack_cost', 12, 2)->default(0);
            $table->string('source', 60)->default('Manual Update');
            $table->string('notes', 255)->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['inventory_item_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_price_histories');
    }
};

