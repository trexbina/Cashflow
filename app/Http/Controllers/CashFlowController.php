<?php

namespace App\Http\Controllers;

use App\Models\CashMovement;
use App\Models\PaymentAccount;
use App\Models\Shift;
use App\Models\ShopSetting;
use App\Services\AnalyticsService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class CashFlowController extends Controller
{
    public function __construct(private AnalyticsService $analytics) {}

    private function buildStatement(string $fromDate, string $toDate, array $accounts): array
    {
        $movements = CashMovement::whereBetween('business_date', [$fromDate, $toDate])->get();

        $salesReceived = round((float) $movements->where('movement_type', 'sale_payment')->sum('amount'), 2);
        $refundsPaid = round((float) $movements->where('movement_type', 'refund')->sum('amount'), 2);
        $expensesPaid = round((float) $movements->where('movement_type', 'expense_payment')->sum('amount'), 2);
        $stockPaid = round((float) $movements->where('movement_type', 'stock_payment')->sum('amount'), 2);
        $operatingNet = round($salesReceived - $refundsPaid - $expensesPaid - $stockPaid, 2);

        $equipmentPurchased = round((float) $movements->where('movement_type', 'equipment_purchase')->sum('amount'), 2);
        $sellingAssets = round((float) $movements->where('movement_type', 'asset_sale')->sum('amount'), 2);
        $investingNet = round($sellingAssets - $equipmentPurchased, 2);

        $ownerContributions = round((float) $movements->where('movement_type', 'owner_contribution')->sum('amount'), 2);
        $ownerWithdrawals = round((float) $movements->where('movement_type', 'owner_withdrawal')->sum('amount'), 2);
        $financingNet = round($ownerContributions - $ownerWithdrawals, 2);

        $beginningCash = round(collect($accounts)->sum('opening_balance'), 2);
        $changeInCash = round($operatingNet + $investingNet + $financingNet, 2);
        $endingCash = round($beginningCash + $changeInCash, 2);

        return [
            'from_date' => $fromDate,
            'to_date' => $toDate,
            'operating' => [
                'sales_received' => $salesReceived,
                'refunds_paid' => -$refundsPaid,
                'expenses_paid' => -$expensesPaid,
                'stock_paid' => -$stockPaid,
                'net' => $operatingNet,
            ],
            'investing' => [
                'equipment_purchased' => -$equipmentPurchased,
                'selling_assets' => $sellingAssets,
                'net' => $investingNet,
            ],
            'financing' => [
                'owner_contributions' => $ownerContributions,
                'owner_withdrawals' => -$ownerWithdrawals,
                'net' => $financingNet,
            ],
            'beginning_cash_balance' => $beginningCash,
            'change_in_cash' => $changeInCash,
            'ending_cash_balance' => $endingCash,
        ];
    }

    public function index(Request $request): Response|RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user || ! $user->hasPermission('can_access_finance')) {
            return redirect()->route('sales.index')->with('error', 'You do not have permission to access Finance.');
        }

        $fromDate = $request->string('from_date')->toString() ?: now()->startOfMonth()->toDateString();
        $toDate = $request->string('to_date')->toString() ?: now()->toDateString();
        $accountId = $request->filled('payment_account_id') ? $request->integer('payment_account_id') : null;

        $accounts = $this->analytics->cashFlowAccounts($fromDate, $toDate);
        $statement = $this->buildStatement($fromDate, $toDate, $accounts);

        $movementsQuery = CashMovement::with(['paymentAccount', 'recorder', 'shift'])
            ->whereBetween('business_date', [$fromDate, $toDate])
            ->latest('business_date')
            ->latest('id');

        if ($accountId) {
            $movementsQuery->where('payment_account_id', $accountId);
        }

        $movements = $movementsQuery->limit(150)->get();

        $allPeriodMovements = CashMovement::whereBetween('business_date', [$fromDate, $toDate])->get();
        $consolidatedIn = round((float) $allPeriodMovements
            ->where('direction', 'in')
            ->whereNotIn('movement_type', ['transfer_in', 'transfer_out'])
            ->sum('amount'), 2);
        $consolidatedOut = round((float) $allPeriodMovements
            ->where('direction', 'out')
            ->whereNotIn('movement_type', ['transfer_in', 'transfer_out'])
            ->sum('amount'), 2);

        $openShift = Shift::where('status', 'open')->latest('opened_at')->first();
        $expectedDrawerCash = $openShift ? $this->analytics->calculateExpectedDrawerCash($openShift) : null;

        return Inertia::render('CashFlow/Index', [
            'accounts' => $accounts,
            'statement' => $statement,
            'movements' => $movements,
            'consolidated' => [
                'money_in' => $consolidatedIn,
                'money_out' => $consolidatedOut,
                'net' => round($consolidatedIn - $consolidatedOut, 2),
            ],
            'expectedDrawerCash' => $expectedDrawerCash,
            'filters' => [
                'from_date' => $fromDate,
                'to_date' => $toDate,
                'payment_account_id' => $accountId,
            ],
        ]);
    }

    public function export(Request $request, string $format): HttpResponse
    {
        $fromDate = $request->string('from_date')->toString() ?: now()->startOfMonth()->toDateString();
        $toDate = $request->string('to_date')->toString() ?: now()->toDateString();
        $accountId = $request->filled('payment_account_id') ? $request->integer('payment_account_id') : null;

        $accounts = $this->analytics->cashFlowAccounts($fromDate, $toDate);
        $statement = $this->buildStatement($fromDate, $toDate, $accounts);
        $settings = ShopSetting::current();

        $movementsQuery = CashMovement::with(['paymentAccount', 'recorder'])
            ->whereBetween('business_date', [$fromDate, $toDate])
            ->orderBy('business_date')
            ->orderBy('id');

        if ($accountId) {
            $movementsQuery->where('payment_account_id', $accountId);
        }

        $movements = $movementsQuery->get();

        $html = view('exports.cash-flow-statement', [
            'shopName' => $settings->shop_name,
            'currencySymbol' => $settings->currency_symbol,
            'currencyCode' => $settings->currency_code,
            'statement' => $statement,
            'accounts' => $accounts,
            'movements' => $movements,
            'isPdf' => $format === 'pdf',
        ])->render();

        $filenameBase = 'cash-flow-statement-'.$fromDate.'-to-'.$toDate;

        if ($format === 'excel') {
            return response("\xEF\xBB\xBF".$html, 200, [
                'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filenameBase}.xls\"",
            ]);
        }

        if ($format === 'doc') {
            return response("\xEF\xBB\xBF".$html, 200, [
                'Content-Type' => 'application/msword; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filenameBase}.doc\"",
            ]);
        }

        // PDF (print-ready formal statement with Save as PDF / Print)
        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
        ]);
    }

    public function storeManual(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can record owner contributions, withdrawals, or transfers.');
        }

        $validated = $request->validate([
            'type' => ['required', 'in:owner_contribution,owner_withdrawal,equipment_purchase,asset_sale,transfer'],
            'business_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'payment_account_id' => ['required', 'exists:payment_accounts,id'],
            'to_payment_account_id' => ['nullable', 'exists:payment_accounts,id', 'different:payment_account_id'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'description' => ['required', 'string', 'max:255'],
        ]);

        DB::transaction(function () use ($validated, $user) {
            $amount = round((float) $validated['amount'], 2);
            $openShiftId = $validated['shift_id'] ?? Shift::where('status', 'open')->latest('opened_at')->value('id');

            if ($validated['type'] === 'transfer') {
                $fromAcc = PaymentAccount::findOrFail($validated['payment_account_id']);
                $toAcc = PaymentAccount::findOrFail($validated['to_payment_account_id']);
                $group = 'TRF-'.Str::upper(Str::random(8));

                CashMovement::create([
                    'business_date' => $validated['business_date'],
                    'shift_id' => $fromAcc->type === 'drawer' ? $openShiftId : null,
                    'payment_account_id' => $fromAcc->id,
                    'direction' => 'out',
                    'movement_type' => 'transfer_out',
                    'amount' => $amount,
                    'transfer_group_id' => $group,
                    'source_type' => 'transfer',
                    'description' => "Transfer to {$toAcc->name}: {$validated['description']}",
                    'recorded_by' => $user->id,
                ]);

                CashMovement::create([
                    'business_date' => $validated['business_date'],
                    'shift_id' => $toAcc->type === 'drawer' ? $openShiftId : null,
                    'payment_account_id' => $toAcc->id,
                    'direction' => 'in',
                    'movement_type' => 'transfer_in',
                    'amount' => $amount,
                    'transfer_group_id' => $group,
                    'source_type' => 'transfer',
                    'description' => "Transfer from {$fromAcc->name}: {$validated['description']}",
                    'recorded_by' => $user->id,
                ]);
            } else {
                $acc = PaymentAccount::findOrFail($validated['payment_account_id']);
                $isIn = in_array($validated['type'], ['owner_contribution', 'asset_sale'], true);

                CashMovement::create([
                    'business_date' => $validated['business_date'],
                    'shift_id' => $acc->type === 'drawer' ? $openShiftId : null,
                    'payment_account_id' => $acc->id,
                    'direction' => $isIn ? 'in' : 'out',
                    'movement_type' => $validated['type'],
                    'amount' => $amount,
                    'source_type' => 'manual',
                    'description' => $validated['description'],
                    'recorded_by' => $user->id,
                ]);
            }
        });

        return back()->with('success', 'Cash movement recorded (excluded from Operating Profit).');
    }
}
