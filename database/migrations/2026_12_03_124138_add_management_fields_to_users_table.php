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
        Schema::table('users', function (Blueprint $table) {
            $table->string('position', 80)->nullable()->after('role');
            $table->string('phone', 40)->nullable()->after('position');
            $table->boolean('is_active')->default(true)->after('phone');
            $table->json('permissions')->nullable()->after('is_active');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['position', 'phone', 'is_active', 'permissions']);
        });
    }
};
