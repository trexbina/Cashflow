import { Calculator, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '@/lib/format';

export interface SalesForecastData {
    weeks: number;
    total: number;
    previous_week: number;
    days: Array<{ date: string; label: string; estimate: number }>;
}

export default function SalesForecast({
    forecast,
    symbol,
    detailed = false,
}: {
    forecast: SalesForecastData | null;
    symbol: string;
    detailed?: boolean;
}) {
    const [showFormula, setShowFormula] = useState(false);

    return (
        <>
            <section className={`coffee-card p-5 ${detailed ? 'rounded-[10px]' : 'rounded-[24px] lg:col-span-4'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="size-5 text-primary" aria-hidden="true" />
                        <h2 className="dc-h text-xl text-foreground">Net sales forecast</h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowFormula(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                        <Calculator className="size-3.5 text-primary" aria-hidden="true" />
                        View Formula
                    </button>
                </div>
                {forecast ? (
                    <>
                        <p className="mt-4 text-sm text-muted-foreground">
                            Shop-wide estimate · {forecast.days[0].label} – {forecast.days[6].label}
                        </p>
                        <p className="dc-num mt-1 text-3xl font-bold text-primary">{fmtMoney(forecast.total, symbol)}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Previous 7 days · {fmtMoney(forecast.previous_week, symbol)} actual
                        </p>
                        {detailed && (
                            <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
                                {forecast.days.map((day) => (
                                    <div key={day.date} className="rounded-[10px] border border-border bg-background/70 p-3">
                                        <dt className="text-xs text-muted-foreground">{day.label}</dt>
                                        <dd className="dc-num mt-1 font-semibold">{fmtMoney(day.estimate, symbol)}</dd>
                                    </div>
                                ))}
                            </dl>
                        )}
                        <p className="mt-4 text-xs text-muted-foreground">
                            Each day uses average net sales for the same weekday over the past {forecast.weeks} weeks,
                            including days with zero sales.
                        </p>
                    </>
                ) : (
                    <p className="mt-3 text-sm text-muted-foreground">
                        The seven-day outlook becomes available after two full weeks of sales history.
                    </p>
                )}
            </section>

            {showFormula && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="forecast-formula-title"
                    onClick={() => setShowFormula(false)}
                >
                    <div
                        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                            <div className="flex items-center gap-2.5">
                                <div className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-900">
                                    <Calculator className="size-5" aria-hidden="true" />
                                </div>
                                <div>
                                    <h3 id="forecast-formula-title" className="text-lg font-bold text-slate-900">
                                        Net Sales Forecast — Formula &amp; Examples
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                        Same-Weekday Simple Moving Average (2 to 4 complete weeks)
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowFormula(false)}
                                aria-label="Close formula dialog"
                                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        <p className="mt-4 text-sm leading-relaxed text-slate-600">
                            Instead of averaging all days together, this forecast compares{' '}
                            <strong className="text-slate-900">Mondays with past Mondays</strong>,{' '}
                            <strong className="text-slate-900">Tuesdays with past Tuesdays</strong>, and so on to
                            reflect weekly customer traffic patterns.
                        </p>

                        <div className="mt-4 space-y-3.5">
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                                    1. Daily Actual Net Sales
                                </div>
                                <code className="mt-2 block rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900">
                                    NetSales(d) = SUM(gross_sales - discount_amount) - SUM(refunds)
                                </code>
                                <p className="mt-2 text-xs text-slate-600">
                                    <strong className="text-slate-900">Example:</strong>{' '}
                                    {symbol}1,000.00 (gross) − {symbol}50.00 (discounts) − {symbol}0.00 (refunds) ={' '}
                                    <strong className="text-slate-900">{symbol}950.00</strong> net sales for that day.
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                                    2. Lookback Window (W)
                                </div>
                                <code className="mt-2 block rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900">
                                    W = min(4, floor(days_since_first_sale / 7))
                                </code>
                                <p className="mt-2 text-xs text-slate-600">
                                    <strong className="text-slate-900">Example:</strong> With 35 days of history,
                                    floor(35 ÷ 7) = 5 → capped at <strong className="text-slate-900">W = 4 weeks</strong>{' '}
                                    (minimum 2 full weeks required).
                                    {forecast ? ` Currently using W = ${forecast.weeks} weeks.` : ''}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                                    3. Daily Forecast (Same-Weekday Average)
                                </div>
                                <code className="mt-2 block rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900">
                                    Forecast(d) = (1 / W) × SUM[k = 1..W] NetSales(d - 7k)
                                </code>
                                <p className="mt-2 text-xs text-slate-600">
                                    <strong className="text-slate-900">Example:</strong> If the past 4 Tuesdays had net
                                    sales of {symbol}1,000, {symbol}920, {symbol}900, and {symbol}1,000 → (1,000 + 920 +
                                    900 + 1,000) ÷ 4 = <strong className="text-slate-900">{symbol}955.00</strong>. Zero-sale
                                    days are counted as {symbol}0.00.
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                                    4. 7-Day Total Forecast
                                </div>
                                <code className="mt-2 block rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900">
                                    TotalForecast = Forecast(Day 1) + Forecast(Day 2) + ... + Forecast(Day 7)
                                </code>
                                {forecast ? (
                                    <div className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                                        <p>
                                            <strong className="text-slate-900">Live Example ({forecast.days[0].label} – {forecast.days[6].label}):</strong>
                                        </p>
                                        <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-800">
                                            {forecast.days
                                                .map((day) => `${fmtMoney(day.estimate, symbol)} (${day.label})`)
                                                .join(' + ')}{' '}
                                            ={' '}
                                            <strong className="text-slate-900">
                                                {fmtMoney(forecast.total, symbol)}
                                            </strong>
                                        </p>
                                        <p>
                                            Compared to{' '}
                                            <strong className="text-slate-900">
                                                {fmtMoney(forecast.previous_week, symbol)}
                                            </strong>{' '}
                                            actual net sales in the previous 7 days.
                                        </p>
                                    </div>
                                ) : (
                                    <p className="mt-2 text-xs text-slate-600">
                                        <strong className="text-slate-900">Example:</strong> Sum all 7 daily weekday
                                        estimates to get the projected weekly net sales total.
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                            <div className="font-bold text-slate-900">Built-in Safeguards</div>
                            <ul className="mt-1.5 list-disc space-y-1 pl-4">
                                <li>Excludes voided transactions and today&apos;s incomplete sales from historical averages.</li>
                                <li>Counts closed or zero-sale days as {symbol}0.00 so projections are not inflated.</li>
                                <li>Transparent, auditable formula suitable for small-shop weekly planning.</li>
                            </ul>
                        </div>

                        <div className="mt-5 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setShowFormula(false)}
                                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
