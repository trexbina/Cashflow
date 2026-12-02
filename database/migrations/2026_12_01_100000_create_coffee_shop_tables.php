<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'role')) {
                $table->string('role', 20)->default('cashier')->after('email');
            }
        });

        Schema::create('shop_settings', function (Blueprint $table) {
            $table->id();
            $table->string('shop_name')->default('BrewLedger Coffee');
            $table->string('currency_code', 10)->default('PHP');
            $table->string('currency_symbol', 8)->default('₱');
            $table->string('business_open_time', 10)->default('06:00');
            $table->string('business_close_time', 10)->default('21:00');
            $table->string('business_day_cutoff', 10)->default('04:00');
            $table->boolean('tax_enabled')->default(false);
            $table->decimal('tax_rate', 6, 4)->default(0);
            $table->boolean('cashier_can_enter_notebook')->default(true);
            $table->boolean('cashier_can_view_history')->default(true);
            $table->boolean('cashier_can_record_waste')->default(false);
            $table->timestamps();
        });

        Schema::create('payment_accounts', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('code', 40)->unique();
            $table->string('type', 20); // drawer, bank, card, ewallet
            $table->decimal('opening_balance', 12, 2)->default(0);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('inventory_items', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('sku', 40)->nullable()->unique();
            $table->string('kind', 20)->default('ingredient'); // ingredient, packaging
            $table->string('purchase_unit', 30)->default('kg');
            $table->string('recipe_unit', 30)->default('g');
            $table->decimal('conversion_factor', 14, 4)->default(1);
            $table->decimal('stock_qty', 14, 4)->default(0); // stored in recipe_unit
            $table->decimal('weighted_avg_cost', 14, 6)->default(0); // cost per recipe_unit
            $table->decimal('low_stock_threshold', 14, 4)->default(0); // in recipe_unit
            $table->decimal('reorder_qty', 14, 4)->default(1); // in purchase_unit
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('category', 60)->default('Coffee');
            $table->string('color_tag', 30)->default('amber');
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('product_sizes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('size_name', 40);
            $table->decimal('selling_price', 12, 2);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('addons', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->decimal('selling_price', 12, 2)->default(0);
            $table->foreignId('inventory_item_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('recipe_qty', 14, 4)->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('recipe_ingredients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_size_id')->constrained()->cascadeOnDelete();
            $table->foreignId('inventory_item_id')->constrained()->cascadeOnDelete();
            $table->decimal('quantity', 14, 4); // in inventory item's recipe_unit
            $table->timestamps();
            $table->unique(['product_size_id', 'inventory_item_id']);
        });

        Schema::create('shifts', function (Blueprint $table) {
            $table->id();
            $table->date('business_date')->index();
            $table->string('shift_label', 60)->default('Morning Shift');
            $table->foreignId('opened_by')->constrained('users');
            $table->foreignId('closed_by')->nullable()->constrained('users');
            $table->timestamp('opened_at');
            $table->timestamp('closed_at')->nullable();
            $table->string('status', 20)->default('open')->index(); // open, closed
            $table->decimal('opening_float', 12, 2)->default(0);
            $table->decimal('expected_drawer_cash', 12, 2)->nullable();
            $table->decimal('actual_drawer_cash', 12, 2)->nullable();
            $table->decimal('cash_variance', 12, 2)->nullable();
            $table->boolean('is_revised')->default(false);
            $table->string('revised_reason')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->string('receipt_number', 50)->unique();
            $table->string('idempotency_key', 100)->nullable()->unique();
            $table->date('business_date')->index();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('cashier_id')->constrained('users');
            $table->string('entry_source', 20)->default('pos')->index(); // pos, notebook
            $table->string('notebook_reference', 100)->nullable();
            $table->timestamp('entered_at');
            $table->decimal('gross_sales', 12, 2)->default(0);
            $table->decimal('discount_amount', 12, 2)->default(0);
            $table->decimal('tax_amount', 12, 2)->default(0);
            $table->decimal('net_sales', 12, 2)->default(0);
            $table->decimal('total_collected', 12, 2)->default(0);
            $table->decimal('total_cogs', 12, 2)->default(0);
            $table->boolean('has_missing_cost')->default(false);
            $table->string('status', 30)->default('completed')->index(); // completed, partially_refunded, refunded, voided
            $table->boolean('is_late_entry')->default(false);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('sale_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('product_size_id')->nullable()->constrained()->nullOnDelete();
            $table->string('product_name_snapshot');
            $table->string('size_name_snapshot', 60);
            $table->unsignedInteger('quantity');
            $table->decimal('unit_price_snapshot', 12, 2);
            $table->decimal('line_discount', 12, 2)->default(0);
            $table->decimal('line_total', 12, 2);
            $table->decimal('unit_cost_snapshot', 14, 6)->default(0);
            $table->decimal('line_cogs', 12, 2)->default(0);
            $table->boolean('has_missing_cost')->default(false);
            $table->timestamps();
        });

        Schema::create('sale_item_addons', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('addon_id')->nullable()->constrained()->nullOnDelete();
            $table->string('addon_name_snapshot');
            $table->decimal('unit_price_snapshot', 12, 2)->default(0);
            $table->decimal('unit_cost_snapshot', 14, 6)->default(0);
            $table->unsignedInteger('quantity')->default(1);
            $table->timestamps();
        });

        Schema::create('sale_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $table->foreignId('payment_account_id')->constrained();
            $table->decimal('amount', 12, 2);
            $table->timestamps();
        });

        Schema::create('refunds', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $table->date('business_date')->index();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('processed_by')->constrained('users');
            $table->foreignId('payment_account_id')->constrained();
            $table->decimal('amount', 12, 2);
            $table->string('reason');
            $table->boolean('stock_recovered')->default(false);
            $table->decimal('recovered_cogs', 12, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('stock_receipts', function (Blueprint $table) {
            $table->id();
            $table->string('reference_no', 60);
            $table->string('supplier_name')->nullable();
            $table->date('business_date')->index();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('total_cost', 12, 2)->default(0);
            $table->string('payment_status', 20)->default('paid'); // paid, unpaid
            $table->date('paid_at')->nullable();
            $table->foreignId('payment_account_id')->nullable()->constrained()->nullOnDelete();
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
        });

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inventory_item_id')->constrained()->cascadeOnDelete();
            $table->string('movement_type', 30)->index(); // receipt, sale_deduction, waste, count_adjustment, refund_recovery
            $table->decimal('quantity_change', 14, 4); // in recipe_unit (+/-)
            $table->decimal('unit_cost', 14, 6)->default(0);
            $table->decimal('total_cost', 12, 2)->default(0);
            $table->date('business_date')->index();
            $table->string('source_type', 60)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['source_type', 'source_id']);
        });

        Schema::create('expense_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_category_id')->constrained();
            $table->string('title');
            $table->decimal('amount', 12, 2);
            $table->date('date_incurred')->index();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->string('payment_status', 20)->default('paid'); // paid, unpaid
            $table->date('date_paid')->nullable()->index();
            $table->foreignId('payment_account_id')->nullable()->constrained()->nullOnDelete();
            $table->boolean('is_recurring')->default(false);
            $table->string('recurrence_interval', 20)->nullable(); // monthly, weekly
            $table->string('allocation_rule', 20)->default('none'); // none, spread_daily
            $table->unsignedInteger('allocation_days')->default(30);
            $table->string('receipt_ref', 120)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
        });

        Schema::create('cash_movements', function (Blueprint $table) {
            $table->id();
            $table->date('business_date')->index();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('payment_account_id')->constrained();
            $table->string('direction', 10); // in, out
            $table->string('movement_type', 30)->index(); // sale_payment, refund, expense_payment, stock_payment, owner_contribution, owner_withdrawal, transfer_in, transfer_out
            $table->decimal('amount', 12, 2);
            $table->string('transfer_group_id', 60)->nullable()->index();
            $table->string('source_type', 60)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->string('description');
            $table->foreignId('recorded_by')->constrained('users');
            $table->timestamps();
            $table->index(['source_type', 'source_id']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->string('action', 80);
            $table->string('auditable_type', 80);
            $table->unsignedBigInteger('auditable_id');
            $table->string('reason')->nullable();
            $table->json('before_state')->nullable();
            $table->json('after_state')->nullable();
            $table->timestamps();
            $table->index(['auditable_type', 'auditable_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('cash_movements');
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('expense_categories');
        Schema::dropIfExists('stock_movements');
        Schema::dropIfExists('stock_receipts');
        Schema::dropIfExists('refunds');
        Schema::dropIfExists('sale_payments');
        Schema::dropIfExists('sale_item_addons');
        Schema::dropIfExists('sale_items');
        Schema::dropIfExists('sales');
        Schema::dropIfExists('shifts');
        Schema::dropIfExists('recipe_ingredients');
        Schema::dropIfExists('addons');
        Schema::dropIfExists('product_sizes');
        Schema::dropIfExists('products');
        Schema::dropIfExists('inventory_items');
        Schema::dropIfExists('payment_accounts');
        Schema::dropIfExists('shop_settings');
    }
};
