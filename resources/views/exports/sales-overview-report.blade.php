@php
    $fmt = function (float $val) use ($currencySymbol) {
        $abs = number_format(abs($val), 2);
        return $val < 0 ? "({$currencySymbol}{$abs})" : "{$currencySymbol}{$abs}";
    };
    $netIncome = (float) $summary['operating_profit'];
    $statusText = $netIncome > 0 ? 'GAIN' : ($netIncome < 0 ? 'LOSS' : 'BREAK-EVEN');
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <title>Sales &amp; Profit Report — {{ $shopName }}</title>
    <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 24px; background: #ffffff; }
        .sheet { max-width: 820px; margin: 0 auto; border: 1px solid #cbd5e1; }
        .banner { background: #1e3a5f; color: #ffffff; padding: 16px 20px; }
        .banner h1 { margin: 0; font-size: 19px; text-align: center; letter-spacing: 0.3px; }
        .banner-sub { display: flex; justify-content: space-between; font-size: 12px; margin-top: 6px; font-style: italic; opacity: 0.92; }
        .section-title { background: #f1f5f9; font-weight: 700; font-size: 12px; text-transform: uppercase; letter-spacing: 0.6px; padding: 8px 16px; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; color: #1e3a5f; }
        table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        th { background: #f8fafc; text-align: left; padding: 7px 12px; border-bottom: 1px solid #cbd5e1; color: #334155; font-size: 11.5px; }
        td { padding: 7px 12px; border-bottom: 1px solid #e2e8f0; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .bold { font-weight: 700; }
        .subtotal { font-weight: 700; background: #f8fafc; }
        .highlight-gain { font-weight: 700; background: #dcfce7; color: #166534; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-size: 14px; }
        .highlight-loss { font-weight: 700; background: #fee2e2; color: #991b1b; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-size: 14px; }
        .actions { max-width: 820px; margin: 0 auto 14px; text-align: right; }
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
        <h1>Sales &amp; Profit Overview Report</h1>
        <div class="banner-sub">
            <span>{{ $shopName }} · Currency: {{ $currencyCode }}</span>
            <span>Period: {{ $periodLabel }} ({{ $summary['from_date'] }} to {{ $summary['to_date'] }})</span>
        </div>
    </div>

    <div class="section-title">Profit &amp; Loss Summary</div>
    <table>
        <tr><td>Gross Sales ({{ $summary['sale_count'] }} orders)</td><td class="num">{{ $fmt($summary['gross_sales']) }}</td></tr>
        <tr><td>Less: Discounts</td><td class="num">{{ $fmt(-$summary['discounts']) }}</td></tr>
        <tr><td>Less: Sales Returns / Refunds</td><td class="num">{{ $fmt(-$summary['sales_returns']) }}</td></tr>
        <tr class="subtotal"><td>Net Sales</td><td class="num">{{ $fmt($summary['net_sales']) }}</td></tr>
        <tr><td>Less: Cost of Goods Sale</td><td class="num">{{ $fmt(-$summary['cogs']) }}</td></tr>
        <tr class="subtotal"><td>Gross Profit (Margin: {{ $summary['gross_margin'] }}%)</td><td class="num">{{ $fmt($summary['gross_profit']) }}</td></tr>
        <tr><td>Less: Operating Expenses</td><td class="num">{{ $fmt(-$summary['operating_expenses']) }}</td></tr>
        <tr class="{{ $netIncome >= 0 ? 'highlight-gain' : 'highlight-loss' }}">
            <td>Net Income — {{ $statusText }}</td>
            <td class="num">{{ $fmt($netIncome) }}</td>
        </tr>
    </table>

    <div class="section-title">Sales Recorded ({{ count($sales) }})</div>
    <table>
        <thead>
            <tr>
                <th>Receipt #</th>
                <th>Date</th>
                <th>Items</th>
                <th>Payment</th>
                <th class="num">Net Sales</th>
                <th class="num">Cost of Goods Sale</th>
            </tr>
        </thead>
        <tbody>
        @forelse($sales as $s)
            <tr>
                <td class="bold">{{ $s->receipt_number }}</td>
                <td>{{ $s->business_date?->toDateString() }}</td>
                <td>{{ $s->items->map(fn ($i) => "{$i->quantity}x {$i->product_name_snapshot} ({$i->size_name_snapshot})")->join(', ') }}</td>
                <td>{{ $s->payments->map(fn ($p) => $p->paymentAccount?->name)->filter()->join(', ') }}</td>
                <td class="num">{{ $fmt((float) $s->net_sales) }}</td>
                <td class="num">{{ $fmt((float) $s->total_cogs) }}</td>
            </tr>
        @empty
            <tr><td colspan="6" style="text-align:center;color:#64748b;">No sales recorded for this period.</td></tr>
        @endforelse
        </tbody>
    </table>

    <div class="section-title">Operating Expenses Included ({{ count($summary['included_expenses']) }})</div>
    <table>
        <thead>
            <tr>
                <th>Date Incurred</th>
                <th>Category</th>
                <th>Description</th>
                <th class="num">Period Share</th>
            </tr>
        </thead>
        <tbody>
        @forelse($summary['included_expenses'] as $ex)
            <tr>
                <td>{{ $ex['date_incurred'] }}</td>
                <td>{{ $ex['category'] }}</td>
                <td>{{ $ex['title'] }}@if(!empty($ex['allocation_note'])) ({{ $ex['allocation_note'] }})@endif</td>
                <td class="num">{{ $fmt(-(float) $ex['period_amount']) }}</td>
            </tr>
        @empty
            <tr><td colspan="4" style="text-align:center;color:#64748b;">No operating expenses for this period.</td></tr>
        @endforelse
        </tbody>
    </table>
</div>
</body>
</html>
