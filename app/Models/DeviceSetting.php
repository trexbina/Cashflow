<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeviceSetting extends Model
{
    protected $fillable = [
        'profile_name',
        'wifi_enabled',
        'bluetooth_enabled',
        'airdrop_enabled',
        'focus_mode',
        'brightness',
        'volume',
        'appearance',
        'backdrop',
    ];

    protected function casts(): array
    {
        return [
            'wifi_enabled' => 'boolean',
            'bluetooth_enabled' => 'boolean',
            'airdrop_enabled' => 'boolean',
            'focus_mode' => 'boolean',
            'brightness' => 'integer',
            'volume' => 'integer',
        ];
    }
}
