@php
    $fmt = fn ($v) => $currencySymbol . number_format((float) $v, 2);
    $lines = $sales->flatMap->items
        ->groupBy(fn ($i) => $i->product_name_snapshot . '|' . $i->size_name_snapshot . '|' . $i->unit_price_snapshot)
        ->map(fn ($g) => [
            'name' => $g->first()->product_name_snapshot,
            'size' => $g->first()->size_name_snapshot,
            'price' => (float) $g->first()->unit_price_snapshot,
            'qty' => $g->sum('quantity'),
            'amount' => (float) $g->sum('line_total'),
        ])->values();
    $payments = $sales->flatMap->payments
        ->groupBy(fn ($p) => $p->paymentAccount?->name ?? 'Other')
        ->map(fn ($g) => (float) $g->sum('amount'));
    $gross = (float) $sales->sum('gross_sales');
    $discount = (float) $sales->sum('discount_amount');
    $tax = (float) $sales->sum('tax_amount');
    $net = (float) $sales->sum('net_sales');
@endphp
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Sales Invoice {{ $invoiceNo }}</title>
<style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; background: #f1f5f9; }
    .page { max-width: 760px; margin: 24px auto; background: #fff; padding: 40px; border: 1px solid #e2e8f0; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; }
    h1 { margin: 0; font-size: 24px; }
    .muted { color: #64748b; font-size: 12px; }
    .title { text-align: right; }
    .title h2 { margin: 0; font-size: 20px; letter-spacing: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
    th { text-align: left; background: #f8fafc; border-bottom: 1px solid #cbd5e1; padding: 8px; font-size: 11px; text-transform: uppercase; color: #475569; }
    td { padding: 8px; border-bottom: 1px solid #e2e8f0; }
    .num { text-align: right; }
    .totals { margin-left: auto; width: 280px; margin-top: 16px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
    .grand { border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 8px !important; font-weight: 700; font-size: 16px; }
    .section { margin-top: 24px; font-size: 12px; font-weight: 700; text-transform: uppercase; color: #475569; }
    .foot { margin-top: 36px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px dashed #cbd5e1; padding-top: 12px; }
    .bar { max-width: 760px; margin: 16px auto 0; text-align: right; }
    .bar button { background: #0f172a; color: #fff; border: 0; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-size: 13px; }
    @media print { body { background: #fff; } .page { margin: 0; border: 0; padding: 0; } .bar { display: none; } }
</style>
</head>
<body>
<div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>
<div class="page">
    <div class="head">
        <div>
            <h1>{{ $shopName }}</h1>
            <div class="muted">Daily Sales Invoice</div>
        </div>
        <div class="title">
            <h2>INVOICE</h2>
            <div class="muted">No. {{ $invoiceNo }}</div>
            <div class="muted">Date: {{ $periodLabel }}</div>
            <div class="muted">Printed: {{ now()->format('M j, Y g:i A') }}</div>
        </div>
    </div>

    <table>
        <thead><tr><th>#</th><th>Item</th><th>Size</th><th class="num">Qty</th><th class="num">Unit Price</th><th class="num">Amount</th></tr></thead>
        <tbody>
        @forelse($lines as $idx => $l)
            <tr>
                <td>{{ $idx + 1 }}</td>
                <td>{{ $l['name'] }}</td>
                <td>{{ $l['size'] }}</td>
                <td class="num">{{ $l['qty'] }}</td>
                <td class="num">{{ $fmt($l['price']) }}</td>
                <td class="num">{{ $fmt($l['amount']) }}</td>
            </tr>
        @empty
            <tr><td colspan="6" style="text-align:center;color:#64748b;">No sales recorded for this date.</td></tr>
        @endforelse
        </tbody>
    </table>

    <div class="totals">
        <div><span>Subtotal</span><span>{{ $fmt($gross) }}</span></div>
        <div><span>Discount</span><span>-{{ $fmt($discount) }}</span></div>
        @if($tax > 0)<div><span>Tax</span><span>{{ $fmt($tax) }}</span></div>@endif
        <div class="grand"><span>Total</span><span>{{ $fmt($net) }}</span></div>
    </div>

    @if($payments->isNotEmpty())
        <div class="section">Payment Summary</div>
        <table>
            <tbody>
            @foreach($payments as $name => $amt)
                <tr><td>{{ $name }}</td><td class="num">{{ $fmt($amt) }}</td></tr>
            @endforeach
            </tbody>
        </table>
    @endif

    <div class="section">Receipts Included ({{ $sales->count() }})</div>
    <table>
        <tbody>
        @foreach($sales as $s)
            <tr><td>{{ $s->receipt_number }}</td><td>{{ $s->items->sum('quantity') }} item(s)</td><td class="num">{{ $fmt($s->net_sales) }}</td></tr>
        @endforeach
        </tbody>
    </table>

    <div class="foot">Thank you! · {{ $shopName }}</div>
</div>
<script>window.addEventListener('load', () => setTimeout(() => window.print(), 300));</script>
</body>
</html>
