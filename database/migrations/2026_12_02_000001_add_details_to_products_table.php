<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('image_url', 500)->nullable()->after('color_tag');
            $table->text('description')->nullable()->after('image_url');
            $table->string('prep_time', 40)->nullable()->after('description');
            $table->string('status', 30)->default('active')->after('prep_time');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn(['image_url', 'description', 'prep_time', 'status']);
        });
    }
};

