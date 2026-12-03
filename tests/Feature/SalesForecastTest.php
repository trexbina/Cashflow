<?php

namespace Tests\Feature;

use App\Models\PaymentAccount;
use App\Models\Refund;
use App\Models\Sale;
use App\Models\User;
use App\Services\AnalyticsService;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Tests\TestCase;

class SalesForecastTest extends TestCase
{
    use DatabaseMigrations;

    /** @return array{'--path': list<string>} */
    protected function migrateFreshUsing(): array
    {
        return ['--path' => [
            'database/migrations/0001_01_01_000000_create_users_table.php',
            'database/migrations/2026_12_01_100000_create_coffee_shop_tables.php',
            'database/migrations/2026_12_02_100000_add_soft_deletes_to_sales_table.php',
        ]];
    }

    public function test_forecast_uses_completed_weeks_and_books_returns_on_the_refund_date(): void
    {
        $this->travelTo(now()->startOfDay());
        $user = User::factory()->create();
        $analytics = app(AnalyticsService::class);
        $this->assertNull($analytics->salesForecast());

        foreach ([7, 0, 14, 13] as $daysAgo) {
            $sale = Sale::create([
                'business_date' => today()->subDays($daysAgo),
                'entered_at' => now(),
                'receipt_number' => "receipt-{$daysAgo}",
                'cashier_id' => $user->id,
                'gross_sales' => 100,
                'discount_amount' => 10,
                'status' => $daysAgo === 13 ? 'voided' : 'completed',
            ]);
            if ($daysAgo === 7) {
                $this->assertNull($analytics->salesForecast());
                $account = PaymentAccount::create(['name' => 'Drawer', 'code' => 'test', 'type' => 'drawer']);
                Refund::create([
                    'sale_id' => $sale->id, 'processed_by' => $user->id, 'payment_account_id' => $account->id,
                    'business_date' => today()->subDays(6), 'amount' => 10, 'reason' => 'Return',
                ]);
            }
        }

        $forecast = $analytics->salesForecast();
        $this->assertSame(2, $forecast['weeks']);
        $this->assertSame(today()->toDateString(), $forecast['days'][0]['date']);
        $this->assertSame([90.0, -5.0, 0.0, 0.0, 0.0, 0.0, 0.0], array_column($forecast['days'], 'estimate'));
        $this->assertSame(85.0, $forecast['total']);
        $this->assertSame(80.0, $forecast['previous_week']);
    }
}
