<?php

namespace App\Services;

use App\Models\CashMovement;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\InventoryPriceHistory;
use App\Models\PaymentAccount;
use App\Models\StockMovement;
use App\Models\StockReceipt;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryService
{
    public function receiveStock(array $data, User $actor): StockReceipt
    {
        return DB::transaction(function () use ($data, $actor) {
            $item = InventoryItem::lockForUpdate()->findOrFail($data['inventory_item_id']);
            $purchaseQty = (float) $data['purchase_qty'];
            $totalCost = round((float) $data['total_cost'], 2);
            $businessDate = $data['business_date'] ?? now()->toDateString();
            $paymentStatus = $data['payment_status'] ?? 'paid';
            $shiftId = $data['shift_id'] ?? null;

            $addedRecipeQty = round($purchaseQty * (float) $item->conversion_factor, 4);
            if ($addedRecipeQty <= 0) {
                throw ValidationException::withMessages(['purchase_qty' => 'Quantity must be greater than zero.']);
            }

            // Weighted Average Cost calculation
            $existingQty = max(0.0, (float) $item->stock_qty);
            $existingValue = $existingQty * (float) $item->weighted_avg_cost;
            $newTotalQty = $existingQty + $addedRecipeQty;
            $newAvgCost = $newTotalQty > 0
                ? round(($existingValue + $totalCost) / $newTotalQty, 6)
                : round($totalCost / $addedRecipeQty, 6);

            $unitCostThisBatch = round($totalCost / $addedRecipeQty, 6);

            $oldUnitCost = (float) $item->weighted_avg_cost;
            $conv = max(0.0001, (float) $item->conversion_factor);
            $item->stock_qty = round((float) $item->stock_qty + $addedRecipeQty, 4);
            $item->weighted_avg_cost = $newAvgCost;
            $item->save();

            if (abs($oldUnitCost - $newAvgCost) > 0.00001) {
                InventoryPriceHistory::create([
                    'inventory_item_id' => $item->id,
                    'old_unit_cost' => $oldUnitCost,
                    'new_unit_cost' => $newAvgCost,
                    'old_pack_cost' => round($oldUnitCost * $conv, 2),
                    'new_pack_cost' => round($newAvgCost * $conv, 2),
                    'source' => 'Stock Receipt',
                    'notes' => "Received {$purchaseQty} {$item->purchase_unit} for {$totalCost}",
                    'recorded_by' => $actor->id,
                ]);
            }

            $account = null;
            if ($paymentStatus === 'paid') {
                $account = PaymentAccount::findOrFail($data['payment_account_id']);
            }

            $receipt = StockReceipt::create([
                'reference_no' => ($data['reference_no'] ?? null) ?: 'RCV-'.now()->format('Ymd-His'),
                'supplier_name' => $data['supplier_name'] ?? null,
                'business_date' => $businessDate,
                'shift_id' => $shiftId,
                'total_cost' => $totalCost,
                'payment_status' => $paymentStatus,
                'paid_at' => $paymentStatus === 'paid' ? ($data['paid_at'] ?? $businessDate) : null,
                'payment_account_id' => $account?->id,
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $actor->id,
            ]);

            StockMovement::create([
                'inventory_item_id' => $item->id,
                'movement_type' => 'receipt',
                'quantity_change' => $addedRecipeQty,
                'unit_cost' => $unitCostThisBatch,
                'total_cost' => $totalCost,
                'business_date' => $businessDate,
                'source_type' => 'stock_receipt',
                'source_id' => $receipt->id,
                'notes' => "Received {$purchaseQty} {$item->purchase_unit} ({$addedRecipeQty} {$item->recipe_unit})",
                'recorded_by' => $actor->id,
            ]);

            InventoryBatch::create([
                'inventory_item_id' => $item->id,
                'batch_code' => 'LOT-'.now()->format('Ymd-His'),
                'packs_initial' => $purchaseQty,
                'pack_size' => (float) $item->conversion_factor,
                'initial_qty' => $addedRecipeQty,
                'remaining_qty' => $addedRecipeQty,
                'cost_per_pack' => $purchaseQty > 0 ? round($totalCost / $purchaseQty, 2) : 0,
                'unit_cost' => $unitCostThisBatch,
                'received_date' => $businessDate,
                'expiry_date' => $data['expiry_date'] ?? null,
                'stock_receipt_id' => $receipt->id,
                'status' => 'active',
            ]);

            if ($paymentStatus === 'paid' && $account) {
                CashMovement::create([
                    'business_date' => $receipt->paid_at->toDateString(),
                    'shift_id' => $shiftId,
                    'payment_account_id' => $account->id,
                    'direction' => 'out',
                    'movement_type' => 'stock_payment',
                    'amount' => $totalCost,
                    'source_type' => 'stock_receipt',
                    'source_id' => $receipt->id,
                    'description' => "Stock receipt {$receipt->reference_no}: {$item->name}",
                    'recorded_by' => $actor->id,
                ]);
            }

            return $receipt;
        });
    }

    public function payStockReceipt(StockReceipt $receipt, PaymentAccount $account, string $datePaid, ?int $shiftId, User $actor): StockReceipt
    {
        return DB::transaction(function () use ($receipt, $account, $datePaid, $shiftId, $actor) {
            $receipt = StockReceipt::lockForUpdate()->findOrFail($receipt->id);
            if ($receipt->payment_status === 'paid') {
                return $receipt;
            }

            $receipt->payment_status = 'paid';
            $receipt->paid_at = $datePaid;
            $receipt->payment_account_id = $account->id;
            $receipt->save();

            CashMovement::create([
                'business_date' => $datePaid,
                'shift_id' => $shiftId,
                'payment_account_id' => $account->id,
                'direction' => 'out',
                'movement_type' => 'stock_payment',
                'amount' => $receipt->total_cost,
                'source_type' => 'stock_receipt',
                'source_id' => $receipt->id,
                'description' => "Paid credit stock receipt {$receipt->reference_no}",
                'recorded_by' => $actor->id,
            ]);

            return $receipt;
        });
    }

    public function deductFifo(InventoryItem $item, float $qty): array
    {
        $remainingToDeduct = abs($qty);
        if ($remainingToDeduct <= 0) {
            return [];
        }

        $deductions = [];
        $batches = InventoryBatch::where('inventory_item_id', $item->id)
            ->where('status', 'active')
            ->where('remaining_qty', '>', 0)
            ->orderBy('received_date')
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        foreach ($batches as $batch) {
            if ($remainingToDeduct <= 0.0001) {
                break;
            }
            $available = (float) $batch->remaining_qty;
            $deductions[$batch->id] = min($available, $remainingToDeduct);
            if ($available <= $remainingToDeduct + 0.0001) {
                $remainingToDeduct = max(0, round($remainingToDeduct - $available, 4));
                $batch->remaining_qty = 0;
                $batch->status = 'depleted';
                $batch->save();
            } else {
                $batch->remaining_qty = round($available - $remainingToDeduct, 4);
                $batch->save();
                $remainingToDeduct = 0;
            }
        }

        return $deductions;
    }

    public function recordWaste(InventoryItem $item, float $recipeQty, string $businessDate, string $notes, User $actor): StockMovement
    {
        return DB::transaction(function () use ($item, $recipeQty, $businessDate, $notes, $actor) {
            $item = InventoryItem::lockForUpdate()->findOrFail($item->id);
            $qty = abs($recipeQty);
            $this->deductFifo($item, $qty);
            $item->stock_qty = round((float) $item->stock_qty - $qty, 4);
            $item->save();

            return StockMovement::create([
                'inventory_item_id' => $item->id,
                'movement_type' => 'waste',
                'quantity_change' => -$qty,
                'unit_cost' => $item->weighted_avg_cost,
                'total_cost' => round($qty * (float) $item->weighted_avg_cost, 2),
                'business_date' => $businessDate,
                'source_type' => 'waste',
                'source_id' => null,
                'notes' => $notes ?: 'Recorded waste/spoilage',
                'recorded_by' => $actor->id,
            ]);
        });
    }

    public function recordStockCount(InventoryItem $item, float $countedRecipeQty, string $businessDate, string $notes, User $actor): StockMovement
    {
        return DB::transaction(function () use ($item, $countedRecipeQty, $businessDate, $notes, $actor) {
            $item = InventoryItem::lockForUpdate()->findOrFail($item->id);
            $diff = round($countedRecipeQty - (float) $item->stock_qty, 4);
            $item->stock_qty = round($countedRecipeQty, 4);
            $item->save();

            return StockMovement::create([
                'inventory_item_id' => $item->id,
                'movement_type' => 'count_adjustment',
                'quantity_change' => $diff,
                'unit_cost' => $item->weighted_avg_cost,
                'total_cost' => round(abs($diff) * (float) $item->weighted_avg_cost, 2),
                'business_date' => $businessDate,
                'source_type' => 'stock_count',
                'source_id' => null,
                'notes' => $notes ?: "Physical stock count ({$countedRecipeQty} {$item->recipe_unit})",
                'recorded_by' => $actor->id,
            ]);
        });
    }
}
