<?php

namespace App\Services;

use App\Models\Addon;
use App\Models\AuditLog;
use App\Models\CashMovement;
use App\Models\InventoryItem;
use App\Models\PaymentAccount;
use App\Models\ProductSize;
use App\Models\Refund;
use App\Models\Sale;
use App\Models\SalePayment;
use App\Models\Shift;
use App\Models\ShopSetting;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SalesService
{
    public function __construct(private AnalyticsService $analytics) {}

    public function findLikelyDuplicates(string $businessDate, float $totalCollected, ?string $notebookRef = null): array
    {
        $query = Sale::query()
            ->whereDate('business_date', $businessDate)
            ->where('status', '!=', 'voided');

        $matches = $query->where(function ($q) use ($totalCollected, $notebookRef) {
            $q->whereBetween('total_collected', [$totalCollected - 0.01, $totalCollected + 0.01]);
            if ($notebookRef) {
                $q->orWhere('notebook_reference', $notebookRef);
            }
        })
            ->latest('entered_at')
            ->limit(5)
            ->get(['id', 'receipt_number', 'business_date', 'total_collected', 'entry_source', 'notebook_reference', 'entered_at']);

        return $matches->toArray();
    }

    public function recordSale(array $data, User $actor): Sale
    {
        $idempotencyKey = $data['idempotency_key'] ?? null;
        if ($idempotencyKey) {
            $existing = Sale::where('idempotency_key', $idempotencyKey)
                ->with(['items.addons', 'payments.paymentAccount', 'cashier', 'shift'])
                ->first();
            if ($existing) {
                return $existing;
            }
        }

        return DB::transaction(function () use ($data, $actor, $idempotencyKey) {
            // Double-check inside transaction for race conditions
            if ($idempotencyKey) {
                $existing = Sale::where('idempotency_key', $idempotencyKey)->lockForUpdate()->first();
                if ($existing) {
                    return $existing->load(['items.addons', 'payments.paymentAccount', 'cashier', 'shift']);
                }
            }

            $settings = ShopSetting::current();
            $entrySource = $data['entry_source'] ?? 'pos';
            $businessDate = $data['business_date'] ?? now()->toDateString();
            $shiftId = $data['shift_id'] ?? null;
            $shift = $shiftId ? Shift::lockForUpdate()->find($shiftId) : null;

            $isLateEntry = false;
            if ($entrySource === 'notebook' && $shift && $shift->status === 'closed') {
                if (! $actor->isOwner()) {
                    throw ValidationException::withMessages([
                        'shift_id' => 'Only the Owner can post a late notebook sale into a closed shift.',
                    ]);
                }
                $isLateEntry = true;
            }

            $orderDiscount = max(0, (float) ($data['order_discount'] ?? 0));
            $grossSales = 0.0;
            $totalLineDiscounts = 0.0;
            $totalCogs = 0.0;
            $saleHasMissingCost = false;

            $preparedItems = [];
            $stockDeductions = []; // inventory_item_id => ['qty' => float, 'unit_cost' => float]

            foreach ($data['items'] as $rawItem) {
                $size = ProductSize::with(['product', 'finishedGood', 'recipeIngredients.inventoryItem'])
                    ->findOrFail($rawItem['product_size_id']);
                if (! $size->is_active || ! $size->product->is_active) {
                    throw ValidationException::withMessages(['items' => 'A selected serving is no longer available. Refresh the menu and select a current size.']);
                }
                $qty = max(1, (int) $rawItem['quantity']);
                $lineDiscount = max(0, (float) ($rawItem['line_discount'] ?? 0));

                $recipeInfo = $size->computeRecipeCost();
                $unitCost = $recipeInfo['cost'];
                $itemMissingCost = $recipeInfo['has_missing_cost'];

                if ($box = $size->finishedGood) {
                    $stockDeductions[$box->id] ??= ['qty' => 0.0, 'unit_cost' => (float) $box->weighted_avg_cost];
                    $stockDeductions[$box->id]['qty'] += $qty;
                }

                // Track recipe ingredient deductions
                foreach ($box ? [] : $size->recipeIngredients as $ri) {
                    $inv = $ri->inventoryItem;
                    if (! $inv) {
                        continue;
                    }
                    $deductQty = (float) $ri->quantity * $qty;
                    if (! isset($stockDeductions[$inv->id])) {
                        $stockDeductions[$inv->id] = ['qty' => 0.0, 'unit_cost' => (float) $inv->weighted_avg_cost];
                    }
                    $stockDeductions[$inv->id]['qty'] += $deductQty;
                }

                // Process add-ons
                $addonPricePerDrink = 0.0;
                $addonCostPerDrink = 0.0;
                $preparedAddons = [];
                foreach ($rawItem['addon_ids'] ?? [] as $addonId) {
                    $addon = Addon::with('inventoryItem')->find($addonId);
                    if (! $addon) {
                        continue;
                    }
                    $addonPricePerDrink += (float) $addon->selling_price;
                    $addonUnitCost = 0.0;
                    if ($addon->inventoryItem && (float) $addon->recipe_qty > 0) {
                        $inv = $addon->inventoryItem;
                        $addonUnitCost = (float) $addon->recipe_qty * (float) $inv->weighted_avg_cost;
                        if ((float) $inv->weighted_avg_cost <= 0) {
                            $itemMissingCost = true;
                        }
                        $deductQty = (float) $addon->recipe_qty * $qty;
                        if (! isset($stockDeductions[$inv->id])) {
                            $stockDeductions[$inv->id] = ['qty' => 0.0, 'unit_cost' => (float) $inv->weighted_avg_cost];
                        }
                        $stockDeductions[$inv->id]['qty'] += $deductQty;
                    }
                    $addonCostPerDrink += $addonUnitCost;
                    $preparedAddons[] = [
                        'addon_id' => $addon->id,
                        'addon_name_snapshot' => $addon->name,
                        'unit_price_snapshot' => (float) $addon->selling_price,
                        'unit_cost_snapshot' => round($addonUnitCost, 6),
                        'quantity' => $qty,
                    ];
                }

                $unitPrice = (float) $size->selling_price + $addonPricePerDrink;
                $lineGross = round($unitPrice * $qty, 2);
                $lineTotal = max(0, round($lineGross - $lineDiscount, 2));
                $combinedUnitCost = round($unitCost + $addonCostPerDrink, 6);
                $lineCogs = round($combinedUnitCost * $qty, 2);

                $grossSales += $lineGross;
                $totalLineDiscounts += $lineDiscount;
                $totalCogs += $lineCogs;
                if ($itemMissingCost) {
                    $saleHasMissingCost = true;
                }

                $preparedItems[] = [
                    'product_id' => $size->product_id,
                    'product_size_id' => $size->id,
                    'product_name_snapshot' => $size->product->name,
                    'size_name_snapshot' => $size->size_name,
                    'quantity' => $qty,
                    'unit_price_snapshot' => $unitPrice,
                    'line_discount' => $lineDiscount,
                    'line_total' => $lineTotal,
                    'unit_cost_snapshot' => $combinedUnitCost,
                    'line_cogs' => $lineCogs,
                    'has_missing_cost' => $itemMissingCost,
                    'addons' => $preparedAddons,
                ];
            }

            $totalDiscount = round(min($grossSales, $totalLineDiscounts + $orderDiscount), 2);
            $netSales = round(max(0, $grossSales - $totalDiscount), 2);
            $taxAmount = $settings->tax_enabled
                ? round($netSales * (float) $settings->tax_rate, 2)
                : 0.0;
            $totalCollected = round($netSales + $taxAmount, 2);

            // Validate payments sum matches totalCollected
            $payments = $data['payments'] ?? [];
            $paidTotal = round(collect($payments)->sum(fn ($p) => (float) $p['amount']), 2);
            if (abs($paidTotal - $totalCollected) > 0.01) {
                throw ValidationException::withMessages([
                    'payments' => "Payment total ({$paidTotal}) must equal order total ({$totalCollected}).",
                ]);
            }

            $receiptNumber = sprintf(
                '%s-%s-%04d',
                $entrySource === 'notebook' ? 'NB' : 'POS',
                str_replace('-', '', $businessDate),
                (Sale::withTrashed()->whereDate('business_date', $businessDate)->count() + 1)
            );
            // Ensure uniqueness even under concurrent inserts
            while (Sale::withTrashed()->where('receipt_number', $receiptNumber)->exists()) {
                $receiptNumber .= '-'.random_int(10, 99);
            }

            $sale = Sale::create([
                'receipt_number' => $receiptNumber,
                'idempotency_key' => $idempotencyKey,
                'business_date' => $businessDate,
                'shift_id' => $shift?->id,
                'cashier_id' => $data['cashier_id'] ?? $actor->id,
                'entry_source' => $entrySource,
                'notebook_reference' => $data['notebook_reference'] ?? null,
                'entered_at' => now(),
                'gross_sales' => round($grossSales, 2),
                'discount_amount' => $totalDiscount,
                'tax_amount' => $taxAmount,
                'net_sales' => $netSales,
                'total_collected' => $totalCollected,
                'total_cogs' => round($totalCogs, 2),
                'has_missing_cost' => $saleHasMissingCost,
                'status' => 'completed',
                'is_late_entry' => $isLateEntry,
                'notes' => $data['notes'] ?? null,
            ]);

            foreach ($preparedItems as $itemData) {
                $addons = $itemData['addons'];
                unset($itemData['addons']);
                $saleItem = $sale->items()->create($itemData);
                foreach ($addons as $addonData) {
                    $saleItem->addons()->create($addonData);
                }
            }

            foreach ($payments as $p) {
                $amount = round((float) $p['amount'], 2);
                if ($amount <= 0) {
                    continue;
                }
                $account = PaymentAccount::findOrFail($p['payment_account_id']);
                SalePayment::create([
                    'sale_id' => $sale->id,
                    'payment_account_id' => $account->id,
                    'amount' => $amount,
                ]);
                CashMovement::create([
                    'business_date' => $businessDate,
                    'shift_id' => $shift?->id,
                    'payment_account_id' => $account->id,
                    'direction' => 'in',
                    'movement_type' => 'sale_payment',
                    'amount' => $amount,
                    'source_type' => 'sale',
                    'source_id' => $sale->id,
                    'description' => "Sale {$sale->receipt_number} ({$account->name})",
                    'recorded_by' => $actor->id,
                ]);
            }

            // Deduct inventory (FIFO oldest batches first)
            $inventoryService = app(InventoryService::class);
            foreach ($stockDeductions as $invId => $ded) {
                $inv = InventoryItem::lockForUpdate()->find($invId);
                if (! $inv) {
                    continue;
                }
                $fifoDeductions = $inventoryService->deductFifo($inv, (float) $ded['qty']);
                $inv->stock_qty = round((float) $inv->stock_qty - $ded['qty'], 4);
                $inv->save();

                StockMovement::create([
                    'inventory_item_id' => $inv->id,
                    'movement_type' => 'sale_deduction',
                    'fifo_deductions' => $fifoDeductions,
                    'quantity_change' => -$ded['qty'],
                    'unit_cost' => $ded['unit_cost'],
                    'total_cost' => round($ded['qty'] * $ded['unit_cost'], 2),
                    'business_date' => $businessDate,
                    'source_type' => 'sale',
                    'source_id' => $sale->id,
                    'notes' => "Deducted for {$sale->receipt_number}",
                    'recorded_by' => $actor->id,
                ]);
            }

            $isBackdated = $businessDate < now()->toDateString();
            AuditLog::create([
                'user_id' => $actor->id,
                'action' => $isBackdated ? 'backdated_sale_recorded' : 'sale_recorded',
                'auditable_type' => 'sale',
                'auditable_id' => $sale->id,
                'reason' => sprintf(
                    '%s saved for target date %s (Total: %s%s)',
                    $sale->receipt_number,
                    $businessDate,
                    number_format($sale->total_collected, 2),
                    $isBackdated ? ', backdated entry' : ''
                ),
                'after_state' => [
                    'receipt_number' => $sale->receipt_number,
                    'business_date' => $businessDate,
                    'net_sales' => $sale->net_sales,
                    'total_cogs' => $sale->total_cogs,
                    'entry_source' => $entrySource,
                ],
            ]);

            if ($isLateEntry && $shift) {
                $before = $shift->toArray();
                $expected = $this->analytics->calculateExpectedDrawerCash($shift);
                $shift->is_revised = true;
                $shift->revised_reason = "Late notebook sale {$sale->receipt_number} added";
                $shift->expected_drawer_cash = $expected;
                if ($shift->actual_drawer_cash !== null) {
                    $shift->cash_variance = round((float) $shift->actual_drawer_cash - $expected, 2);
                }
                $shift->save();

                AuditLog::create([
                    'user_id' => $actor->id,
                    'action' => 'late_notebook_sale_added',
                    'auditable_type' => 'shift',
                    'auditable_id' => $shift->id,
                    'reason' => "Late notebook entry {$sale->receipt_number}",
                    'before_state' => $before,
                    'after_state' => $shift->fresh()->toArray(),
                ]);
            }

            return $sale->load(['items.addons', 'payments.paymentAccount', 'cashier', 'shift']);
        });
    }

    public function voidSale(Sale $sale, string $reason, User $actor): void
    {
        abort_unless($actor->isOwner(), 403);
        DB::transaction(function () use ($sale, $reason, $actor) {
            $sale = Sale::lockForUpdate()->findOrFail($sale->id);
            if ($sale->status !== 'completed' || $sale->refunds()->exists()) {
                throw ValidationException::withMessages(['reason' => 'Only completed sales without refunds can be voided.']);
            }

            $shift = $sale->shift_id ? Shift::lockForUpdate()->find($sale->shift_id) : null;
            $deductions = StockMovement::where('source_type', 'sale')->where('source_id', $sale->id)
                ->where('movement_type', 'sale_deduction')->orderBy('inventory_item_id')->get();

            foreach ($deductions as $movement) {
                $item = InventoryItem::lockForUpdate()->findOrFail($movement->inventory_item_id);
                $qty = abs($movement->quantity_change);
                foreach ($movement->fifo_deductions ?? [] as $batchId => $used) {
                    $batch = $item->batches()->lockForUpdate()->findOrFail($batchId);
                    $batch->update(['remaining_qty' => round($batch->remaining_qty + $used, 4), 'status' => 'active']);
                }
                // Older sales recorded item deductions without lot IDs.
                if ($movement->fifo_deductions === null && $item->batches()->exists()) {
                    $item->batches()->create([
                        'batch_code' => 'VOID-'.$movement->id, 'packs_initial' => 1, 'pack_size' => $qty,
                        'initial_qty' => $qty, 'remaining_qty' => $qty, 'unit_cost' => $movement->unit_cost,
                        'cost_per_pack' => $movement->total_cost, 'received_date' => $sale->business_date,
                    ]);
                }
                $priorQty = max(0, $item->stock_qty);
                $item->update([
                    'stock_qty' => round($item->stock_qty + $qty, 4),
                    'weighted_avg_cost' => ($priorQty * $item->weighted_avg_cost + $qty * $movement->unit_cost) / ($priorQty + $qty),
                ]);
                $item->movements()->create([
                    'movement_type' => 'void_recovery', 'quantity_change' => $qty, 'unit_cost' => $movement->unit_cost,
                    'total_cost' => $movement->total_cost, 'business_date' => $sale->business_date,
                    'source_type' => 'sale', 'source_id' => $sale->id, 'notes' => $reason, 'recorded_by' => $actor->id,
                ]);
            }

            CashMovement::where('source_type', 'sale')->where('source_id', $sale->id)
                ->where('movement_type', 'sale_payment')->delete();
            $sale->update(['status' => 'voided']);
            if ($shift && $shift->status === 'closed') {
                $expected = $this->analytics->calculateExpectedDrawerCash($shift);
                $shift->update([
                    'is_revised' => true, 'revised_reason' => "Voided {$sale->receipt_number}",
                    'expected_drawer_cash' => $expected,
                    'cash_variance' => $shift->actual_drawer_cash === null ? null : round($shift->actual_drawer_cash - $expected, 2),
                ]);
            }
            AuditLog::create([
                'user_id' => $actor->id, 'action' => 'sale_voided', 'auditable_type' => 'sale',
                'auditable_id' => $sale->id, 'reason' => $reason, 'before_state' => ['status' => 'completed'],
                'after_state' => ['status' => 'voided', 'receipt_number' => $sale->receipt_number],
            ]);
        }, 3);
    }

    public function processRefund(Sale $sale, array $data, User $actor): Refund
    {
        if (! $actor->isOwner()) {
            throw ValidationException::withMessages([
                'permission' => 'Only the Owner can process refunds or corrections.',
            ]);
        }

        return DB::transaction(function () use ($sale, $data, $actor) {
            $sale = Sale::lockForUpdate()->with(['items', 'refunds', 'shift'])->findOrFail($sale->id);
            if ($sale->status === 'voided') {
                throw ValidationException::withMessages(['amount' => 'This sale has already been voided.']);
            }
            $alreadyRefunded = (float) $sale->refunds->sum('amount');
            $remaining = round((float) $sale->total_collected - $alreadyRefunded, 2);
            $refundAmount = round((float) $data['amount'], 2);

            if ($refundAmount <= 0 || $refundAmount > $remaining + 0.01) {
                throw ValidationException::withMessages([
                    'amount' => "Refund amount must be between 0.01 and {$remaining}.",
                ]);
            }

            $beforeSale = $sale->toArray();
            $account = PaymentAccount::findOrFail($data['payment_account_id']);
            $stockRecovered = (bool) ($data['stock_recovered'] ?? false);
            $recoveredCogs = 0.0;

            if ($stockRecovered) {
                // Only recover proportional stock if explicitly confirmed (e.g. unopened packaged item)
                $ratio = (float) $sale->total_collected > 0
                    ? min(1.0, $refundAmount / (float) $sale->total_collected)
                    : 1.0;

                $saleDeductions = StockMovement::where('source_type', 'sale')
                    ->where('source_id', $sale->id)
                    ->where('movement_type', 'sale_deduction')
                    ->get();

                foreach ($saleDeductions as $mov) {
                    $inv = InventoryItem::lockForUpdate()->find($mov->inventory_item_id);
                    if (! $inv) {
                        continue;
                    }
                    $restoreQty = round(abs((float) $mov->quantity_change) * $ratio, 4);
                    $restoreCost = round($restoreQty * (float) $mov->unit_cost, 2);
                    $inv->stock_qty = round((float) $inv->stock_qty + $restoreQty, 4);
                    $inv->save();
                    $recoveredCogs += $restoreCost;

                    StockMovement::create([
                        'inventory_item_id' => $inv->id,
                        'movement_type' => 'refund_recovery',
                        'quantity_change' => $restoreQty,
                        'unit_cost' => $mov->unit_cost,
                        'total_cost' => $restoreCost,
                        'business_date' => $data['business_date'] ?? now()->toDateString(),
                        'source_type' => 'sale',
                        'source_id' => $sale->id,
                        'notes' => "Recovered stock on refund of {$sale->receipt_number}",
                        'recorded_by' => $actor->id,
                    ]);
                }
            }

            $refund = Refund::create([
                'sale_id' => $sale->id,
                'business_date' => $data['business_date'] ?? $sale->business_date->toDateString(),
                'shift_id' => $data['shift_id'] ?? $sale->shift_id,
                'processed_by' => $actor->id,
                'payment_account_id' => $account->id,
                'amount' => $refundAmount,
                'reason' => $data['reason'],
                'stock_recovered' => $stockRecovered,
                'recovered_cogs' => round($recoveredCogs, 2),
            ]);

            CashMovement::create([
                'business_date' => $refund->business_date->toDateString(),
                'shift_id' => $refund->shift_id,
                'payment_account_id' => $account->id,
                'direction' => 'out',
                'movement_type' => 'refund',
                'amount' => $refundAmount,
                'source_type' => 'refund',
                'source_id' => $refund->id,
                'description' => "Refund for {$sale->receipt_number}: {$data['reason']}",
                'recorded_by' => $actor->id,
            ]);

            $newTotalRefunded = round($alreadyRefunded + $refundAmount, 2);
            $sale->status = $newTotalRefunded >= (float) $sale->total_collected - 0.01
                ? 'refunded'
                : 'partially_refunded';
            $sale->save();

            AuditLog::create([
                'user_id' => $actor->id,
                'action' => 'sale_refunded',
                'auditable_type' => 'sale',
                'auditable_id' => $sale->id,
                'reason' => $data['reason'],
                'before_state' => $beforeSale,
                'after_state' => $sale->fresh()->toArray(),
            ]);

            if ($sale->shift && $sale->shift->status === 'closed') {
                $shift = Shift::lockForUpdate()->find($sale->shift_id);
                if ($shift) {
                    $expected = $this->analytics->calculateExpectedDrawerCash($shift);
                    $shift->is_revised = true;
                    $shift->revised_reason = "Refund processed for {$sale->receipt_number}";
                    $shift->expected_drawer_cash = $expected;
                    if ($shift->actual_drawer_cash !== null) {
                        $shift->cash_variance = round((float) $shift->actual_drawer_cash - $expected, 2);
                    }
                    $shift->save();
                }
            }

            return $refund;
        });
    }
}
