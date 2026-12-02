<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inventory_items', function (Blueprint $table) {
            $table->string('image_url', 500)->nullable()->after('sku');
        });

        Schema::create('inventory_batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inventory_item_id')->constrained('inventory_items')->cascadeOnDelete();
            $table->string('batch_code', 60);
            $table->decimal('packs_initial', 14, 4)->default(1);
            $table->decimal('pack_size', 14, 4)->default(1);
            $table->decimal('initial_qty', 14, 4);
            $table->decimal('remaining_qty', 14, 4);
            $table->decimal('cost_per_pack', 12, 2)->default(0);
            $table->decimal('unit_cost', 12, 6)->default(0);
            $table->date('received_date');
            $table->date('expiry_date')->nullable();
            $table->foreignId('stock_receipt_id')->nullable()->constrained('stock_receipts')->nullOnDelete();
            $table->string('status', 20)->default('active'); // active, depleted
            $table->timestamps();

            $table->index(['inventory_item_id', 'status', 'received_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_batches');
        Schema::table('inventory_items', function (Blueprint $table) {
            $table->dropColumn('image_url');
        });
    }
};

