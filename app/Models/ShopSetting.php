<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopSetting extends Model
{
    protected $fillable = [
        'shop_name',
        'currency_code',
        'currency_symbol',
        'ui_theme',
        'business_open_time',
        'business_close_time',
        'business_day_cutoff',
        'tax_enabled',
        'tax_rate',
        'profit_goal_period',
        'profit_goal_amount',
        'expense_markup_percent',
        'daily_profit_goal',
        'monthly_profit_goal',
        'yearly_profit_goal',
        'closed_weekdays',
        'cashier_can_enter_notebook',
        'cashier_can_view_history',
        'cashier_can_record_waste',
    ];

    protected function casts(): array
    {
        return [
            'tax_enabled' => 'boolean',
            'tax_rate' => 'float',
            'daily_profit_goal' => 'float',
            'monthly_profit_goal' => 'float',
            'yearly_profit_goal' => 'float',
            'closed_weekdays' => 'array',
            'cashier_can_enter_notebook' => 'boolean',
            'cashier_can_view_history' => 'boolean',
            'cashier_can_record_waste' => 'boolean',
        ];
    }

    public static function current(): self
    {
        return self::firstOrCreate(
            ['id' => 1],
            [
                'shop_name' => 'BrewLedger Coffee',
                'currency_code' => 'PHP',
                'currency_symbol' => '₱',
                'ui_theme' => 'klein',
                'business_open_time' => '06:00',
                'business_close_time' => '21:00',
                'business_day_cutoff' => '04:00',
                'tax_enabled' => false,
                'tax_rate' => 0,
                'cashier_can_enter_notebook' => true,
                'cashier_can_view_history' => true,
                'cashier_can_record_waste' => false,
            ]
        );
    }
}
