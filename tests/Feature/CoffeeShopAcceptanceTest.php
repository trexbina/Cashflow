<?php
<?php

namespace Tests\Feature;

use App\Models\CashMovement;
use App\Models\ExpenseCategory;
use App\Models\InventoryItem;
use App\Models\PaymentAccount;
use App\Models\Product;
use App\Models\ProductSize;
use App\Models\Sale;
use App\Models\Shift;
use App\Models\User;
use App\Services\AnalyticsService;
use App\Services\ExpenseService;
use App\Services\InventoryService;
use App\Services\SalesService;
use Database\Seeders\CoffeeShopSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CoffeeShopAcceptanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_complete_coffee_shop_acceptance_workflow(): void
    {
        $this->seed(CoffeeShopSeeder::class);

        $owner = User::where('role', 'owner')->firstOrFail();
        $drawer = PaymentAccount::where('code', 'cash_drawer')->firstOrFail();
        $ewallet = PaymentAccount::where('code', 'e_wallet')->firstOrFail();
        $bank = PaymentAccount::where('code', 'bank')->firstOrFail();

        $latte = Product::where('name', 'Latte')->firstOrFail();
        $latteRegular = ProductSize::where('product_id', $latte->id)
            ->where('size_name', 'Regular')
            ->firstOrFail();

        // Verify saved recipe cost is exactly 35.00
        $recipeCost = $latteRegular->computeRecipeCost();
        $this->assertEquals(35.0, round($recipeCost['cost'], 2));
        $this->assertFalse($recipeCost['has_missing_cost']);

        $businessDate = '2026-12-01';

        // 1. Start shift with 200 in the drawer
        $shift = Shift::create([
            'business_date' => $businessDate,
            'shift_label' => 'Morning Shift',
            'opened_by' => $owner->id,
            'opened_at' => now(),
            'status' => 'open',
            'opening_float' => 200.00,
        ]);

        $salesService = app(SalesService::class);
        $expenseService = app(ExpenseService::class);
        $inventoryService = app(InventoryService::class);
        $analytics = app(AnalyticsService::class);

        // 2. Sell 10 lattes at 100 each (saved recipe cost 35 each), collecting 600 cash + 400 e-wallet
        $salePayload = [
            'idempotency_key' => 'acceptance-sale-001',
            'entry_source' => 'pos',
            'business_date' => $businessDate,
            'shift_id' => $shift->id,
            'cashier_id' => $owner->id,
            'items' => [
                [
                    'product_size_id' => $latteRegular->id,
                    'quantity' => 10,
                    'line_discount' => 0,
                    'addon_ids' => [],
                ],
            ],
            'payments' => [
                ['payment_account_id' => $drawer->id, 'amount' => 600.00],
                ['payment_account_id' => $ewallet->id, 'amount' => 400.00],
            ],
        ];

        $sale1 = $salesService->recordSale($salePayload, $owner);

        // 3. Saving the same sale twice must leave totals unchanged (idempotency)
        $sale2 = $salesService->recordSale($salePayload, $owner);
        $this->assertEquals($sale1->id, $sale2->id);
        $this->assertEquals(1, Sale::count());

        // 4. Incur and pay a 200 operating expense from the drawer
        $category = ExpenseCategory::firstOrFail();
        $expense = $expenseService->recordExpense([
            'expense_category_id' => $category->id,
            'title' => 'Cleaning Supplies & Ice',
            'amount' => 200.00,
            'date_incurred' => $businessDate,
            'shift_id' => $shift->id,
            'payment_status' => 'paid',
            'date_paid' => $businessDate,
            'payment_account_id' => $drawer->id,
        ], $owner);

        // 5. Receive 500 of new stock and pay for it from the drawer
        $beans = InventoryItem::where('sku', 'ING-BEANS')->firstOrFail();
        $receipt = $inventoryService->receiveStock([
            'inventory_item_id' => $beans->id,
            'purchase_qty' => 1, // 1 kg = 1000 g
            'total_cost' => 500.00,
            'business_date' => $businessDate,
            'payment_status' => 'paid',
            'payment_account_id' => $drawer->id,
            'shift_id' => $shift->id,
            'reference_no' => 'RCV-TEST-001',
        ], $owner);

        // 6. Verify Shift Report numbers
        $shiftReport = $analytics->shiftSummary($shift->fresh());
        $this->assertEquals(1000.00, $shiftReport['net_sales']);
        $this->assertEquals(350.00, $shiftReport['cogs']);
        $this->assertEquals(650.00, $shiftReport['gross_profit']);
        $this->assertEquals(200.00, $shiftReport['operating_expenses']);
        $this->assertEquals(450.00, $shiftReport['operating_profit']);
        $this->assertEquals(100.00, $shiftReport['expected_drawer_cash']);

        // 7. Close shift with actual count of 95 -> cash shortage of 5 (-5 variance)
        $this->actingAs($owner)
            ->post("/shifts/{$shift->id}/close", ['actual_drawer_cash' => 95.00])
            ->assertRedirect();

        $shift->refresh();
        $this->assertEquals('closed', $shift->status);
        $this->assertEquals(100.00, $shift->expected_drawer_cash);
        $this->assertEquals(95.00, $shift->actual_drawer_cash);
        $this->assertEquals(-5.00, $shift->cash_variance);

        // 8. Verify Daily Report matches exactly
        $daily = $analytics->periodSummary($businessDate, $businessDate);
        $this->assertEquals(1000.00, $daily['net_sales']);
        $this->assertEquals(350.00, $daily['cogs']);
        $this->assertEquals(650.00, $daily['gross_profit']);
        $this->assertEquals(200.00, $daily['operating_expenses']);
        $this->assertEquals(450.00, $daily['operating_profit']);

        // 9. Verify every cash movement is traceable to its source
        $saleMovements = CashMovement::where('source_type', 'sale')->where('source_id', $sale1->id)->get();
        $this->assertCount(2, $saleMovements);
        $this->assertEquals(1000.00, (float) $saleMovements->sum('amount'));

        $this->assertTrue(
            CashMovement::where('source_type', 'expense')->where('source_id', $expense->id)->exists()
        );
        $this->assertTrue(
            CashMovement::where('source_type', 'stock_receipt')->where('source_id', $receipt->id)->exists()
        );

        // 10. Verify changing selling price later does NOT rewrite historical sale
        $latteRegular->update(['selling_price' => 150.00]);
        $dailyAfterPriceChange = $analytics->periodSummary($businessDate, $businessDate);
        $this->assertEquals(1000.00, $dailyAfterPriceChange['net_sales']);
        $this->assertEquals(350.00, $dailyAfterPriceChange['cogs']);

        // 11. Verify internal transfer between accounts is excluded from consolidated cash flow & profit
        $this->actingAs($owner)
            ->post('/cash-flow/manual', [
                'type' => 'transfer',
                'business_date' => $businessDate,
                'amount' => 300.00,
                'payment_account_id' => $ewallet->id,
                'to_payment_account_id' => $bank->id,
                'description' => 'Move e-wallet to bank',
            ])
            ->assertRedirect();

        $dailyAfterTransfer = $analytics->periodSummary($businessDate, $businessDate);
        $this->assertEquals(450.00, $dailyAfterTransfer['operating_profit']);
        $this->assertEquals(1000.00, $dailyAfterTransfer['consolidated_cash_in']);
        $this->assertEquals(700.00, $dailyAfterTransfer['consolidated_cash_out']); // 200 expense + 500 stock
    }

    public function test_daily_operating_expenses_and_profit_goal_example(): void
    {
        $this->seed(CoffeeShopSeeder::class);

        $cashier = User::where('role', 'cashier')->firstOrFail();
        $drawer = PaymentAccount::where('code', 'cash_drawer')->firstOrFail();
        $latte = Product::where('name', 'Latte')->firstOrFail();
        $latteRegular = ProductSize::where('product_id', $latte->id)
            ->where('size_name', 'Regular')
            ->firstOrFail();

        $businessDate = '2026-12-02';
        $shift = Shift::create([
            'business_date' => $businessDate,
            'shift_label' => 'Full Day Shift',
            'opened_by' => $cashier->id,
            'opened_at' => now(),
            'status' => 'open',
            'opening_float' => 500.00,
        ]);

        // 40 lattes @ 100 = 4,000 net sales, COGS = 40 * 35 = 1,400
        app(SalesService::class)->recordSale([
            'idempotency_key' => 'daily-exp-example-001',
            'entry_source' => 'pos',
            'business_date' => $businessDate,
            'shift_id' => $shift->id,
            'cashier_id' => $cashier->id,
            'items' => [['product_size_id' => $latteRegular->id, 'quantity' => 40]],
            'payments' => [['payment_account_id' => $drawer->id, 'amount' => 4000.00]],
        ], $cashier);

        $wagesCat = ExpenseCategory::firstOrCreate(['name' => 'Shift Wages']);
        $cleanCat = ExpenseCategory::firstOrCreate(['name' => 'Cleaning Supplies']);

        // Cashier records 700 unpaid shift wages + 150 cleaning supplies paid from drawer
        $expenseService = app(ExpenseService::class);
        $expenseService->recordExpense([
            'expense_category_id' => $wagesCat->id,
            'title' => 'Shift Wages',
            'amount' => 700.00,
            'date_incurred' => $businessDate,
            'shift_id' => $shift->id,
            'payment_status' => 'unpaid',
        ], $cashier);

        $expenseService->recordExpense([
            'expense_category_id' => $cleanCat->id,
            'title' => 'Cleaning Supplies',
            'amount' => 150.00,
            'date_incurred' => $businessDate,
            'shift_id' => $shift->id,
            'payment_status' => 'paid',
            'date_paid' => $businessDate,
            'payment_account_id' => $drawer->id,
        ], $cashier);

        $analytics = app(AnalyticsService::class);
        $daily = $analytics->periodSummary($businessDate, $businessDate);

        $this->assertEquals(4000.00, $daily['net_sales']);
        $this->assertEquals(1400.00, $daily['cogs']);
        $this->assertEquals(850.00, $daily['operating_expenses']);
        $this->assertEquals(1750.00, $daily['operating_profit']);
        $this->assertEquals(2000.00, $daily['profit_goal']);
        $this->assertEquals(-250.00, $daily['profit_goal_variance']); // 250 short

        // Expected drawer cash: 500 float + 4,000 cash sales - 150 paid cleaning (700 unpaid does NOT reduce drawer!) = 4,350
        $shiftReport = $analytics->shiftSummary($shift->fresh());
        $this->assertEquals(4350.00, $shiftReport['expected_drawer_cash']);
    }
}
