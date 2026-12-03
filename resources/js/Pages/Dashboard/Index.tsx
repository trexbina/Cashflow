import { Head, Link, router, usePage } from '@inertiajs/react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import {
    AlertTriangle,
    ArrowRight,
    BarChart3,
    Calendar,
    Coffee,
    LayoutDashboard,
    Package,
    PackagePlus,
    Receipt,
    ShoppingBag,
    Sparkles,
    Target,
    TrendingDown,
    TrendingUp,
    Users,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';

interface Props {
    period: 'today' | 'date' | 'range' | 'month' | 'year';
    periodLabel: string;
    today: string;
    filters: {
        date: string;
        from_date: string;
        to_date: string;
    };
    summary: {
        net_sales: number;
        gross_sales: number;
        cogs: number;
        gross_profit: number;
        gross_margin: number;
        operating_expenses: number;
        operating_profit: number;
        profit_goal: number;
        profit_goal_variance: number;
        sale_count: number;
        expense_count: number;
        top_products: Array<{
            product_name: string;
            quantity: number;
            net_sales: number;
        }>;
    };
    cash: {
        total_available: number;
        money_in: number;
        money_out: number;
        accounts: Array<{
            id: number;
            name: string;
            type: string;
            balance: number;
        }>;
    };
    inventory: {
        active_count: number;
        on_hand_value: number;
        low_stock_count: number;
        out_of_stock_count: number;
        attention_items: Array<{
            id: number;
            name: string;
            stock_qty: number;
            recipe_unit: string;
            low_stock_threshold: number;
            is_out: boolean;
        }>;
    };
    staff: {
        total: number;
        active: number;
    };
    last7Days: Array<{
        date: string;
        label: string;
        day_short: string;
        sales: number;
        orders: number;
        is_today: boolean;
    }>;
    forecast: {
        daily_average: number;
        next_7_days_estimate: number;
        active_days_count: number;
        seven_day_total: number;
    };
    recentSales: Array<{
        id: number;
        receipt_number: string;
        business_date: string | null;
        entered_at: string | null;
        cashier_name: string;
        net_sales: number;
        items_count: number;
        items_summary: string;
    }>;
    monthlyBudget: {
        month: string;
        month_label: string;
        total_budget: number;
        total_spent: number;
        total_remaining: number;
        percent_used: number;
        status: 'not_set' | 'on_track' | 'near_limit' | 'over_budget';
        headline: string;
        over_budget_count: number;
        near_limit_count: number;
        total_unbudgeted_spent: number;
        items: Array<{
            id: number;
            name: string;
            amount: number;
            spent: number;
            remaining: number;
            percent_used: number;
            status: 'on_track' | 'near_limit' | 'over_budget';
        }>;
    };
    unpaidExpenses: {
        count: number;
        total_amount: number;
        overdue_count: number;
    };
}

export default function DashboardIndex({
    period,
    periodLabel,
    today,
    filters,
    summary,
    cash,
    inventory,
    staff,
    last7Days,
    forecast,
    recentSales,
    monthlyBudget,
    unpaidExpenses,
}: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const theme = resolveTheme(shopSettings.ui_theme);

    const isGain = summary.operating_profit > 0;
    const isLoss = summary.operating_profit < 0;
    const maxDaySales = Math.max(1, ...last7Days.map((d) => d.sales));

    const [selectedDate, setSelectedDate] = useState(filters.date);
    const [fromDate, setFromDate] = useState(filters.from_date);
    const [toDate, setToDate] = useState(filters.to_date);

    const navigateDashboard = (
        nextPeriod: string,
        overrides?: { date?: string; from_date?: string; to_date?: string },
    ) => {
        router.get(
            '/dashboard',
            {
                period: nextPeriod,
                date: overrides?.date ?? selectedDate,
                from_date: overrides?.from_date ?? fromDate,
                to_date: overrides?.to_date ?? toDate,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const applyRangePreset = (days: number) => {
        const end = new Date(`${today}T00:00:00`);
        const start = new Date(end);
        start.setDate(end.getDate() - (days - 1));
        const isoStart = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
        setFromDate(isoStart);
        setToDate(today);
        navigateDashboard('range', { from_date: isoStart, to_date: today });
    };

    return (
        <AppLayout>
            <Head title={`Dashboard — ${periodLabel}`} />

            <div className="space-y-6">
                {/* 1. Top Welcome & Quick Actions Header */}
                <div className="coffee-card rounded-[26px] p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <div className="flex flex-wrap items-center gap-3">
                                <h1 className="dc-h inline-flex items-center gap-2.5 text-3xl font-extrabold text-foreground">
                                    <LayoutDashboard className="size-7 text-primary" />
                                    Dashboard
                                </h1>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-1.5 text-sm font-bold text-primary sm:text-base">
                                    <Calendar className="size-4" />
                                    {period === 'today' ? 'Date:' : 'Period:'} {periodLabel}
                                </span>
                            </div>
                            <p className="mt-1.5 text-sm font-medium text-muted-foreground sm:text-base">
                                Complete overview of sales, profit, cash available, inventory health, and sales forecast for{' '}
                                <strong className="text-foreground">{shopSettings.shop_name}</strong>.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <SegmentedControl
                                options={[
                                    { value: 'today', label: 'Today' },
                                    { value: 'date', label: 'Select Date' },
                                    { value: 'range', label: 'Date Range' },
                                    { value: 'month', label: 'This Month' },
                                    { value: 'year', label: 'This Year' },
                                ]}
                                value={period}
                                onValueChange={(v) => navigateDashboard(v)}
                            />
                        </div>
                    </div>

                    {/* Large, Clearly Labeled Calendar Picker Bar for Select Date / Date Range */}
                    {(period === 'date' || period === 'range') && (
                        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-4">
                            {period === 'date' ? (
                                <div className="flex flex-wrap items-end gap-3">
                                    <div>
                                        <label className="block text-xs font-bold uppercase tracking-wider text-primary">
                                            Choose Calendar Date
                                        </label>
                                        <input
                                            type="date"
                                            value={selectedDate}
                                            onChange={(e) => {
                                                setSelectedDate(e.target.value);
                                                navigateDashboard('date', { date: e.target.value });
                                            }}
                                            className="coffee-input mt-1.5 rounded-xl px-4 py-2.5 text-base font-bold text-foreground"
                                        />
                                    </div>
                                    <p className="pb-2 text-sm text-muted-foreground">
                                        Pick any single day to review that date’s sales, profit, and operating expenses.
                                    </p>
                                </div>
                            ) : (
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
                                                navigateDashboard('range', { from_date: e.target.value });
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
                                                navigateDashboard('range', { to_date: e.target.value });
                                            }}
                                            className="coffee-input mt-1.5 rounded-xl px-4 py-2.5 text-base font-bold text-foreground"
                                        />
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 pb-1">
                                        {[7, 15, 30].map((d) => (
                                            <button
                                                key={d}
                                                type="button"
                                                onClick={() => applyRangePreset(d)}
                                                className="cursor-pointer rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold text-foreground transition hover:border-primary hover:text-primary"
                                            >
                                                Last {d} Days
                                            </button>
                                        ))}
                                    </div>
                                    <p className="w-full text-xs text-muted-foreground">
                                        Select a start and end date to inspect total sales, profit, and expenses across a custom period.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Quick Action Shortcuts */}
                    <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border/70 pt-4">
                        <Link href="/">
                            <Button variant="prominent" tint={theme.primaryHex} size="regular">
                                <span className="inline-flex items-center gap-2 text-sm font-bold">
                                    <ShoppingBag className="size-4" />
                                    Open Sales POS
                                </span>
                            </Button>
                        </Link>
                        <Link href="/expenses">
                            <Button variant="glass" size="regular">
                                <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <Receipt className="size-4 text-primary" />
                                    Record Expense
                                </span>
                            </Button>
                        </Link>
                        <Link href="/inventory?tab=receive">
                            <Button variant="glass" size="regular">
                                <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <PackagePlus className="size-4 text-primary" />
                                    Receive Stock
                                </span>
                            </Button>
                        </Link>
                        <Link href="/sales/overview">
                            <Button variant="glass" size="regular">
                                <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <BarChart3 className="size-4 text-primary" />
                                    Sales Overview
                                </span>
                            </Button>
                        </Link>
                        <Link href="/budgets">
                            <Button variant="glass" size="regular">
                                <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <Target className="size-4 text-primary" />
                                    Monthly Budgets
                                </span>
                            </Button>
                        </Link>
                        <Link href="/expenses?tab=unpaid">
                            <Button variant="glass" size="regular">
                                <span className="inline-flex items-center gap-2 text-sm font-semibold text-amber-800">
                                    <AlertTriangle className="size-4 text-amber-600" />
                                    View Unpaid ({unpaidExpenses.count})
                                </span>
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* 2. Four Extra-Large Easy-to-Read Primary KPI Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {/* Card 1: Total Sales */}
                    <Link
                        href="/sales/overview"
                        className="coffee-card group rounded-[24px] p-6 transition hover:-translate-y-0.5"
                    >
                        <div className="flex min-h-20 items-center justify-between gap-2">
                            <span className="text-base font-bold text-foreground">Total Sales</span>
                            <div className="size-20 shrink-0 overflow-hidden">
                                <DotLottieReact
                                    src="/lottie/Icon_Movement_Animation_v2.json"
                                    loop
                                    autoplay
                                    className="size-full"
                                />
                            </div>
                        </div>
                        <div className="dc-num mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                            {fmtMoney(summary.net_sales, sym)}
                        </div>
                        <div className="mt-2 text-sm font-medium text-muted-foreground">
                            {summary.sale_count} order{summary.sale_count === 1 ? '' : 's'} · Gross profit:{' '}
                            <strong className="text-foreground">{fmtMoney(summary.gross_profit, sym)}</strong>
                        </div>
                    </Link>

                    {/* Card 2: Net Profit / Loss */}
                    <Link
                        href="/sales/overview"
                        className={`group rounded-[24px] border p-6 shadow-xs transition hover:-translate-y-0.5 ${
                            isGain
                                ? 'border-emerald-300 bg-emerald-50/90'
                                : isLoss
                                  ? 'border-rose-300 bg-rose-50/90'
                                  : 'coffee-card'
                        }`}
                    >
                        <div className="flex min-h-20 items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-base font-bold text-foreground">Net Profit</span>
                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                        isGain
                                            ? 'bg-emerald-600 text-white'
                                            : isLoss
                                              ? 'bg-rose-600 text-white'
                                              : 'bg-slate-200 text-slate-800'
                                    }`}
                                >
                                    {isGain ? (
                                        <TrendingUp className="size-3" />
                                    ) : isLoss ? (
                                        <TrendingDown className="size-3" />
                                    ) : null}
                                    {isGain ? 'Gain' : isLoss ? 'Loss' : 'Break-Even'}
                                </span>
                            </div>
                            <div className="size-20 shrink-0 overflow-hidden">
                                <DotLottieReact
                                    src="/lottie/net.json"
                                    loop
                                    autoplay
                                    className="size-full"
                                />
                            </div>
                        </div>
                        <div
                            className={`dc-num mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl ${
                                isGain
                                    ? 'text-emerald-700'
                                    : isLoss
                                      ? 'text-rose-700'
                                      : 'text-foreground'
                            }`}
                        >
                            {isGain ? '+' : ''}
                            {fmtMoney(summary.operating_profit, sym)}
                        </div>
                        <div className="mt-2 text-sm font-medium text-muted-foreground">
                            Sales − Cost ({fmtMoney(summary.cogs, sym)}) − Expenses
                        </div>
                    </Link>

                    {/* Card 3: Total Cash Available */}
                    <Link
                        href="/cash-flow"
                        className="coffee-card group rounded-[24px] p-6 transition hover:-translate-y-0.5"
                    >
                        <div className="flex min-h-20 items-center justify-between gap-2">
                            <span className="text-base font-bold text-foreground">Cash Available</span>
                            <div className="size-20 shrink-0 overflow-hidden">
                                <DotLottieReact
                                    src="/lottie/cashavailble.json"
                                    loop
                                    autoplay
                                    className="size-full"
                                />
                            </div>
                        </div>
                        <div className="dc-num mt-3 text-3xl font-extrabold tracking-tight text-emerald-700 sm:text-4xl">
                            {fmtMoney(cash.total_available, sym)}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold text-muted-foreground">
                            {cash.accounts.length === 0 ? (
                                <span>No payment accounts yet</span>
                            ) : (
                                cash.accounts.map((acc) => (
                                    <span
                                        key={acc.id}
                                        className="rounded-lg bg-white/80 px-2 py-0.5 text-foreground"
                                    >
                                        {acc.name}: {fmtMoney(acc.balance, sym)}
                                    </span>
                                ))
                            )}
                        </div>
                    </Link>

                    {/* Card 4: Operating Expenses + Unpaid Quick Link */}
                    <div className="coffee-card flex flex-col justify-between rounded-[24px] p-6 transition hover:-translate-y-0.5">
                        <Link href="/expenses" className="block">
                            <div className="flex min-h-20 items-center justify-between gap-2">
                                <span className="text-base font-bold text-foreground">Expenses</span>
                                <div className="size-20 shrink-0 overflow-hidden">
                                    <DotLottieReact
                                        src="/lottie/expenses.json"
                                        loop
                                        autoplay
                                        className="size-full"
                                    />
                                </div>
                            </div>
                            <div className="dc-num mt-3 text-3xl font-extrabold tracking-tight text-rose-600 sm:text-4xl">
                                {fmtMoney(summary.operating_expenses, sym)}
                            </div>
                            <div className="mt-2 text-sm font-medium text-muted-foreground">
                                {summary.expense_count} expense item{summary.expense_count === 1 ? '' : 's'} in {periodLabel}
                            </div>
                        </Link>
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
                            <span
                                className={`font-semibold ${
                                    unpaidExpenses.count > 0 ? 'text-amber-800' : 'text-emerald-700'
                                }`}
                            >
                                {unpaidExpenses.count > 0
                                    ? `${unpaidExpenses.count} unpaid (${fmtMoney(unpaidExpenses.total_amount, sym)})`
                                    : 'All bills paid'}
                            </span>
                            <Link
                                href="/expenses?tab=unpaid"
                                className="font-bold text-primary hover:underline"
                            >
                                View Unpaid →
                            </Link>
                        </div>
                    </div>
                </div>

                {/* 2b. Monthly Budget Status Pane ("What Happened" Overview) */}
                <div
                    className={`coffee-card rounded-[24px] border p-6 ${
                        monthlyBudget.status === 'over_budget'
                            ? 'border-rose-300 bg-rose-50/70'
                            : monthlyBudget.status === 'near_limit'
                              ? 'border-amber-300 bg-amber-50/60'
                              : 'border-border'
                    }`}
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h2 className="inline-flex items-center gap-2 text-xl font-bold text-foreground">
                                    <Target className="size-5 text-primary" />
                                    Monthly Budget — {monthlyBudget.month_label}
                                </h2>
                                <span
                                    className={`rounded-full px-3 py-0.5 text-xs font-bold uppercase ${
                                        monthlyBudget.status === 'over_budget'
                                            ? 'bg-rose-600 text-white'
                                            : monthlyBudget.status === 'near_limit'
                                              ? 'bg-amber-500 text-white'
                                              : monthlyBudget.status === 'on_track'
                                                ? 'bg-emerald-600 text-white'
                                                : 'bg-slate-200 text-slate-800'
                                    }`}
                                >
                                    {monthlyBudget.status === 'over_budget'
                                        ? 'Over Budget'
                                        : monthlyBudget.status === 'near_limit'
                                          ? 'Near Limit'
                                          : monthlyBudget.status === 'on_track'
                                            ? 'On Track'
                                            : 'Not Set'}
                                </span>
                            </div>
                            <p className="mt-1 text-sm font-medium text-muted-foreground">
                                {monthlyBudget.headline}
                                {monthlyBudget.total_unbudgeted_spent > 0 &&
                                    ` · Plus ${fmtMoney(monthlyBudget.total_unbudgeted_spent, sym)} in unbudgeted expenses.`}
                            </p>
                        </div>

                        <Link
                            href="/budgets"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary/12 px-4 py-2 text-sm font-bold text-primary transition hover:bg-primary/20"
                        >
                            {monthlyBudget.items.length === 0 ? 'Set Monthly Budget' : 'Manage Budgets'}
                            <ArrowRight className="size-4" />
                        </Link>
                    </div>

                    {monthlyBudget.items.length > 0 && (
                        <div className="mt-4 space-y-4">
                            {/* Overall progress bar */}
                            <div>
                                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                                    <div>
                                        <span className="dc-num text-2xl font-extrabold text-foreground">
                                            {fmtMoney(monthlyBudget.total_spent, sym)}
                                        </span>
                                        <span className="ml-1.5 font-medium text-muted-foreground">
                                            spent of{' '}
                                            <strong className="text-foreground">
                                                {fmtMoney(monthlyBudget.total_budget, sym)}
                                            </strong>{' '}
                                            ({monthlyBudget.percent_used}%)
                                        </span>
                                    </div>
                                    <span
                                        className={`dc-num text-sm font-bold ${
                                            monthlyBudget.total_remaining < 0
                                                ? 'text-rose-700'
                                                : 'text-emerald-700'
                                        }`}
                                    >
                                        {monthlyBudget.total_remaining < 0
                                            ? `Over by ${fmtMoney(Math.abs(monthlyBudget.total_remaining), sym)}`
                                            : `${fmtMoney(monthlyBudget.total_remaining, sym)} remaining`}
                                    </span>
                                </div>
                                <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                            monthlyBudget.status === 'over_budget'
                                                ? 'bg-rose-600'
                                                : monthlyBudget.status === 'near_limit'
                                                  ? 'bg-amber-500'
                                                  : 'bg-emerald-600'
                                        }`}
                                        style={{
                                            width: `${Math.min(100, monthlyBudget.percent_used)}%`,
                                        }}
                                    />
                                </div>
                            </div>

                            {/* Top category mini-cards */}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                {monthlyBudget.items.slice(0, 4).map((b) => (
                                    <div
                                        key={b.id}
                                        className="rounded-2xl border border-border bg-white/75 p-3.5"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="truncate text-sm font-bold text-foreground">
                                                {b.name}
                                            </span>
                                            <span
                                                className={`shrink-0 text-xs font-extrabold ${
                                                    b.status === 'over_budget'
                                                        ? 'text-rose-600'
                                                        : b.status === 'near_limit'
                                                          ? 'text-amber-700'
                                                          : 'text-emerald-700'
                                                }`}
                                            >
                                                {b.percent_used}%
                                            </span>
                                        </div>
                                        <div className="dc-num mt-1 text-xs font-semibold text-muted-foreground">
                                            {fmtMoney(b.spent, sym)} / {fmtMoney(b.amount, sym)}
                                        </div>
                                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                            <div
                                                className={`h-full rounded-full ${
                                                    b.status === 'over_budget'
                                                        ? 'bg-rose-600'
                                                        : b.status === 'near_limit'
                                                          ? 'bg-amber-500'
                                                          : 'bg-emerald-600'
                                                }`}
                                                style={{
                                                    width: `${Math.min(100, b.percent_used)}%`,
                                                }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* 3. Visual 7-Day Sales Trend + Predictive Sales Estimate */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Left: 7-Day Visual Sales Bar Chart */}
                    <div className="coffee-card rounded-[24px] p-6 lg:col-span-8">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="inline-flex items-center gap-2 text-xl font-bold text-foreground">
                                    <BarChart3 className="size-5 text-primary" />
                                    Last 7 Days Sales Trend
                                </h2>
                                <p className="mt-0.5 text-sm text-muted-foreground">
                                    Daily sales performance at a glance (Total: <strong>{fmtMoney(forecast.seven_day_total, sym)}</strong>)
                                </p>
                            </div>
                            <Link
                                href="/analytics"
                                className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                            >
                                Open Full Analytics
                                <ArrowRight className="size-4" />
                            </Link>
                        </div>

                        <div className="mt-6 grid h-52 grid-cols-7 items-end gap-3">
                            {last7Days.map((day) => {
                                const pct = Math.max(
                                    day.sales > 0 ? 12 : 4,
                                    Math.round((day.sales / maxDaySales) * 100),
                                );
                                return (
                                    <div
                                        key={day.date}
                                        className="flex h-full flex-col items-center justify-end gap-2"
                                    >
                                        <div className="dc-num text-center text-xs font-bold text-foreground">
                                            {day.sales > 0 ? fmtMoney(day.sales, sym) : '₱0'}
                                        </div>
                                        <div className="flex w-full flex-1 items-end justify-center">
                                            <div
                                                className={`w-full max-w-[48px] rounded-t-xl transition-all duration-300 ${
                                                    day.is_today
                                                        ? 'bg-primary shadow-md'
                                                        : day.sales > 0
                                                          ? 'bg-primary/45'
                                                          : 'bg-slate-200/80'
                                                }`}
                                                style={{ height: `${pct}%` }}
                                                title={`${day.label}: ${fmtMoney(day.sales, sym)} (${day.orders} orders)`}
                                            />
                                        </div>
                                        <div className="text-center">
                                            <div
                                                className={`text-xs font-bold ${
                                                    day.is_today ? 'text-primary' : 'text-foreground'
                                                }`}
                                            >
                                                {day.day_short}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                                {day.label}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Right: Predictive Sales Estimate Card */}
                    <div className="coffee-card flex flex-col justify-between rounded-[24px] border border-primary/25 bg-gradient-to-br from-primary/10 via-white/80 to-white/60 p-6 lg:col-span-4">
                        <div>
                            <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">
                                <Sparkles className="size-3.5" />
                                Sales Forecast
                            </div>
                            <h3 className="mt-3 text-xl font-bold text-foreground">
                                Estimated Next 7 Days
                            </h3>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Simple moving-average projection based on your recent active sales days.
                            </p>

                            <div className="dc-num mt-5 text-4xl font-extrabold text-primary">
                                {fmtMoney(forecast.next_7_days_estimate, sym)}
                            </div>

                            <div className="mt-4 space-y-2 rounded-2xl border border-border/70 bg-white/75 p-4 text-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-muted-foreground">Avg. Daily Sales</span>
                                    <strong className="dc-num text-foreground">
                                        {fmtMoney(forecast.daily_average, sym)}
                                    </strong>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-muted-foreground">Active Days Used</span>
                                    <strong className="dc-num text-foreground">
                                        {forecast.active_days_count} of 7 days
                                    </strong>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-muted-foreground">Period Profit Goal</span>
                                    <strong className="dc-num text-foreground">
                                        {fmtMoney(summary.profit_goal, sym)}
                                    </strong>
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 text-xs text-muted-foreground">
                            Record more daily sales in POS to automatically improve forecast accuracy.
                        </div>
                    </div>
                </div>

                {/* 4. Three-Column Operations Overview: Top Products, Inventory Health, Recent Sales & Staff */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                    {/* Column 1: Best-Selling Products */}
                    <div className="coffee-card rounded-[24px] p-6">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="inline-flex items-center gap-2 text-lg font-bold text-foreground">
                                <Coffee className="size-5 text-primary" />
                                Top Selling Products
                            </h3>
                            <Link
                                href="/sales/overview"
                                className="text-xs font-semibold text-primary hover:underline"
                            >
                                View All →
                            </Link>
                        </div>

                        <div className="mt-4 space-y-2.5">
                            {summary.top_products.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                                    No products sold in {periodLabel} yet.
                                </div>
                            ) : (
                                summary.top_products.map((item, idx) => (
                                    <div
                                        key={item.product_name}
                                        className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-white/65 px-4 py-3"
                                    >
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-extrabold text-primary">
                                                {idx + 1}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-bold text-foreground">
                                                    {item.product_name}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {item.quantity} sold
                                                </div>
                                            </div>
                                        </div>
                                        <div className="dc-num shrink-0 text-sm font-extrabold text-foreground">
                                            {fmtMoney(item.net_sales, sym)}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Column 2: Inventory Health */}
                    <div className="coffee-card rounded-[24px] p-6">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="inline-flex items-center gap-2 text-lg font-bold text-foreground">
                                <Package className="size-5 text-primary" />
                                Inventory Health
                            </h3>
                            <Link
                                href="/inventory?tab=ingredients"
                                className="text-xs font-semibold text-primary hover:underline"
                            >
                                Manage →
                            </Link>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3">
                            <div className="rounded-2xl border border-border bg-white/65 p-3.5">
                                <div className="text-xs font-semibold text-muted-foreground">
                                    Stock Value
                                </div>
                                <div className="dc-num mt-1 text-xl font-extrabold text-foreground">
                                    {fmtMoney(inventory.on_hand_value, sym)}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                    {inventory.active_count} active items
                                </div>
                            </div>
                            <div className="rounded-2xl border border-amber-300/70 bg-amber-50/70 p-3.5">
                                <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900">
                                    <AlertTriangle className="size-3.5" />
                                    Stock Alerts
                                </div>
                                <div className="dc-num mt-1 text-xl font-extrabold text-amber-900">
                                    {inventory.low_stock_count + inventory.out_of_stock_count}
                                </div>
                                <div className="text-[11px] text-amber-800">
                                    {inventory.low_stock_count} low · {inventory.out_of_stock_count} out
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 space-y-2">
                            {inventory.attention_items.length === 0 ? (
                                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 py-6 text-center text-sm font-medium text-emerald-800">
                                    All inventory items are well stocked.
                                </div>
                            ) : (
                                inventory.attention_items.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white/65 px-3.5 py-2.5 text-sm"
                                    >
                                        <span className="truncate font-semibold text-foreground">
                                            {item.name}
                                        </span>
                                        <span
                                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                                item.is_out
                                                    ? 'bg-rose-100 text-rose-700'
                                                    : 'bg-amber-100 text-amber-900'
                                            }`}
                                        >
                                            {item.is_out
                                                ? 'OUT'
                                                : `${item.stock_qty} ${item.recipe_unit}`}
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Column 3: Recent Sales & Staff */}
                    <div className="coffee-card rounded-[24px] p-6">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="inline-flex items-center gap-2 text-lg font-bold text-foreground">
                                <Users className="size-5 text-primary" />
                                Recent Sales & Staff
                            </h3>
                            <Link
                                href="/history"
                                className="text-xs font-semibold text-primary hover:underline"
                            >
                                History →
                            </Link>
                        </div>

                        <div className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-white/65 px-4 py-3">
                            <div>
                                <div className="text-xs font-semibold text-muted-foreground">
                                    Active Staff Accounts
                                </div>
                                <div className="dc-num text-xl font-extrabold text-foreground">
                                    {staff.active}{' '}
                                    <span className="text-sm font-medium text-muted-foreground">
                                        / {staff.total} total
                                    </span>
                                </div>
                            </div>
                            {auth.user?.is_owner && (
                                <Link
                                    href="/employees"
                                    className="rounded-xl bg-primary/12 px-3 py-1.5 text-xs font-bold text-primary transition hover:bg-primary/20"
                                >
                                    Manage Staff
                                </Link>
                            )}
                        </div>

                        <div className="mt-4 space-y-2">
                            {recentSales.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                                    No recent sales recorded yet.
                                </div>
                            ) : (
                                recentSales.map((s) => (
                                    <div
                                        key={s.id}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white/65 px-3.5 py-2.5"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 text-xs">
                                                <span className="font-mono font-bold text-primary">
                                                    {s.receipt_number}
                                                </span>
                                                <span className="text-muted-foreground">
                                                    · {s.cashier_name}
                                                </span>
                                            </div>
                                            <div className="truncate text-xs text-foreground">
                                                {s.items_summary}
                                            </div>
                                        </div>
                                        <div className="dc-num shrink-0 text-sm font-extrabold text-foreground">
                                            {fmtMoney(s.net_sales, sym)}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}

