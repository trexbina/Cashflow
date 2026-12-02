<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\PaymentAccount;
use App\Models\Sale;
use App\Models\Shift;
use App\Models\ShopSetting;
use App\Models\User;
use App\Services\SalesService;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class HistoryController extends Controller
{
    public function __construct(private SalesService $salesService) {}

    public function index(Request $request): Response
    {
        $query = Sale::with(['items.addons', 'payments.paymentAccount', 'cashier', 'shift', 'refunds.paymentAccount', 'refunds.processor'])
            ->latest('business_date')
            ->latest('id');

        if ($request->filled('business_date')) {
            $query->whereDate('business_date', $request->string('business_date'));
        }
        if ($request->filled('month')) {
            $ym = $request->string('month')->toString();
            if (preg_match('/^\d{4}-\d{2}$/', $ym)) {
                $query->where('business_date', 'like', "{$ym}-%");
            }
        }
        if ($request->filled('shift_id')) {
            $query->where('shift_id', $request->integer('shift_id'));
        }
        if ($request->filled('receipt_number')) {
            $query->where('receipt_number', 'like', '%'.$request->string('receipt_number').'%');
        }
        if ($request->filled('cashier_id')) {
            $query->where('cashier_id', $request->integer('cashier_id'));
        }
        if ($request->filled('entry_source')) {
            $query->where('entry_source', $request->string('entry_source'));
        }
        if ($request->filled('payment_account_id')) {
            $accId = $request->integer('payment_account_id');
            $query->whereHas('payments', fn ($q) => $q->where('payment_account_id', $accId));
        }

        $sales = $query->limit(250)->get();
        $auditLogs = AuditLog::with('user')->latest()->limit(30)->get();

        // Group sales by business date as Daily Sales Files
        $dailyFiles = $sales
            ->groupBy(fn (Sale $s) => $s->business_date?->toDateString() ?? 'unknown')
            ->map(function ($daySales, string $date) {
                $counted = $daySales->where('status', '!=', 'voided');
                $netSales = round((float) $counted->sum('net_sales'), 2);
                $totalCollected = round((float) $counted->sum('total_collected'), 2);
                $totalCogs = round((float) $counted->sum('total_cogs'), 2);
                $itemsCount = (int) $counted->sum(fn (Sale $s) => $s->items->sum('quantity'));

                return [
                    'date' => $date,
                    'formatted_date' => $date !== 'unknown'
                        ? Carbon::parse($date)->format('F j, Y')
                        : 'Unknown Date',
                    'sale_count' => $counted->count(),
                    'items_count' => $itemsCount,
                    'net_sales' => $netSales,
                    'total_collected' => $totalCollected,
                    'total_cogs' => $totalCogs,
                    'gross_profit' => round($netSales - $totalCogs, 2),
                    'sales' => $daySales->values(),
                ];
            })
            ->values();

        return Inertia::render('History/Index', [
            'sales' => $sales,
            'dailyFiles' => $dailyFiles,
            'auditLogs' => $auditLogs,
            'shifts' => Shift::latest('business_date')->latest('id')->limit(30)->get(['id', 'business_date', 'shift_label', 'status', 'is_revised']),
            'cashiers' => User::orderBy('name')->get(['id', 'name', 'role']),
            'paymentAccounts' => PaymentAccount::where('is_active', true)->orderBy('sort_order')->get(['id', 'name', 'type']),
            'filters' => $request->only(['business_date', 'month', 'shift_id', 'receipt_number', 'cashier_id', 'entry_source', 'payment_account_id']),
        ]);
    }

    public function export(Request $request, string $format): HttpResponse
    {
        $query = Sale::with(['items', 'payments.paymentAccount', 'cashier'])
            ->latest('business_date')
            ->latest('id');

        $parts = [];
        if ($request->filled('business_date')) {
            $d = $request->string('business_date')->toString();
            $query->whereDate('business_date', $d);
            $parts[] = "Date: {$d}";
        }
        if ($request->filled('shift_id')) {
            $query->where('shift_id', $request->integer('shift_id'));
            $parts[] = 'Shift #'.$request->integer('shift_id');
        }
        if ($request->filled('receipt_number')) {
            $r = $request->string('receipt_number')->toString();
            $query->where('receipt_number', 'like', "%{$r}%");
            $parts[] = "Receipt: {$r}";
        }
        if ($request->filled('cashier_id')) {
            $query->where('cashier_id', $request->integer('cashier_id'));
        }
        if ($request->filled('entry_source')) {
            $query->where('entry_source', $request->string('entry_source'));
            $parts[] = 'Source: '.$request->string('entry_source');
        }
        if ($request->filled('payment_account_id')) {
            $accId = $request->integer('payment_account_id');
            $query->whereHas('payments', fn ($q) => $q->where('payment_account_id', $accId));
        }

        $sales = $query->limit(500)->get();
        $auditLogs = AuditLog::with('user')->latest()->limit(50)->get();
        $settings = ShopSetting::current();

        $html = view('exports.sales-history-report', [
            'shopName' => $settings->shop_name,
            'currencySymbol' => $settings->currency_symbol,
            'currencyCode' => $settings->currency_code,
            'sales' => $sales,
            'auditLogs' => $auditLogs,
            'generatedAt' => now()->format('Y-m-d H:i'),
            'filterSummary' => empty($parts) ? 'All Records' : implode(' · ', $parts),
            'isPdf' => $format === 'pdf',
        ])->render();

        $filenameBase = 'sales-history-'.now()->format('Y-m-d');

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

        return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    public function voidSale(Request $request, Sale $sale): RedirectResponse
    {
        abort_unless($request->user()?->isOwner(), 403);
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:255']]);
        $this->salesService->voidSale($sale, $data['reason'], $request->user());

        return back()->with('success', "Voided {$sale->receipt_number}.");
    }

    public function refund(Request $request, Sale $sale): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can process refunds or corrections.');
        }

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'payment_account_id' => ['required', 'exists:payment_accounts,id'],
            'reason' => ['required', 'string', 'min:3', 'max:255'],
            'stock_recovered' => ['required', 'boolean'],
            'business_date' => ['nullable', 'date'],
        ]);

        $this->salesService->processRefund($sale, $validated, $user);

        return back()->with('success', "Refund recorded for {$sale->receipt_number}. Original sale preserved in audit log.");
    }
}
