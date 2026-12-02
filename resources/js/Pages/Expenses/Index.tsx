import { Head, router, useForm, usePage } from '@inertiajs/react';
import { CheckCircle2, Plus, Receipt, Target } from 'lucide-react';
import { useRef, useState } from 'react';
import { AddExpenseModal } from '@/components/AddExpenseModal';
import { Button } from '@/components/liquikit/button';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

interface ExpenseRow {
    id: number;
    title: string;
    amount: number;
    date_incurred: string;
    payment_status: 'paid' | 'unpaid';
    date_paid: string | null;
    due_date: string | null;
    allocation_mode: string;
    receipt_ref: string | null;
    category?: { id: number; name: string };
    payment_account?: { id: number; name: string } | null;
    shift?: { id: number; shift_label: string; business_date: string } | null;
}

interface DailySummary {
    net_sales: number;
    cogs: number;
    gross_profit: number;
    operating_expenses: number;
    operating_profit: number;
    profit_goal: number;
    profit_goal_variance: number;
    included_expenses: Array<{
        id: number;
        title: string;
        category: string;
        date_incurred: string;
        period_amount: number;
        allocation_note: string | null;
    }>;
}

type GoalPeriod = 'daily' | 'monthly' | 'yearly';

function calendarLabel(date: string, options: Intl.DateTimeFormatOptions) {
    return new Date(date + 'T00:00:00Z').toLocaleDateString('en-PH', { ...options, timeZone: 'UTC' });
}

interface Props {
    goalUnits: Record<GoalPeriod, Record<GoalPeriod, number>>;
    breakdown: Record<string, number>;
    period: 'day' | 'month' | 'year' | 'range';
    from: string;
    to: string;
    goal: { profit_goal_period: GoalPeriod; expense_markup_percent: number; profit_goal_amount: number };
    expenses: ExpenseRow[];
    unpaidExpenses: ExpenseRow[];
    dailySummary: DailySummary;
    totals: {
        expense_for_period: number;
        paid_this_period: number;
        still_owed: number;
    };
    currentMonthExpenses: number;
    currentMonthLabel: string;
    categories: Array<{ id: number; name: string }>;
    paymentAccounts: Array<{ id: number; name: string; type: string }>;
    selectedDate: string;
    today: string;
}

export default function ExpensesIndex({
    expenses,
    unpaidExpenses,
    period, from, to, goal, breakdown, goalUnits,
    dailySummary,
    totals,
    currentMonthExpenses,
    currentMonthLabel,
    categories,
    paymentAccounts,
    selectedDate,
    today,
}: Props) {
    const { auth, shopSettings, activeShift } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const isOwner = auth.user?.is_owner ?? false;
    const theme = resolveTheme(shopSettings.ui_theme);

    const goalDialog = useRef<HTMLDialogElement>(null);
    const savedMonthlyTarget = Number(goal.profit_goal_amount) * goalUnits[goal.profit_goal_period].monthly;
    const savedTarget = savedMonthlyTarget.toFixed(2);
    const goalForm = useForm({ period: 'monthly' as GoalPeriod, amount: savedTarget, markup: String(goal.expense_markup_percent) });
    const changePeriod = (mode: string, date = selectedDate, end = to) => {
        if (date && end) router.get('/expenses', { period: mode, date, ...(mode === 'range' ? { end: end < date ? date : end } : {}) }, { preserveScroll: true });
    };
    const periodLabel = from === to ? from : from + ' – ' + to;
    const periodDescription = {
        day: 'Daily operating expenses for ' + calendarLabel(from, { dateStyle: 'long' }),
        month: 'Monthly operating expenses for ' + calendarLabel(from, { month: 'long', year: 'numeric' }),
        year: 'Annual operating expenses for ' + from.slice(0, 4),
        range: 'Operating expenses from ' + periodLabel,
    }[period];
    const [showAddModal, setShowAddModal] = useState(false);
    const [filter, setFilter] = useState<'today' | 'all' | 'unpaid' | 'paid'>('today');
    const [payModalExpense, setPayModalExpense] = useState<ExpenseRow | null>(null);
    const [payAccountId, setPayAccountId] = useState<number>(paymentAccounts[0]?.id ?? 1);
    const [payDate, setPayDate] = useState<string>(today);

    const filteredExpenses = expenses.filter((e) => {
        const incurred = e.date_incurred.slice(0, 10);
        if (filter === 'today') return incurred >= from && incurred <= to;
        if (filter === 'unpaid') return e.payment_status === 'unpaid';
        if (filter === 'paid') return e.payment_status === 'paid' && !!e.date_paid && e.date_paid.slice(0, 10) >= from && e.date_paid.slice(0, 10) <= to;
        return true;
    });

    const handleMarkPaid = () => {
        if (!payModalExpense) return;
        router.post(
            `/expenses/${payModalExpense.id}/pay`,
            {
                payment_account_id: payAccountId,
                date_paid: payDate,
            },
            {
                preserveScroll: true,
                onSuccess: () => setPayModalExpense(null),
            },
        );
    };

    return (
        <AppLayout>
            <Head title="Operating Expenses" />

            <div className="space-y-5">
                {/* Top Header + Add Expense Button */}
                <div className="coffee-card rounded-[10px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="dc-h inline-flex items-center gap-2 text-2xl text-foreground">
                                <Receipt className="size-5 text-primary" />
                                Operating Expenses
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                {periodDescription}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <SegmentedControl aria-label="Reporting period" value={period} options={[
                                { value: 'day', label: 'Day' }, { value: 'month', label: 'Month' },
                                { value: 'year', label: 'Year' }, { value: 'range', label: 'Range' },
                            ]} onValueChange={(mode) => changePeriod(mode)} />
                            <input aria-label="Reporting date" type={period === 'month' ? 'month' : period === 'year' ? 'number' : 'date'}
                                key={period + selectedDate}
                                defaultValue={period === 'month' ? selectedDate.slice(0, 7) : period === 'year' ? selectedDate.slice(0, 4) : selectedDate}
                                className="coffee-input rounded-md px-3 py-2 text-xs"
                                onChange={(e) => {
                                    const value = e.target.value;
                                    if (period === 'year' && !/^[1-9]\d{3}$/.test(value)) return;
                                    if (value) changePeriod(period, value + (period === 'year' ? '-01-01' : period === 'month' ? '-01' : ''));
                                }} />
                            {period === 'range' && <input aria-label="End date" type="date" value={to} min={from}
                                className="coffee-input rounded-md px-3 py-2 text-xs" onChange={(e) => changePeriod(period, from, e.target.value)} />}
                            {isOwner && <Button variant="glass" onClick={() => router.get('/expenses/manage', { scope: from === to ? 'day' : 'range', from, to })}>Edit expenses</Button>}
                            {isOwner && <Button variant="glass" onClick={() => {
                                goalForm.clearErrors();
                                goalForm.setData({ period: goal.profit_goal_period, amount: savedTarget, markup: String(goal.expense_markup_percent) });
                                goalDialog.current?.showModal();
                            }}><Target className="size-4" /> Goal</Button>}
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="regular"
                                onClick={() => setShowAddModal(true)}
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <Plus className="size-4" />
                                    Add Expense
                                </span>
                            </Button>
                        </div>
                    </div>

                    {/* Daily Profit & Goal Snapshot */}
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <SummaryTile
                            label="Total Operating Expenses"
                            value={fmtMoney(totals.expense_for_period, sym)}
                            sub="Includes allocated daily shares"
                            onClick={() => setFilter('today')}
                        />
                        <SummaryTile label="Profit goal for this period"
                            value={fmtMoney(dailySummary.profit_goal, sym)}
                            sub={
                                period === 'day'
                                    ? `Daily: ${fmtMoney(savedMonthlyTarget / 30, sym)} · Monthly: ${fmtMoney(savedMonthlyTarget, sym)}`
                                    : period === 'month'
                                      ? `Monthly: ${fmtMoney(savedMonthlyTarget, sym)} · Daily: ${fmtMoney(savedMonthlyTarget / 30, sym)}`
                                      : period === 'year'
                                        ? `Yearly: ${fmtMoney(savedMonthlyTarget * 12, sym)} · Monthly: ${fmtMoney(savedMonthlyTarget, sym)}`
                                        : `Monthly target: ${fmtMoney(savedMonthlyTarget, sym)}`
                            }
                        />
                        <SummaryTile
                            label="Paid in Period"
                            value={fmtMoney(totals.paid_this_period, sym)}
                            sub="Cash/Bank/E-wallet outflows"
                            onClick={() => setFilter('paid')}
                        />
                        <SummaryTile
                            label="Outstanding Across All Dates"
                            value={fmtMoney(totals.still_owed, sym)}
                            sub={`${unpaidExpenses.length} unpaid bill(s)`}
                            accent="amber"
                        />
                        <SummaryTile
                            label={dailySummary.operating_profit < 0 ? 'Operating loss' : dailySummary.operating_profit === 0 ? 'Break-even' : 'Net operating profit'}
                            value={fmtMoney(dailySummary.operating_profit, sym)}
                            sub={
                                dailySummary.profit_goal_variance === 0 ? 'Profit goal met' : dailySummary.profit_goal_variance > 0
                                    ? `${fmtMoney(dailySummary.profit_goal_variance, sym)} above ${fmtMoney(dailySummary.profit_goal, sym)} goal`
                                    : `${fmtMoney(Math.abs(dailySummary.profit_goal_variance), sym)} short of ${fmtMoney(dailySummary.profit_goal, sym)} goal`
                            }
                            accent={dailySummary.operating_profit < 0 ? 'danger' : dailySummary.profit_goal_variance < 0 ? 'amber' : 'primary'}
                        />
                    </div>
                </div>

                <a className="inline-flex text-sm font-semibold text-primary underline" href={`/sales/overview?${new URLSearchParams({ view: period, date: selectedDate, month: selectedDate.slice(0, 7), year: selectedDate.slice(0, 4), from_date: from, to_date: to })}`}>View Sales Overview for this period</a>

                {/* Amounts Owed (Unpaid Expenses) */}
                {unpaidExpenses.length > 0 && (
                    <div className="coffee-card rounded-[10px] p-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="dc-h text-xl text-foreground">
                                    Amounts Owed (Unpaid Operating Expenses)
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    Expenses count in their assigned periods. Cash outflow is recorded when a bill is marked paid.
                                </p>
                            </div>
                            <span className="rounded-full bg-dc-band px-3 py-1 text-xs font-semibold text-dc-band-fg">
                                {fmtMoney(totals.still_owed, sym)} owed
                            </span>
                        </div>

                        <div className="mt-3 space-y-2 text-xs">
                            {unpaidExpenses.map((ex) => (
                                <div
                                    key={ex.id}
                                    className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dc-band-line/70 bg-dc-band/35 px-4 py-3"
                                >
                                    <div>
                                        <div className="font-semibold text-foreground">
                                            {ex.title}{' '}
                                            <span className="ml-1 rounded-full bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                                {ex.category?.name}
                                            </span>
                                        </div>
                                        <div className="mt-0.5 text-muted-foreground">
                                            Incurred: {ex.date_incurred}
                                            {ex.due_date ? ` · Due: ${ex.due_date}` : ''}
                                            {ex.shift ? ` · ${ex.shift.shift_label}` : ''}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <span className="dc-num text-sm font-bold text-primary">
                                            {fmtMoney(ex.amount, sym)}
                                        </span>
                                        {isOwner && (
                                            <Button
                                                variant="prominent"
                                                tint={theme.primaryHex}
                                                size="small"
                                                onClick={() => setPayModalExpense(ex)}
                                            >
                                                <span className="inline-flex items-center gap-1">
                                                    <CheckCircle2 className="size-3.5" />
                                                    Mark Paid
                                                </span>
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {(period === 'year' || period === 'month') && (
                    <section className="coffee-card rounded-[10px] p-5">
                        <h3 className="dc-h text-xl">{period === 'year' ? 'Monthly' : 'Daily'} operating expenses</h3>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(breakdown).map(([key, amount]) => {
                                const date = period === 'year' ? key + '-01' : key;
                                return <button type="button" key={key} className="flex justify-between rounded-lg border border-border px-3 py-2 text-sm hover:border-primary"
                                    onClick={() => changePeriod(period === 'year' ? 'month' : 'day', date)}>
                                    <span>{calendarLabel(date, period === 'year' ? { month: 'long' } : { month: 'short', day: 'numeric', weekday: 'short' })}</span>
                                    <strong>{fmtMoney(amount, sym)}</strong>
                                </button>;
                            })}
                        </div>
                    </section>
                )}
                {(period === 'day' || period === 'range') && (
                    <div className="coffee-card rounded-[10px] p-5">
                        <h3 className="dc-h inline-flex items-center gap-2 text-xl text-foreground">
                            <Target className="size-4 text-primary" />
                            Expense detail · {periodLabel}
                        </h3>
                        <div className="mt-2.5 space-y-1.5 text-xs">
                            {dailySummary.included_expenses.length === 0 && <p>No operating expenses for this period.</p>}
                            {dailySummary.included_expenses
                                .map((e) => (
                                    <div
                                        key={e.id}
                                        className="flex justify-between rounded-[6px] border border-border bg-background/70 px-3.5 py-2"
                                    >
                                        <span className="text-foreground">
                                            <strong>{e.title}</strong> ({e.category}){e.allocation_note && ' · ' + e.allocation_note}
                                        </span>
                                        <span className="dc-num font-bold text-primary">
                                            {fmtMoney(e.period_amount, sym)}
                                        </span>
                                    </div>
                                ))}
                        </div>
                    </div>
                )}

                {/* Expense List with Quick Filters */}
                <div className="coffee-card rounded-[10px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="dc-h text-xl text-foreground">Expense Entries</h3>
                        <SegmentedControl
                            options={[
                                { value: 'today', label: 'Incurred in Period' },
                                { value: 'unpaid', label: 'Unpaid' },
                                { value: 'paid', label: 'Paid' },
                                { value: 'all', label: 'All in Period' },
                            ]}
                            value={filter}
                            onValueChange={(v) => setFilter(v as 'today' | 'all' | 'unpaid' | 'paid')}
                        />
                    </div>

                    <div className="mt-4 space-y-2.5 text-xs">
                        {filteredExpenses.length === 0 ? (
                            <p className="py-8 text-center text-muted-foreground">
                                No operating expenses match this filter. Click <strong>Add Expense</strong> to record one.
                            </p>
                        ) : (
                            filteredExpenses.map((ex) => (
                                <div
                                    key={ex.id}
                                    className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-background/60 px-4 py-3"
                                >
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-semibold text-foreground">
                                                {ex.title}
                                            </span>
                                            <span className="dc-pill dc-pill-hl">
                                                {ex.category?.name}
                                            </span>
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                    ex.payment_status === 'paid'
                                                        ? 'bg-emerald-100 text-emerald-800'
                                                        : 'bg-dc-band text-dc-band-fg'
                                                }`}
                                            >
                                                {ex.payment_status}
                                            </span>
                                        </div>
                                        <div className="mt-1 text-muted-foreground">
                                            Date: {ex.date_incurred}
                                            {ex.shift ? ` · ${ex.shift.shift_label}` : ' · Shared Daily'}
                                            {ex.payment_account
                                                ? ` · Paid via ${ex.payment_account.name} (${ex.date_paid})`
                                                : ''}
                                            {ex.receipt_ref ? ` · Ref: ${ex.receipt_ref}` : ''}
                                        </div>
                                    </div>
                                    <span className="dc-num text-base font-bold text-primary">
                                        {fmtMoney(ex.amount, sym)}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <dialog ref={goalDialog} aria-labelledby="goal-heading" className="m-auto w-[min(94vw,28rem)] rounded-xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/40">
                {(() => {
                    const fixedMonthly = Math.max(0, Number(goalForm.data.amount) || 0);
                    const markupPct = Math.max(0, Number(goalForm.data.markup) || 0);
                    const markupMonthly = markupPct > 0 && currentMonthExpenses > 0
                        ? currentMonthExpenses * (1 + markupPct / 100)
                        : 0;
                    const usingMarkup = markupMonthly > fixedMonthly;
                    const effectiveMonthly = usingMarkup ? markupMonthly : fixedMonthly;

                    return (
                        <form className="grid gap-4" onSubmit={(e) => {
                            e.preventDefault();
                            goalForm.post('/expenses/goal', { preserveScroll: true, onSuccess: () => goalDialog.current?.close() });
                        }}>
                            <div>
                                <h3 id="goal-heading" className="dc-h text-xl">Monthly profit goal</h3>
                                <p className="mt-0.5 text-xs text-muted-foreground">Set one monthly target; daily and yearly goals stay connected across all dates.</p>
                            </div>

                            {/* Current Month Expenses Reference */}
                            <div className="rounded-lg border border-dc-band-line/70 bg-dc-band/35 px-3.5 py-2.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-medium text-muted-foreground">Current expenses ({currentMonthLabel})</span>
                                    <strong className="dc-num text-sm font-bold text-foreground">{fmtMoney(currentMonthExpenses, sym)}</strong>
                                </div>
                                <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                                    <span>Avg. daily expense: {fmtMoney(currentMonthExpenses / 30, sym)}</span>
                                    {currentMonthExpenses > 0 && (
                                        <button
                                            type="button"
                                            className="font-semibold text-primary underline-offset-2 hover:underline"
                                            onClick={() => goalForm.setData('amount', currentMonthExpenses.toFixed(2))}
                                        >
                                            Match expenses
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="grid gap-1 text-xs font-medium">Monthly profit target ({sym})
                                    <input className="coffee-input p-2 text-sm" type="number" min="0" max="9999999999.99" step=".01" required value={goalForm.data.amount} onChange={(e) => goalForm.setData('amount', e.target.value)} />
                                </label>
                                <label className="grid gap-1 text-xs font-medium">Expense markup (%)
                                    <input className="coffee-input p-2 text-sm" type="number" min="0" max="99999.99" step=".01" required value={goalForm.data.markup} onChange={(e) => goalForm.setData('markup', e.target.value)} />
                                </label>
                            </div>

                            {/* Live Result Preview */}
                            <div aria-live="polite" className="rounded-lg border border-border bg-background/60 p-3.5 text-sm">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-foreground">Effective goal preview</span>
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${usingMarkup ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                        {usingMarkup ? `Expense + ${markupPct}% markup` : 'Fixed target'}
                                    </span>
                                </div>
                                {markupPct > 0 && currentMonthExpenses > 0 && (
                                    <div className="mb-2 flex justify-between border-b border-border/60 pb-2 text-xs text-muted-foreground">
                                        <span>Expenses + {markupPct}% markup</span>
                                        <span className="dc-num font-medium text-foreground">{fmtMoney(markupMonthly, sym)}</span>
                                    </div>
                                )}
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs"><span className="text-muted-foreground">Daily (÷ 30)</span><strong className="dc-num">{fmtMoney(effectiveMonthly / 30, sym)}</strong></div>
                                    <div className="flex justify-between text-sm"><span className="font-medium">Monthly</span><strong className="dc-num text-primary">{fmtMoney(effectiveMonthly, sym)}</strong></div>
                                    <div className="flex justify-between text-xs"><span className="text-muted-foreground">Yearly (× 12)</span><strong className="dc-num">{fmtMoney(effectiveMonthly * 12, sym)}</strong></div>
                                </div>
                            </div>

                            <p className="text-[11px] text-muted-foreground">
                                {markupPct > 0
                                    ? 'When markup is above 0%, the active goal uses whichever is higher: your fixed target or operating expenses plus markup.'
                                    : 'At 0% markup, your exact fixed monthly goal is used across all dates.'}
                            </p>
                            {Object.values(goalForm.errors).map(message => <p key={message} role="alert" className="text-xs text-destructive">{message}</p>)}
                            <div className="flex justify-end gap-3">
                                <button type="button" className="px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => goalDialog.current?.close()}>Cancel</button>
                                <button className="coffee-input px-4 py-2 text-xs font-semibold" disabled={goalForm.processing}>Save goal</button>
                            </div>
                        </form>
                    );
                })()}
            </dialog>
            {/* Add Expense Modal */}
            <AddExpenseModal
                open={showAddModal}
                onClose={() => setShowAddModal(false)}
                categories={categories}
                paymentAccounts={paymentAccounts}
                defaultDate={selectedDate}
                defaultShiftId={activeShift?.id ?? null}
            />

            {/* Mark Paid Modal */}
            {payModalExpense && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#15163F]/45 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-sm rounded-[10px] border border-border bg-card p-6 shadow-2xl">
                        <h3 className="dc-h text-2xl text-foreground">
                            Mark “{payModalExpense.title}” as Paid
                        </h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Amount: {fmtMoney(payModalExpense.amount, sym)}. Keeps original expense date ({payModalExpense.date_incurred}).
                        </p>
                        <div className="mt-4 space-y-3">
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Payment Account
                                </label>
                                <select
                                    value={payAccountId}
                                    onChange={(e) => setPayAccountId(Number(e.target.value))}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                >
                                    {paymentAccounts.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Payment Date
                                </label>
                                <input
                                    type="date"
                                    value={payDate}
                                    onChange={(e) => setPayDate(e.target.value)}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                        </div>
                        <div className="mt-5 flex justify-end gap-2">
                            <Button
                                variant="glass"
                                size="small"
                                onClick={() => setPayModalExpense(null)}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="small"
                                onClick={handleMarkPaid}
                            >
                                Confirm Payment
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}
        </AppLayout>
    );
}

function SummaryTile({
    label,
    value,
    sub,
    accent = 'default',
    onClick,
}: {
    label: string;
    value: string;
    sub: string;
    accent?: 'default' | 'primary' | 'danger' | 'amber';
    onClick?: () => void;
}) {
    const color =
        accent === 'primary'
            ? 'text-primary'
            : accent === 'danger'
              ? 'text-destructive'
              : accent === 'amber'
                ? 'text-dc-band-fg'
                : 'text-foreground';
    return (
        <div
            onClick={onClick}
            className={`rounded-[10px] border p-3.5 transition ${
                accent === 'amber'
                    ? 'border-dc-band-line/70 bg-dc-band/40'
                    : 'border-border bg-background/70'
            } ${onClick ? 'cursor-pointer hover:border-primary/40 hover:bg-card' : ''}`}
        >
            <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
            <div className={`dc-num mt-1 text-lg font-bold ${color}`}>{value}</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div>
        </div>
    );
}
