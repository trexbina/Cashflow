@php
    $fmt = function (float $val) use ($currencySymbol) {
        $abs = number_format(abs($val), 2);
        return $val < 0 ? "({$currencySymbol}{$abs})" : "{$currencySymbol}{$abs}";
    };
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <title>Sales History Report — {{ $shopName }}</title>
    <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 24px; background: #ffffff; }
        .sheet { max-width: 900px; margin: 0 auto; border: 1px solid #cbd5e1; }
        .banner { background: #1e3a5f; color: #ffffff; padding: 16px 20px; }
        .banner h1 { margin: 0; font-size: 19px; text-align: center; }
        .banner-sub { display: flex; justify-content: space-between; font-size: 12px; margin-top: 6px; font-style: italic; opacity: 0.92; }
        .section-title { background: #f1f5f9; font-weight: 700; font-size: 12px; text-transform: uppercase; letter-spacing: 0.6px; padding: 8px 14px; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; color: #1e3a5f; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #f8fafc; text-align: left; padding: 7px 10px; border-bottom: 1px solid #cbd5e1; color: #334155; font-size: 11px; }
        td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .bold { font-weight: 700; }
        .totals { background: #fef9c3; font-weight: 700; border-top: 2px solid #0f172a; }
        .actions { max-width: 900px; margin: 0 auto 14px; text-align: right; }
        .btn { background: #1e3a5f; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; cursor: pointer; font-size: 13px; }
        @media print { .actions { display: none; } body { margin: 0; } }
    </style>
</head>
<body>
@if(!empty($isPdf))
    <div class="actions">
        <button class="btn" onclick="window.print()">Print / Save as PDF</button>
    </div>
    <script>window.addEventListener('load', () => setTimeout(() => window.print(), 250));</script>
@endif

<div class="sheet">
    <div class="banner">
        <h1>Sales History &amp; Activity Report</h1>
        <div class="banner-sub">
            <span>{{ $shopName }} · Currency: {{ $currencyCode }}</span>
            <span>Generated: {{ $generatedAt }} · {{ $filterSummary }}</span>
        </div>
    </div>

    <div class="section-title">Sales Records ({{ $sales->count() }})</div>
    <table>
        <thead>
            <tr>
                <th>Receipt #</th>
                <th>Business Date</th>
                <th>Source</th>
                <th>Cashier</th>
                <th>Items</th>
                <th>Payment</th>
                <th class="num">Net Sales</th>
                <th class="num">Cost of Goods Sale</th>
                <th>Status</th>
            </tr>
        </thead>
        <tbody>
        @forelse($sales as $s)
            <tr>
                <td class="bold">{{ $s->receipt_number }}</td>
                <td>{{ $s->business_date?->toDateString() }}</td>
                <td>{{ $s->entry_source === 'notebook' ? 'Notebook' : 'POS' }}</td>
                <td>{{ $s->cashier?->name ?? '—' }}</td>
                <td>{{ $s->items->map(fn ($i) => "{$i->quantity}x {$i->product_name_snapshot} ({$i->size_name_snapshot})")->join(', ') }}</td>
                <td>{{ $s->payments->map(fn ($p) => ($p->paymentAccount?->name ?? 'Account').': '.$fmt((float) $p->amount))->join(', ') }}</td>
                <td class="num">{{ $fmt((float) $s->net_sales) }}</td>
                <td class="num">{{ $fmt((float) $s->total_cogs) }}</td>
                <td>{{ $s->status }}</td>
            </tr>
        @empty
            <tr><td colspan="9" style="text-align:center;color:#64748b;">No sales match the selected filters.</td></tr>
        @endforelse
            <tr class="totals">
                <td colspan="6">Total ({{ $sales->where('status', '!=', 'voided')->count() }} sales)</td>
                <td class="num">{{ $fmt((float) $sales->where('status', '!=', 'voided')->sum('net_sales')) }}</td>
                <td class="num">{{ $fmt((float) $sales->where('status', '!=', 'voided')->sum('total_cogs')) }}</td>
                <td></td>
            </tr>
        </tbody>
    </table>

    <div class="section-title">Sales Activity &amp; Audit History (Latest {{ $auditLogs->count() }})</div>
    <table>
        <thead>
            <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>User</th>
                <th>Details</th>
            </tr>
        </thead>
        <tbody>
        @forelse($auditLogs as $log)
            <tr>
                <td>{{ $log->created_at?->format('Y-m-d H:i:s') }}</td>
                <td class="bold">{{ str_replace('_', ' ', ucfirst($log->action)) }}</td>
                <td>{{ $log->user?->name ?? 'System' }}</td>
                <td>{{ $log->reason ?? '—' }}</td>
            </tr>
        @empty
            <tr><td colspan="4" style="text-align:center;color:#64748b;">No activity entries recorded.</td></tr>
        @endforelse
        </tbody>
    </table>
</div>
</body>
</html>
