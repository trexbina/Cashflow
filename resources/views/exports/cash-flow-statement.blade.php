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
    <title>Cash Flow Statement — {{ $shopName }}</title>
    <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 28px; background: #ffffff; }
        .sheet { max-width: 720px; margin: 0 auto; border: 1px solid #cbd5e1; }
        .banner { background: #1e3a5f; color: #ffffff; padding: 14px 18px; }
        .banner h1 { margin: 0; font-size: 18px; text-align: center; letter-spacing: 0.3px; }
        .banner-sub { display: flex; justify-content: space-between; font-size: 12px; margin-top: 6px; font-style: italic; opacity: 0.92; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        td, th { padding: 7px 16px; }
        .num { text-align: right; font-variant-numeric: tabular-nums; }
        .indent { padding-left: 32px; color: #334155; }
        .section { font-weight: 700; padding-top: 12px; color: #0f172a; }
        .subtotal { font-weight: 700; border-top: 1px solid #cbd5e1; background: #f8fafc; }
        .spacer td { height: 10px; }
        .ending { font-weight: 700; background: #fef08a; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-size: 14px; }
        .actions { max-width: 720px; margin: 0 auto 14px; text-align: right; }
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
        <h1>Cash Flow Statement</h1>
        <div class="banner-sub">
            <span>{{ $shopName }} · Figures in {{ $currencyCode }}</span>
            <span>{{ $statement['from_date'] }} to {{ $statement['to_date'] }}</span>
        </div>
    </div>

    <table>
        <tr class="section"><td colspan="2">Operating Activities</td></tr>
        <tr><td class="indent">Cash Received from Sales</td><td class="num">{{ $fmt($statement['operating']['sales_received']) }}</td></tr>
        <tr><td class="indent">Customer Refunds Paid</td><td class="num">{{ $fmt($statement['operating']['refunds_paid']) }}</td></tr>
        <tr><td class="indent">Operating Expenses Paid</td><td class="num">{{ $fmt($statement['operating']['expenses_paid']) }}</td></tr>
        <tr><td class="indent">Inventory &amp; Packaging Stock Paid</td><td class="num">{{ $fmt($statement['operating']['stock_paid']) }}</td></tr>
        <tr class="subtotal"><td>Cash Flow from Operating Activities</td><td class="num">{{ $fmt($statement['operating']['net']) }}</td></tr>

        <tr class="spacer"><td colspan="2"></td></tr>

        <tr class="section"><td colspan="2">Financing Activities</td></tr>
        <tr><td class="indent">Owner Contributions</td><td class="num">{{ $fmt($statement['financing']['owner_contributions']) }}</td></tr>
        <tr><td class="indent">Owner Withdrawals</td><td class="num">{{ $fmt($statement['financing']['owner_withdrawals']) }}</td></tr>
        <tr class="subtotal"><td>Cash Flow from Financing Activities</td><td class="num">{{ $fmt($statement['financing']['net']) }}</td></tr>

        <tr class="spacer"><td colspan="2"></td></tr>

        <tr><td>Beginning Cash Balance</td><td class="num">{{ $fmt($statement['beginning_cash_balance']) }}</td></tr>
        <tr><td>Change in Cash</td><td class="num">{{ $fmt($statement['change_in_cash']) }}</td></tr>
        <tr class="ending"><td>Ending Cash Balance</td><td class="num">{{ $fmt($statement['ending_cash_balance']) }}</td></tr>
    </table>
</div>
</body>
</html>
