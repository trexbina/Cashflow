import { TrendingUp } from 'lucide-react';
import { fmtMoney } from '@/lib/format';

export interface SalesForecastData {
    weeks: number;
    total: number;
    previous_week: number;
    days: Array<{ date: string; label: string; estimate: number }>;
}

export default function SalesForecast({ forecast, symbol, detailed = false }: {
    forecast: SalesForecastData | null;
    symbol: string;
    detailed?: boolean;
}) {
    return (
        <section className={`coffee-card p-5 ${detailed ? 'rounded-[10px]' : 'rounded-[24px] lg:col-span-4'}`}>
            <div className="flex items-center gap-2">
                <TrendingUp className="size-5 text-primary" aria-hidden="true" />
                <h2 className="dc-h text-xl text-foreground">Net sales forecast</h2>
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
                            {forecast.days.map(day => (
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
    );
}
