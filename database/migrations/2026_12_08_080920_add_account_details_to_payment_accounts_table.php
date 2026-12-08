<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('payment_accounts', function (Blueprint $table) {
            if (! Schema::hasColumn('payment_accounts', 'account_holder_name')) {
                $table->string('account_holder_name', 120)->nullable()->after('name');
            }
            if (! Schema::hasColumn('payment_accounts', 'account_number')) {
                $table->string('account_number', 60)->nullable()->after('account_holder_name');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('payment_accounts', function (Blueprint $table) {
            if (Schema::hasColumn('payment_accounts', 'account_number')) {
                $table->dropColumn('account_number');
            }
            if (Schema::hasColumn('payment_accounts', 'account_holder_name')) {
                $table->dropColumn('account_holder_name');
            }
        });
    }
};
