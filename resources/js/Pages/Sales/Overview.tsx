import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Calendar,
    ChevronDown,
    Coffee,
    Download,
    FileSpreadsheet,
    FileText,
    Minus,
    Printer,
    Receipt,
    Trash2,
    TrendingDown,
    TrendingUp,
    Target,
    CircleCheck,
} from 'lucide-react';
import ProfitCalendar from '@/components/ProfitCalendar';
import { useState } from 'react';
import { CoffeeArtwork } from '@/components/CoffeeArtwork';
import { Button } from '@/components/liquikit/button';
import { Dialog } from '@/components/liquikit/dialog';
import {
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuPopup,
    MenuRoot,
    MenuTrigger,
} from '@/components/liquikit/menu';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { fmtMoney } from '@/lib/format';

interface Summary {
    from_date: string;
    to_date: string;
    sale_count: number;
    gross_sales: number;
    discounts: number;
    sales_returns: number;
    net_sales: number;
    cogs: number;
    gross_profit: number;
    gross_margin: number;
    operating_expenses: number;
    operating_profit: number;
    profit_goal: number;
    profit_goal_variance: number;
    is_provisional: boolean;
    top_by_quantity: Array<{
        product_name: string;
        quantity: number;
        net_sales: number;
        gross_profit: number;
    }>;
    included_expenses: Array<{
        id: number;
        title: string;
        category: string;
        date_incurred: string;
        period_amount: number;
        allocation_note: string | null;
    }>;
}

interface SaleRow {
    id: number;
    receipt_number: string;
    business_date: string;
    entry_source: string;
    net_sales: number;
    total_collected: number;
    total_cogs: number;
    cashier?: { name: string };
    items: Array<{
        id: number;
        product_name_snapshot: string;
        size_name_snapshot: string;
        quantity: number;
        line_total: number;
    }>;
    payments: Array<{
        id: number;
        amount: number;
        payment_account?: { name: string };
    }>;
    entered_at?: string | null;
    created_at?: string | null;
}

interface ProductSoldRow {
    key: string;
    product_name: string;
    size_name: string;
    category: string;
    image_url: string | null;
    unit_price: number;
    quantity: number;
    net_sales: number;
    cogs: number;
    gross_profit: number;
}

interface Props {
    view: 'day' | 'range' | 'month' | 'year';
    periodLabel: string;
    summary: Summary;
    sales: SaleRow[];
    productsSold: ProductSoldRow[];
    filters: {
        date: string;
        from_date: string;
        to_date: string;
        month: string;
        year: string;
    };
    availableMonths: string[];
    availableYears: string[];
    today: string;
}

export default function SalesOverview({
    view,
    periodLabel,
    summary,
    sales,
    productsSold,
    filters,
    availableMonths,
    availableYears,
    today,
}: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const isOwner = auth.user?.is_owner ?? false;

    const [date, setDate] = useState(filters.date);
    const [fromDate, setFromDate] = useState(filters.from_date);
    const [toDate, setToDate] = useState(filters.to_date);
    const [month, setMonth] = useState(filters.month);
    const [year, setYear] = useState(filters.year);

    const [showClearWarning, setShowClearWarning] = useState(false);
    const [clearReason, setClearReason] = useState('');
    const [clearing, setClearing] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(view === 'day' && filters.date !== today);
    const [salesOpen, setSalesOpen] = useState(false);
    const [expensesOpen, setExpensesOpen] = useState(false);

    const handleClearDay = () => {
        if (clearing) return;
        setClearing(true);
        router.post(
            '/sales/clear-day',
            {
                business_date: date,
                reason: clearReason.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowClearWarning(false);
                    setClearReason('');
                },
                onFinish: () => setClearing(false),
            },
        );
    };

    const netIncome = summary.operating_profit;
    const goalMet = summary.profit_goal_variance >= 0;
    const goalProgress = summary.profit_goal > 0 ? Math.max(0, Math.min(100, netIncome / summary.profit_goal * 100)) : null;
    const isGain = netIncome > 0;
    const isLoss = netIncome < 0;

    const navigate = (
        nextView: 'day' | 'range' | 'month' | 'year',
        overrides?: { date?: string; from_date?: string; to_date?: string; month?: string; year?: string },
    ) => {
        router.get(
            '/sales/overview',
            {
                view: nextView,
                date: overrides?.date ?? date,
                from_date: overrides?.from_date ?? fromDate,
                to_date: overrides?.to_date ?? toDate,
                month: overrides?.month ?? month,
                year: overrides?.year ?? year,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const applyPresetDays = (days: number) => {
        const end = new Date(`${today}T00:00:00`);
        const start = new Date(end);
        start.setDate(end.getDate() - (days - 1));
        const isoStart = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
        setFromDate(isoStart);
        setToDate(today);
        navigate('range', { from_date: isoStart, to_date: today });
    };

    const formatMonthLabel = (ym: string) => {
        const [y, m] = ym.split('-');
        const d = new Date(Number(y), Number(m) - 1, 1);
        return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    };

    const exportQuery = new URLSearchParams({
        view,
        date,
        from_date: fromDate,
        to_date: toDate,
        month,
        year,
    }).toString();

    return (
        <AppLayout>
            <Head title={`View Sales — ${periodLabel}`} />

            <div className="space-y-5">
                {/* Top Controls: Back to POS + Day / Month / Year Selector */}
                <div className="coffee-card rounded-[24px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <Link
                                href="/"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-white/70 px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-white"
                            >
                                <ArrowLeft className="size-3.5" />
                                Sales POS
                            </Link>
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h2 className="dc-h text-2xl font-bold text-foreground">
                                        Sales Overview
                                    </h2>
                                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-3 py-1 text-sm font-bold text-primary sm:text-base">
                                        <Calendar className="size-4" />
                                        {view === 'day' ? 'Date:' : 'Period:'} {periodLabel}
                                    </span>
                                </div>
                                <p className="mt-1 text-sm font-medium text-muted-foreground">
                                    Net Income = Net Sales − Cost of Goods Sale − Operating Expenses
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <SegmentedControl
                                options={[
                                    { value: 'today', label: 'Today' },
                                    { value: 'day', label: 'Selected Date' },
                                    { value: 'range', label: 'Date Range' },
                                    { value: 'month', label: 'Month' },
                                    { value: 'year', label: 'Year' },
                                ]}
                                value={view === 'day' && date === today && !showDatePicker ? 'today' : view}
                                onValueChange={(v) => {
                                    if (v === 'today') {
                                        setShowDatePicker(false);
                                        setDate(today);
                                        navigate('day', { date: today });
                                    } else if (v === 'day') {
                                        setShowDatePicker(true);
                                        if (view !== 'day') {
                                            navigate('day', { date });
                                        }
                                    } else {
                                        setShowDatePicker(false);
                                        navigate(v as 'range' | 'month' | 'year');
                                    }
                                }}
                            />

                            {/* Compact Export Dropdown */}
                            <MenuRoot>
                                <MenuTrigger variant="glass" size="small">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                        <Download className="size-3.5 text-primary" />
                                        Export
                                        <ChevronDown className="size-3.5 opacity-70" />
                                    </span>
                                </MenuTrigger>
                                <MenuPopup align="end" sideOffset={8}>
                                    <MenuGroup>
                                        <MenuGroupLabel>Export {periodLabel}</MenuGroupLabel>
                                        <MenuItem
                                            onClick={() => {
                                                window.location.href = `/sales/overview/export/excel?${exportQuery}`;
                                            }}
                                        >
                                            <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                                                <FileSpreadsheet className="size-4 text-emerald-700" />
                                                Export Excel (.xls)
                                            </span>
                                        </MenuItem>
                                        <MenuItem
                                            onClick={() => {
                                                window.location.href = `/sales/overview/export/doc?${exportQuery}`;
                                            }}
                                        >
                                            <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                                                <FileText className="size-4 text-sky-700" />
                                                Export Word (.doc)
                                            </span>
                                        </MenuItem>
                                        <MenuItem
                                            onClick={() => {
                                                window.open(
                                                    `/sales/overview/export/pdf?${exportQuery}`,
                                                    '_blank',
                                                );
                                            }}
                                        >
                                            <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                                                <Printer className="size-4 text-slate-800" />
                                                Export PDF
                                            </span>
                                        </MenuItem>
                                        <MenuItem
                                            onClick={() => {
                                                window.open(
                                                    `/sales/overview/export/invoice?${exportQuery}`,
                                                    '_blank',
                                                );
                                            }}
                                        >
                                            <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                                                <Printer className="size-4 text-blue-700" />
                                                Sales Invoice (Print / PDF)
                                            </span>
                                        </MenuItem>
                                    </MenuGroup>
                                </MenuPopup>
                            </MenuRoot>

                            {/* Clear Sales Button (Selected Date, Owner only) */}
                            {isOwner && view === 'day' && sales.length > 0 && (
                                <Button
                                    variant="glass"
                                    size="small"
                                    onClick={() => setShowClearWarning(true)}
                                >
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-destructive">
                                        <Trash2 className="size-3.5" />
                                        Clear Sales
                                    </span>
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Large, Clearly Labeled Calendar / Period Picker Bar (matching Dashboard UI) */}
                    {(view !== 'day' || showDatePicker || date !== today) && (
                    <div className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-4">
                        {view === 'day' && (
                            <div className="flex flex-wrap items-end gap-3">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-primary">
                                        Choose Calendar Date
                                    </label>
                                    <input
                                        type="date"
                                        value={date}
                                        onChange={(e) => {
                                            setDate(e.target.value);
                                            setShowDatePicker(true);
                                            navigate('day', { date: e.target.value });
                                        }}
                                        className="coffee-input mt-1.5 rounded-xl px-4 py-2.5 text-base font-bold text-foreground"
                                    />
                                </div>
                                {date !== today && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDate(today);
                                            setShowDatePicker(false);
                                            navigate('day', { date: today });
                                        }}
                                        className="mb-0.5 cursor-pointer rounded-xl bg-primary px-3.5 py-2.5 text-xs font-bold text-primary-foreground transition hover:bg-primary/90"
                                    >
                                        Jump to Today
                                    </button>
                                )}
                                <p className="pb-2 text-sm text-muted-foreground">
                                    Pick any single day to review that date’s sales, products sold, and operating expenses.
                                </p>
                            </div>
                        )}

                        {view === 'range' && (
                            <div className="flex flex-wrap items-end gap-3">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-primary">
                                        From Date
                                    </label>
                                    <input
                                        type="date"
                                        value={fromDate}
                                        onChange={(e) => {
                                            setFromDate(e.target.value);
                                            navigate('range', { from_date: e.target.value });
                                        }}
                                        className="coffee-input mt-1.5 rounded-xl px-4 py-2.5 text-base font-bold text-foreground"
                                    />
                                </div>
                                <span className="pb-2.5 text-sm font-bold text-muted-foreground">
                                    to
                                </span>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-primary">
                                        To Date
                                    </label>
                                    <input
                                        type="date"
                                        value={toDate}
                                        onChange={(e) => {
                                            setToDate(e.target.value);
                                            navigate('range', { to_date: e.target.value });
                                        }}
                                        className="coffee-input mt-1.5 rounded-xl px-4 py-2.5 text-base font-bold text-foreground"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                                    {[3, 7, 15, 30].map((d) => (
                                        <button
                                            key={d}
                                            type="button"
                                            onClick={() => applyPresetDays(d)}
                                            className="cursor-pointer rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold text-foreground transition hover:border-primary hover:text-primary"
                                        >
                                            Last {d} Days
                                        </button>
                                    ))}
                                </div>
                                <p className="w-full text-xs text-muted-foreground">
                                    Select a start and end date to inspect total sales, products sold, and expenses across a custom range.
                                </p>
                            </div>
                        )}

                        {view === 'month' && (
                            <div className="flex flex-wrap items-end gap-3">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-primary">
                                        Choose Month
                                    </label>
                                    <select
                                        value={month}
                                        onChange={(e) => {
                                            setMonth(e.target.value);
                                            navigate('month', { month: e.target.value });
                                        }}
                                        className="coffee-input mt-1.5 rounded-xl px-4 py-2.5 text-base font-bold text-foreground"
                                    >
                                        {availableMonths.map((ym) => (
                                            <option key={ym} value={ym}>
                                                {formatMonthLabel(ym)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <p className="pb-2 text-sm text-muted-foreground">
                                    Review monthly net sales, cost of goods sold, and operating expenses.
                                </p>
                            </div>
                        )}

                        {view === 'year' && (
                            <div className="flex flex-wrap items-end gap-3">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-primary">
                                        Choose Year
                                    </label>
                                    <select
                                        value={year}
                                        onChange={(e) => {
                                            setYear(e.target.value);
                                            navigate('year', { year: e.target.value });
                                        }}
                                        className="coffee-input mt-1.5 rounded-xl px-4 py-2.5 text-base font-bold text-foreground"
                                    >
                                        {availableYears.map((y) => (
                                            <option key={y} value={y}>
                                                {y}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <p className="pb-2 text-sm text-muted-foreground">
                                    Review full-year sales performance, profit, and expenses.
                                </p>
                            </div>
                        )}
                    </div>
                    )}

                    <div className="mt-5 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
                    <div
                        className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center ${
                            isGain
                                ? 'border-emerald-300/80 bg-emerald-50/85'
                                : isLoss
                                  ? 'border-rose-300/80 bg-rose-50/85'
                                  : 'border-border bg-white/60'
                        }`}
                    >
                        <div className="flex items-center gap-3.5">
                            <div
                                className={`flex size-12 items-center justify-center rounded-2xl ${
                                    isGain
                                        ? 'bg-emerald-600 text-white'
                                        : isLoss
                                          ? 'bg-rose-600 text-white'
                                          : 'bg-slate-700 text-white'
                                }`}
                            >
                                {isGain ? (
                                    <TrendingUp className="size-6" />
                                ) : isLoss ? (
                                    <TrendingDown className="size-6" />
                                ) : (
                                    <Minus className="size-6" />
                                )}
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${
                                            isGain
                                                ? 'bg-emerald-600 text-white'
                                                : isLoss
                                                  ? 'bg-rose-600 text-white'
                                                  : 'bg-slate-200 text-slate-700'
                                        }`}
                                    >
                                        {isGain ? 'Gain' : isLoss ? 'Loss' : 'Break-Even'}
                                    </span>
                                    {summary.is_provisional && (
                                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                            Provisional
                                        </span>
                                    )}
                                </div>
                                <div className="mt-1.5 text-sm font-semibold text-foreground/80 sm:text-base">
                                    {summary.sale_count === 0 && summary.sales_returns === 0 && summary.operating_expenses > 0 ? 'Operating expenses only' : 'Net income'} for{' '}
                                    <span className="font-bold text-foreground">{periodLabel}</span> ({summary.sale_count} sale
                                    {summary.sale_count === 1 ? '' : 's'})
                                </div>
                            </div>
                        </div>

                        <div className="ml-auto flex flex-col items-end text-right">
                            <div
                                className={`dc-num text-4xl font-extrabold tracking-tight ${
                                    isGain
                                        ? 'text-emerald-700'
                                        : isLoss
                                          ? 'text-rose-700'
                                          : 'text-foreground'
                                }`}
                            >
                                {isGain ? '+' : ''}
                                {fmtMoney(netIncome, sym)}
                            </div>
                            <div className="mt-2 inline-flex flex-wrap items-center justify-end gap-1.5 rounded-xl border border-border/60 bg-white/80 px-3 py-1.5 text-xs font-semibold text-foreground/85 sm:text-sm">
                                <span>{fmtMoney(summary.net_sales, sym)} Sales</span>
                                <span className="text-muted-foreground">−</span>
                                <span>{fmtMoney(summary.cogs, sym)} Cost of Goods Sale</span>
                                <span className="text-muted-foreground">−</span>
                                <span className="text-rose-600">{fmtMoney(summary.operating_expenses, sym)} Expenses</span>
                            </div>
                        </div>
                    </div>

                    <section aria-label="Profit goal status" className={`rounded-2xl border px-5 py-4 ${goalMet ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-amber-400 bg-amber-50 text-amber-950'}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="inline-flex items-center gap-2 text-sm font-semibold"><Target size={17}/> Profit goal</h3>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${goalMet ? 'bg-emerald-700 text-white' : 'bg-amber-200 text-amber-950'}`}>
                                {goalMet ? <CircleCheck size={14}/> : <AlertTriangle size={14}/>}
                                {goalMet ? 'Goal met' : 'Below goal'}
                            </span>
                        </div>
                        <div className="dc-num mt-2 text-2xl font-extrabold">{fmtMoney(summary.profit_goal, sym)}</div>
                        {goalProgress !== null && <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/10">
                            <div className={`h-full rounded-full ${goalMet ? 'bg-emerald-600' : 'bg-amber-600'}`} style={{width: `${goalProgress}%`}} />
                        </div>}
                        <p className="mt-2 text-sm">{summary.profit_goal_variance === 0 ? 'Operating profit exactly meets the target.' :
                            <><strong>{fmtMoney(Math.abs(summary.profit_goal_variance), sym)}</strong> {goalMet ? 'above target' : 'more profit needed'}</>}
                            {summary.is_provisional && ' · Provisional'}
                        </p>
                    </section>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <KpiTile
                            label="Net Sales"
                            value={fmtMoney(summary.net_sales, sym)}
                            sub={`Gross ${fmtMoney(summary.gross_sales, sym)} · ${summary.sale_count} orders`}
                        />
                        <KpiTile
                            label="Cost of Goods Sale"
                            value={`-${fmtMoney(summary.cogs, sym)}`}
                            sub="Cost of products sold"
                            tone="muted"
                        />
                        <KpiTile
                            label="Gross Profit"
                            value={fmtMoney(summary.gross_profit, sym)}
                            sub={summary.net_sales > 0 ? `${summary.gross_margin}% gross margin` : 'Before operating expenses'}
                            tone={summary.gross_profit > 0 ? 'emerald' : summary.gross_profit < 0 ? 'rose' : 'default'}
                        />
                        <KpiTile
                            label={view === 'day' ? 'Daily Operating Expenses' : 'Operating Expenses'}
                            value={`-${fmtMoney(summary.operating_expenses, sym)}`}
                            sub={`${summary.included_expenses.length} expense item(s)`}
                            tone="rose"
                        />
                    </div>
                </div>

                {/* Products Sold List (Always shown right after Sales Overview) */}
                <div className="coffee-card rounded-[24px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="inline-flex items-center gap-2 text-lg font-bold text-foreground">
                                <Coffee className="size-5 text-primary" />
                                Products Sold ({productsSold.reduce((s, p) => s + p.quantity, 0)} items)
                            </h3>
                            <p className="text-sm text-muted-foreground">
                                Breakdown of every drink and pastry sold in <strong className="text-foreground">{periodLabel}</strong>
                            </p>
                        </div>
                    </div>

                    <div className="mt-4 divide-y divide-border/70">
                        {productsSold.length === 0 ? (
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                No products sold for {periodLabel}.
                            </p>
                        ) : (
                            productsSold.map((prod) => (
                                <div
                                    key={prod.key}
                                    className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                                >
                                    <div className="flex items-center gap-3.5">
                                        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white/75 p-1">
                                            {prod.image_url ? (
                                                <img
                                                    src={prod.image_url}
                                                    alt={prod.product_name}
                                                    className="size-full rounded-xl object-contain"
                                                />
                                            ) : (
                                                <div className="scale-50">
                                                    <CoffeeArtwork
                                                        name={prod.product_name}
                                                        category={prod.category}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <div className="text-base font-bold text-foreground">
                                                {prod.product_name}{' '}
                                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                                                    {prod.size_name}
                                                </span>
                                            </div>
                                            <div className="mt-0.5 text-xs text-muted-foreground">
                                                {prod.category} · Unit Price:{' '}
                                                <span className="dc-num font-semibold text-foreground">
                                                    {fmtMoney(prod.unit_price, sym)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-6 text-right text-sm">
                                        <div>
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                Qty Sold
                                            </div>
                                            <div className="dc-num text-base font-bold text-foreground">
                                                {prod.quantity}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                Net Sales
                                            </div>
                                            <div className="dc-num text-base font-bold text-foreground">
                                                {fmtMoney(prod.net_sales, sym)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                Cost of Goods Sale
                                            </div>
                                            <div className="dc-num text-base font-semibold text-muted-foreground">
                                                {fmtMoney(prod.cogs, sym)}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                Gross Profit
                                            </div>
                                            <div className="dc-num text-base font-bold text-emerald-700">
                                                {fmtMoney(prod.gross_profit, sym)}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Collapsible Details Grid: Sales Recorded + Operating Expenses */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="coffee-card rounded-[24px] p-5 lg:col-span-7">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => setSalesOpen((prev) => !prev)}
                                className="inline-flex cursor-pointer items-center gap-2 text-left text-base font-bold text-foreground transition hover:text-primary"
                            >
                                <ChevronDown
                                    className={`size-4 text-muted-foreground transition-transform duration-200 ${
                                        salesOpen ? 'rotate-180' : ''
                                    }`}
                                />
                                <Coffee className="size-4 text-primary" />
                                Sales Recorded ({sales.length})
                            </button>
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => setSalesOpen((prev) => !prev)}
                                    className="cursor-pointer rounded-lg border border-border bg-white/75 px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
                                >
                                    {salesOpen ? 'Hide' : 'Show'}
                                </button>
                                <Link
                                    href={`/history${view === 'day' ? `?business_date=${date}` : ''}`}
                                    className="text-xs font-semibold text-primary hover:underline"
                                >
                                    Open Sales History →
                                </Link>
                            </div>
                        </div>

                        {salesOpen && (
                            <div className="mt-3 space-y-2.5 text-xs">
                                {sales.length === 0 ? (
                                    <p className="py-8 text-center text-sm text-muted-foreground">
                                        No sales recorded for {periodLabel}.
                                    </p>
                                ) : (
                                    sales.map((s) => (
                                        <div
                                            key={s.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-white/55 px-4 py-3"
                                        >
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono font-bold text-primary">
                                                        {s.receipt_number}
                                                    </span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {s.business_date}
                                                        {(s.entered_at || s.created_at) &&
                                                            ` · ${new Date((s.entered_at || s.created_at) as string).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
                                                    </span>
                                                    {s.payments.map((p) => {
                                                        const name = p.payment_account?.name ?? 'Other';
                                                        const isCash = name.toLowerCase().includes('cash');
                                                        return (
                                                            <span
                                                                key={p.id}
                                                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                                    isCash
                                                                        ? 'bg-emerald-100 text-emerald-800'
                                                                        : 'bg-sky-100 text-sky-800'
                                                                }`}
                                                            >
                                                                {name}
                                                                {s.payments.length > 1 ? ` · ${fmtMoney(p.amount, sym)}` : ''}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                                <div className="mt-0.5 text-foreground">
                                                    {s.items
                                                        .map(
                                                            (i) =>
                                                                `${i.quantity}× ${i.product_name_snapshot} (${i.size_name_snapshot})`,
                                                        )
                                                        .join(', ')}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="dc-num text-sm font-bold text-foreground">
                                                    {fmtMoney(s.net_sales, sym)}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    Cost of Goods Sale: {fmtMoney(s.total_cogs, sym)}
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>

                    <div className="coffee-card rounded-[24px] p-5 lg:col-span-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => setExpensesOpen((prev) => !prev)}
                                className="inline-flex cursor-pointer items-center gap-2 text-left text-base font-bold text-foreground transition hover:text-primary"
                            >
                                <ChevronDown
                                    className={`size-4 text-muted-foreground transition-transform duration-200 ${
                                        expensesOpen ? 'rotate-180' : ''
                                    }`}
                                />
                                <Receipt className="size-4 text-primary" />
                                Operating Expenses ({summary.included_expenses.length})
                            </button>
                            <div className="flex flex-wrap items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setExpensesOpen((prev) => !prev)}
                                    className="cursor-pointer rounded-lg border border-border bg-white/75 px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
                                >
                                    {expensesOpen ? 'Hide' : 'Show'}
                                </button>
                                <Link
                                    href="/expenses?tab=unpaid"
                                    className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 transition hover:bg-amber-200"
                                >
                                    View Unpaid
                                </Link>
                                <Link
                                    href={`/expenses?period=${view}&date=${filters.from_date}&end=${filters.to_date}`}
                                    className="text-xs font-semibold text-primary hover:underline"
                                >
                                    Manage Expenses →
                                </Link>
                            </div>
                        </div>

                        {expensesOpen && (
                            <>
                                <div className="mt-3 space-y-2 text-xs">
                                    {summary.included_expenses.length === 0 ? (
                                        <p className="py-8 text-center text-sm text-muted-foreground">
                                            No operating expenses for {periodLabel}.
                                        </p>
                                    ) : (
                                        summary.included_expenses.map((ex) => (
                                            <div
                                                key={ex.id}
                                                className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-white/55 px-3.5 py-2.5"
                                            >
                                                <div className="min-w-0">
                                                    <div className="truncate font-semibold text-foreground">
                                                        {ex.title}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        {ex.category} · {ex.date_incurred}
                                                        {ex.allocation_note ? ` · ${ex.allocation_note}` : ''}
                                                    </div>
                                                </div>
                                                <span className="dc-num shrink-0 font-bold text-rose-600">
                                                    -{fmtMoney(ex.period_amount, sym)}
                                                </span>
                                            </div>
                                        ))
                                    )}
                                </div>

                                {summary.top_by_quantity.length > 0 && (
                                    <div className="mt-5 border-t border-border pt-4">
                                        <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                            <Calendar className="size-3.5" />
                                            Top Items Sold
                                        </h4>
                                        <div className="mt-2 space-y-1.5 text-xs">
                                            {summary.top_by_quantity.slice(0, 5).map((p) => (
                                                <div
                                                    key={p.product_name}
                                                    className="flex justify-between text-foreground"
                                                >
                                                    <span>
                                                        {p.product_name} ({p.quantity})
                                                    </span>
                                                    <span className="dc-num font-semibold">
                                                        {fmtMoney(p.net_sales, sym)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Clear Sales Warning Dialog (LiquiKit Dialog) */}
            <Dialog.Root
                open={showClearWarning}
                onOpenChange={(open) => {
                    if (!open) setShowClearWarning(false);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-md">
                    <div className="flex items-start gap-3 pr-6">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                            <AlertTriangle className="size-5" />
                        </div>
                        <div>
                            <Dialog.Title className="!m-0 text-base font-bold text-foreground">
                                Clear All Sales for {periodLabel}?
                            </Dialog.Title>
                            <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                                This will move <strong>{sales.length} sale(s)</strong> on{' '}
                                <strong>{date}</strong> to the <strong>Recycle Bin</strong> and reset
                                today’s sales totals to zero. If this was a mistake, you can restore
                                them anytime from <strong>Recycle</strong> in the sidebar.
                            </Dialog.Description>
                        </div>
                    </div>

                    <div className="mt-4">
                        <label className="text-xs font-semibold text-foreground">
                            Reason (Optional)
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Wrong test entries entered"
                            value={clearReason}
                            onChange={(e) => setClearReason(e.target.value)}
                            className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                        />
                    </div>

                    <div className="mt-5 flex justify-end gap-2">
                        <Dialog.Close variant="glass" size="regular">
                            Cancel
                        </Dialog.Close>
                        <Button
                            variant="prominent"
                            tint="#dc2626"
                            size="regular"
                            disabled={clearing}
                            onClick={handleClearDay}
                        >
                            {clearing ? 'Clearing…' : 'Yes, Move to Recycle'}
                        </Button>
                    </div>
                </Dialog.Popup>
            </Dialog.Root>
        </AppLayout>
    );
}

function KpiTile({
    label,
    value,
    sub,
    tone = 'default',
}: {
    label: string;
    value: string;
    sub: string;
    tone?: 'default' | 'emerald' | 'rose' | 'muted';
}) {
    const color =
        tone === 'emerald'
            ? 'text-emerald-700'
            : tone === 'rose'
              ? 'text-rose-600'
              : tone === 'muted'
                ? 'text-foreground/80'
                : 'text-foreground';
    return (
        <div className="rounded-2xl border border-border bg-white/60 p-4">
            <div className="text-sm font-semibold text-muted-foreground">{label}</div>
            <div className={`dc-num mt-1.5 text-2xl font-extrabold ${color}`}>{value}</div>
            <div className="mt-1 text-xs font-medium text-muted-foreground">{sub}</div>
        </div>
    );
}
