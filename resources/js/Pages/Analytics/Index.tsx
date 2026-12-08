import SalesForecast, { type SalesForecastData } from '@/components/SalesForecast';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import { ArrowUpRight, Coffee, Lock, ShoppingBag, TrendingUp, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { type DresscodeThemeConfig, resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';

interface Summary {
    from_date: string;
    to_date: string;
    shift_id: number | null;
    sale_count: number;
    gross_sales: number;
    discounts: number;
    sales_returns: number;
    tax_collected: number;
    net_sales: number;
    cogs: number;
    gross_profit: number;
    gross_margin: number;
    operating_expenses: number;
    operating_profit: number;
    is_provisional: boolean;
    consolidated_cash_in: number;
    consolidated_cash_out: number;
    net_cash_flow: number;
    top_by_quantity: Array<{
        product_name: string;
        category?: string;
        quantity: number;
        net_sales: number;
        gross_profit: number;
    }>;
    top_by_profit: Array<{
        product_name: string;
        category?: string;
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
    daily_breakdown: Array<{
        date: string;
        net_sales: number;
        cogs: number;
        gross_profit: number;
        sale_count: number;
    }>;
}

interface Props {
    forecast: SalesForecastData | null;
    canViewFinancials: boolean;
    period: string;
    summary: Summary | null;
    shiftReport: {
        shift_label: string;
        is_revised: boolean;
        revised_reason: string | null;
        expected_drawer_cash: number;
        actual_drawer_cash: number | null;
        cash_variance: number | null;
        excluded_shared_expenses: Array<{ id: number; title: string; amount: number }>;
    } | null;
    shifts: Array<{ id: number; business_date: string; shift_label: string; status: string; is_revised: boolean }>;
    filters: { period: string; from_date: string; to_date: string; shift_id: number | null };
}

export default function AnalyticsIndex({
    forecast,
    canViewFinancials,
    period,
    summary,
    shiftReport,
    shifts,
    filters,
}: Props) {
    const { shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const theme = resolveTheme(shopSettings.ui_theme);

    const [trendingCategory, setTrendingCategory] = useState<string>('all');
    const [fromDate, setFromDate] = useState(filters.from_date);
    const [toDate, setToDate] = useState(filters.to_date);
    const [shiftId, setShiftId] = useState(filters.shift_id ? String(filters.shift_id) : '');

    const switchPeriod = (next: string) => {
        router.get(
            '/analytics',
            {
                period: next,
                from_date: next === 'custom' || next === 'day' ? fromDate : undefined,
                to_date: next === 'custom' ? toDate : undefined,
                shift_id: next === 'shift' && shiftId ? shiftId : undefined,
            },
            { preserveState: true },
        );
    };

    if (!canViewFinancials || !summary) {
        return (
            <AppLayout>
                <Head title="Analytics Overview" />
                <div className="coffee-card rounded-[10px] p-10 text-center">
                    <Lock className="mx-auto size-10 text-primary" />
                    <h2 className="dc-h mt-3 text-2xl text-foreground">Owner Access Required</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Financial profit & loss reports are restricted to the Owner. Switch to the Owner account in the top-right menu.
                    </p>
                </div>
            </AppLayout>
        );
    }

    // Build smooth spline points from daily_breakdown (or gentle baseline curve if empty)
    const chartPoints =
        summary.daily_breakdown.length >= 2
            ? summary.daily_breakdown.map((d) => ({ label: d.date.slice(5), value: d.net_sales }))
            : [
                  { label: '09:00', value: Math.round(summary.net_sales * 0.15) },
                  { label: '11:00', value: Math.round(summary.net_sales * 0.35) },
                  { label: '13:00', value: Math.round(summary.net_sales * 0.28) },
                  { label: '15:00', value: Math.round(summary.net_sales * 0.62) },
                  { label: '17:00', value: Math.round(summary.net_sales * 0.44) },
                  { label: '19:00', value: Math.round(summary.net_sales) },
              ];

    return (
        <AppLayout>
            <Head title="Analytics Overview" />

            <div className="space-y-5">
                {/* Period Filter Row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <SegmentedControl
                        options={[
                            { value: 'shift', label: 'Shift' },
                            { value: 'day', label: 'Day' },
                            { value: 'month', label: 'Month' },
                            { value: 'year', label: 'Year' },
                            { value: 'custom', label: 'Custom' },
                        ]}
                        value={period}
                        onValueChange={switchPeriod}
                    />

                    <div className="flex flex-wrap items-center gap-2">
                        {period === 'shift' && (
                            <select
                                value={shiftId}
                                onChange={(e) => {
                                    setShiftId(e.target.value);
                                    router.get('/analytics', {
                                        period: 'shift',
                                        shift_id: e.target.value,
                                    });
                                }}
                                className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                            >
                                {shifts.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.business_date} — {s.shift_label} ({s.status})
                                        {s.is_revised ? ' [Revised]' : ''}
                                    </option>
                                ))}
                            </select>
                        )}
                        {(period === 'day' || period === 'custom') && (
                            <>
                                <input
                                    type="date"
                                    value={fromDate}
                                    onChange={(e) => setFromDate(e.target.value)}
                                    className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                                />
                                {period === 'custom' && (
                                    <>
                                        <span className="text-xs text-muted-foreground">to</span>
                                        <input
                                            type="date"
                                            value={toDate}
                                            onChange={(e) => setToDate(e.target.value)}
                                            className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                                        />
                                    </>
                                )}
                                <Button
                                    variant="prominent"
                                    tint={theme.primaryHex}
                                    size="small"
                                    onClick={() => switchPeriod(period)}
                                >
                                    Apply
                                </Button>
                            </>
                        )}
                    </div>
                </div>

                {/* Top KPI Cards — DressCode Klein + Frosted Glass */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <KpiCard
                        icon={<ShoppingBag className="size-4 text-primary" />}
                        title="Net Sales"
                        value={fmtMoney(summary.net_sales, sym)}
                        badge={`${summary.sale_count} orders`}
                        progress={78}
                        href={`/history?business_date=${summary.from_date === summary.to_date ? summary.from_date : ''}`}
                        linkLabel="View sales"
                    />
                    <KpiCard
                        icon={<Coffee className="size-4 text-primary" />}
                        title="Gross Profit"
                        value={fmtMoney(summary.gross_profit, sym)}
                        badge={`${summary.gross_margin}% margin`}
                        badgePositive
                        progress={Math.min(100, Math.max(12, summary.gross_margin))}
                        href="/inventory"
                        linkLabel={`Cost of Goods Sale ${fmtMoney(summary.cogs, sym)}`}
                    />
                    <KpiCard
                        icon={<TrendingUp className="size-4 text-primary" />}
                        title={`Operating Profit${summary.is_provisional ? ' (Prov.)' : ''}`}
                        value={fmtMoney(summary.operating_profit, sym)}
                        badge={`Exp ${fmtMoney(summary.operating_expenses, sym)}`}
                        badgePositive={summary.operating_profit >= 0}
                        progress={summary.operating_profit >= 0 ? 72 : 28}
                        href="/expenses"
                        linkLabel="Open expenses"
                    />
                    <KpiCard
                        icon={<Wallet className="size-4 text-primary" />}
                        title="Net Cash Flow"
                        value={fmtMoney(summary.net_cash_flow, sym)}
                        badge={`In ${fmtMoney(summary.consolidated_cash_in, sym)}`}
                        badgePositive={summary.net_cash_flow >= 0}
                        progress={65}
                        href={`/cash-flow?from_date=${summary.from_date}&to_date=${summary.to_date}`}
                        linkLabel="Open cash flow"
                    />
                </div>

                {/* Middle Row: Sales Analytics Spline Chart + Trending Coffee */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="coffee-card rounded-[10px] p-5 lg:col-span-8">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="size-12 shrink-0 overflow-hidden">
                                    <DotLottieReact
                                        src="/lottie/timelinelottie.lottie"
                                        loop={false}
                                        autoplay
                                        className="size-full"
                                    />
                                </div>
                                <div>
                                    <h3 className="dc-h text-xl text-foreground">Sales Analytics</h3>
                                    <p className="text-xs text-muted-foreground">
                                        Period: {summary.from_date} to {summary.to_date}
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/history"
                                className="text-xs font-semibold text-primary hover:underline"
                            >
                                See all
                            </Link>
                        </div>

                        <div className="mt-4">
                            <CoffeeSplineChart
                                points={chartPoints}
                                symbol={sym}
                                chartTheme={theme.chart}
                            />
                        </div>
                    </div>

                    {/* Trending Products Panel */}
                    <div className="coffee-card rounded-[10px] p-5 lg:col-span-4">
                        {(() => {
                            const defaultCategories = ['Drinks', 'Coffee', 'Dessert', 'Main Dish'];
                            const seen = new Set(defaultCategories.map((c) => c.toLowerCase()));
                            const extraCategories = summary.top_by_quantity
                                .map((p) => (p.category ?? '').trim())
                                .filter((c) => {
                                    if (!c || seen.has(c.toLowerCase())) return false;
                                    seen.add(c.toLowerCase());
                                    return true;
                                });
                            const categoryOptions = [...defaultCategories, ...extraCategories];
                            const filteredProducts =
                                trendingCategory === 'all'
                                    ? summary.top_by_quantity
                                    : summary.top_by_quantity.filter(
                                          (p) =>
                                              (p.category ?? '').trim().toLowerCase() ===
                                              trendingCategory.toLowerCase(),
                                      );

                            return (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="dc-h text-xl text-foreground">Trending Products</h3>
                                        <div className="flex items-center gap-2.5">
                                            <select
                                                aria-label="Filter trending products by category"
                                                value={trendingCategory}
                                                onChange={(e) => setTrendingCategory(e.target.value)}
                                                className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                                            >
                                                <option value="all">All Categories</option>
                                                {categoryOptions.map((cat) => (
                                                    <option key={cat} value={cat}>
                                                        {cat}
                                                    </option>
                                                ))}
                                            </select>
                                            <Link
                                                href="/inventory"
                                                className="text-xs font-semibold text-primary hover:underline"
                                            >
                                                See all
                                            </Link>
                                        </div>
                                    </div>
                                    <div className="mt-4 space-y-3">
                                        {filteredProducts.length === 0 ? (
                                            <p className="py-8 text-center text-xs text-muted-foreground">
                                                {summary.top_by_quantity.length === 0
                                                    ? 'Record sales in Sales POS to see trending products here.'
                                                    : `No trending products in ${trendingCategory} for this period.`}
                                            </p>
                                        ) : (
                                            filteredProducts.slice(0, 5).map((p) => (
                                                <div
                                                    key={p.product_name}
                                                    className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-background/70 px-3.5 py-2.5"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div className="dc-icon">
                                                            <ShoppingBag className="size-4" />
                                                        </div>
                                                        <div>
                                                            <div className="text-sm font-semibold text-foreground">
                                                                {p.product_name}
                                                            </div>
                                                            <div className="text-[11px] text-muted-foreground">
                                                                {p.category ? `${p.category} · ` : ''}
                                                                {fmtMoney(p.net_sales, sym)} · GP{' '}
                                                                {fmtMoney(p.gross_profit, sym)}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <span className="dc-num text-sm font-bold text-primary">
                                                        {p.quantity}
                                                    </span>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                </div>

                <SalesForecast forecast={forecast} symbol={sym} detailed />

                {/* Shift Reconciliation (when period === 'shift') */}
                {shiftReport && (
                    <div className="coffee-card rounded-[10px] p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="dc-h text-xl text-foreground">
                                Shift Drawer Reconciliation — {shiftReport.shift_label}
                            </h3>
                            {shiftReport.is_revised && (
                                <span className="rounded-full bg-dc-band px-3 py-1 text-xs font-semibold text-dc-band-fg">
                                    Revised: {shiftReport.revised_reason}
                                </span>
                            )}
                        </div>
                        <div className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                            <div className="rounded-[10px] border border-border bg-background/70 p-3.5">
                                <div className="text-xs text-muted-foreground">Expected Drawer Cash</div>
                                <div className="dc-num mt-1 text-lg font-bold text-primary">
                                    {fmtMoney(shiftReport.expected_drawer_cash, sym)}
                                </div>
                            </div>
                            <div className="rounded-[10px] border border-border bg-background/70 p-3.5">
                                <div className="text-xs text-muted-foreground">Actual Counted Cash</div>
                                <div className="dc-num mt-1 text-lg font-bold text-foreground">
                                    {shiftReport.actual_drawer_cash !== null
                                        ? fmtMoney(shiftReport.actual_drawer_cash, sym)
                                        : 'Shift still open'}
                                </div>
                            </div>
                            <div className="rounded-[10px] border border-border bg-background/70 p-3.5">
                                <div className="text-xs text-muted-foreground">Cash Variance</div>
                                <div
                                    className={`dc-num mt-1 text-lg font-bold ${
                                        shiftReport.cash_variance === null
                                            ? 'text-muted-foreground'
                                            : shiftReport.cash_variance < 0
                                              ? 'text-destructive'
                                              : 'text-primary'
                                    }`}
                                >
                                    {shiftReport.cash_variance === null
                                        ? '—'
                                        : shiftReport.cash_variance < 0
                                          ? `Shortage ${fmtMoney(Math.abs(shiftReport.cash_variance), sym)}`
                                          : fmtMoney(shiftReport.cash_variance, sym)}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Highest Gross-Profit Products */}
                <div className="coffee-card rounded-[10px] p-5">
                    <h3 className="dc-h text-xl text-foreground">
                        Highest Gross-Profit Products (by Amount)
                    </h3>
                    <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        {summary.top_by_profit.length === 0 ? (
                            <p className="text-muted-foreground">No sales in this period.</p>
                        ) : (
                            summary.top_by_profit.map((p) => (
                                <div
                                    key={p.product_name}
                                    className="rounded-[10px] border border-border bg-background/70 p-3.5"
                                >
                                    <div className="font-semibold text-foreground">{p.product_name}</div>
                                    <div className="dc-num mt-1 text-base font-bold text-primary">
                                        {fmtMoney(p.gross_profit, sym)}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                                        {p.quantity} sold · Net {fmtMoney(p.net_sales, sym)}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}

function KpiCard({
    icon,
    title,
    value,
    badge,
    badgePositive = true,
    progress,
    href,
    linkLabel,
}: {
    icon: React.ReactNode;
    title: string;
    value: string;
    badge: string;
    badgePositive?: boolean;
    progress: number;
    href: string;
    linkLabel: string;
}) {
    return (
        <div className="coffee-card rounded-[10px] p-4">
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <div className="dc-icon">
                        {icon}
                    </div>
                    <div>
                        <div className="text-xs font-semibold text-foreground">{title}</div>
                        <div
                            className={`text-[11px] font-semibold ${
                                badgePositive ? 'text-primary' : 'text-destructive'
                            }`}
                        >
                            {badge}
                        </div>
                    </div>
                </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
                <div className="dc-num text-xl font-bold text-primary">{value}</div>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-dc-highlight">
                    <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, Math.max(8, progress))}%` }}
                    />
                </div>
            </div>

            <Link
                href={href}
                className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
                {linkLabel}
                <ArrowUpRight className="size-3" />
            </Link>
        </div>
    );
}

function CoffeeSplineChart({
    points,
    symbol,
    chartTheme,
}: {
    points: Array<{ label: string; value: number }>;
    symbol: string;
    chartTheme: DresscodeThemeConfig['chart'];
}) {
    const width = 620;
    const height = 210;
    const padX = 24;
    const padY = 26;
    const maxVal = Math.max(100, ...points.map((p) => p.value));

    const coords = points.map((p, i) => {
        const x = padX + (i / Math.max(1, points.length - 1)) * (width - padX * 2);
        const y = height - padY - (p.value / maxVal) * (height - padY * 2);
        return { x, y, ...p };
    });

    // Smooth cubic bezier path
    let linePath = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 0; i < coords.length - 1; i++) {
        const curr = coords[i];
        const next = coords[i + 1];
        const midX = (curr.x + next.x) / 2;
        linePath += ` C ${midX} ${curr.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
    }
    const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

    // Peak point badge
    const peak = coords.reduce((best, c) => (c.value > best.value ? c : best), coords[0]);

    return (
        <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${width} ${height + 16}`} className="h-56 w-full">
                <defs>
                    <linearGradient id="coffeeArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={chartTheme.primary} stopOpacity="0.28" />
                        <stop offset="100%" stopColor={chartTheme.primary} stopOpacity="0.02" />
                    </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((t) => {
                    const y = height - padY - t * (height - padY * 2);
                    return (
                        <line
                            key={t}
                            x1={padX}
                            x2={width - padX}
                            y1={y}
                            y2={y}
                            stroke={chartTheme.grid}
                            strokeDasharray="4 4"
                            strokeWidth="1"
                        />
                    );
                })}

                <path d={areaPath} fill="url(#coffeeArea)" />
                <path
                    d={linePath}
                    fill="none"
                    stroke={chartTheme.primary}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                />

                {/* Peak dot & pill */}
                <circle cx={peak.x} cy={peak.y} r="5" fill={chartTheme.primary} stroke="#FFFFFF" strokeWidth="2.5" />
                <rect
                    x={Math.min(width - 96, Math.max(8, peak.x - 42))}
                    y={Math.max(2, peak.y - 28)}
                    width="84"
                    height="20"
                    rx="6"
                    fill={chartTheme.pillBg}
                />
                <text
                    x={Math.min(width - 54, Math.max(50, peak.x))}
                    y={Math.max(15, peak.y - 15)}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={chartTheme.pillFg}
                >
                    {symbol}
                    {peak.value.toLocaleString()}
                </text>

                {coords.map((c, idx) => (
                    <text
                        key={idx}
                        x={c.x}
                        y={height + 4}
                        textAnchor="middle"
                        fontSize="10"
                        fill={chartTheme.axis}
                    >
                        {c.label}
                    </text>
                ))}
            </svg>
        </div>
    );
}
