<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('device_settings', function (Blueprint $table) {
            $table->id();
            $table->string('profile_name')->default('Default Workspace');
            $table->boolean('wifi_enabled')->default(true);
            $table->boolean('bluetooth_enabled')->default(true);
            $table->boolean('airdrop_enabled')->default(false);
            $table->boolean('focus_mode')->default(false);
            $table->unsignedTinyInteger('brightness')->default(78);
            $table->unsignedTinyInteger('volume')->default(62);
            $table->string('appearance')->default('dark');
            $table->string('backdrop')->default('aurora');
            $table->timestamps();
        });

        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->string('action');
            $table->string('detail')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
        Schema::dropIfExists('device_settings');
    }
};
