<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\CashMovement;
use App\Models\Sale;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class RecycleController extends Controller
{
    public function index(): Response
    {
        $deletedSales = Sale::onlyTrashed()
            ->with(['items', 'payments.paymentAccount', 'cashier'])
            ->latest('deleted_at')
            ->limit(150)
            ->get()
            ->map(fn (Sale $s) => [
                'id' => $s->id,
                'receipt_number' => $s->receipt_number,
                'business_date' => $s->business_date?->toDateString(),
                'deleted_at' => $s->deleted_at?->toIso8601String(),
                'net_sales' => (float) $s->net_sales,
                'total_collected' => (float) $s->total_collected,
                'total_cogs' => (float) $s->total_cogs,
                'cashier_name' => $s->cashier?->name ?? '—',
                'items' => $s->items->map(fn ($i) => [
                    'id' => $i->id,
                    'product_name' => $i->product_name_snapshot,
                    'size_name' => $i->size_name_snapshot,
                    'quantity' => (int) $i->quantity,
                    'line_total' => (float) $i->line_total,
                ])->values(),
                'payments' => $s->payments->map(fn ($p) => [
                    'account_name' => $p->paymentAccount?->name ?? 'Account',
                    'amount' => (float) $p->amount,
                ])->values(),
            ]);

        return Inertia::render('Recycle/Index', [
            'deletedSales' => $deletedSales,
        ]);
    }

    public function restore(Request $request, int $saleId): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can restore deleted sales.');
        }

        $sale = Sale::onlyTrashed()->findOrFail($saleId);

        DB::transaction(function () use ($sale, $user) {
            $sale->restore();

            CashMovement::onlyTrashed()
                ->when($sale->status === 'voided', fn ($query) => $query->where('movement_type', '!=', 'sale_payment'))
                ->where('source_type', 'sale')
                ->where('source_id', $sale->id)
                ->restore();

            AuditLog::create([
                'user_id' => $user->id,
                'action' => 'sale_restored_from_recycle',
                'auditable_type' => 'sale',
                'auditable_id' => $sale->id,
                'reason' => "Restored {$sale->receipt_number} ({$sale->business_date?->toDateString()}) from Recycle Bin",
            ]);
        });

        return back()->with('success', "Restored sale {$sale->receipt_number} back into sales & reports.");
    }

    public function forceDelete(Request $request, int $saleId): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can permanently delete sales.');
        }

        $sale = Sale::onlyTrashed()->findOrFail($saleId);
        $receipt = $sale->receipt_number;

        DB::transaction(function () use ($sale, $user, $receipt) {
            CashMovement::withTrashed()
                ->where('source_type', 'sale')
                ->where('source_id', $sale->id)
                ->forceDelete();

            $sale->forceDelete();

            AuditLog::create([
                'user_id' => $user->id,
                'action' => 'sale_permanently_deleted',
                'auditable_type' => 'sale',
                'auditable_id' => $sale->id,
                'reason' => "Permanently deleted {$receipt} from Recycle Bin",
            ]);
        });

        return back()->with('success', "Permanently deleted {$receipt}.");
    }

    public function forceDeleteAll(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can permanently delete sales.');
        }

        $saleIds = Sale::onlyTrashed()->pluck('id');
        $count = $saleIds->count();

        if ($count === 0) {
            return back()->with('success', 'Recycle Bin is already empty.');
        }

        DB::transaction(function () use ($saleIds, $user, $count) {
            CashMovement::withTrashed()
                ->where('source_type', 'sale')
                ->whereIn('source_id', $saleIds)
                ->forceDelete();

            Sale::onlyTrashed()
                ->whereIn('id', $saleIds)
                ->forceDelete();

            AuditLog::create([
                'user_id' => $user->id,
                'action' => 'sales_permanently_deleted_all',
                'auditable_type' => 'sale',
                'auditable_id' => 0,
                'reason' => "Permanently deleted all {$count} sales from Recycle Bin",
            ]);
        });

        return back()->with('success', "Permanently deleted {$count} sale".($count === 1 ? '' : 's').' from Recycle Bin.');
    }
}
