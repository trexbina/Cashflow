import { Head, router, usePage } from '@inertiajs/react';
import {
    ArrowDownLeft,
    ArrowLeftRight,
    ArrowUpRight,
    FileSpreadsheet,
    FileText,
    Printer,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import CashFlowTemplates from '@/components/CashFlowTemplates';
import { Button } from '@/components/liquikit/button';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';

interface AccountBalance {
    id: number;
    name: string;
    account_holder_name?: string | null;
    account_number?: string | null;
    code: string;
    type: string;
    opening_balance: number;
    money_in: number;
    money_out: number;
    closing_balance: number;
}

interface Movement {
    id: number;
    business_date: string;
    direction: 'in' | 'out';
    movement_type: string;
    amount: number;
    transfer_group_id: string | null;
    source_type: string | null;
    source_id: number | null;
    description: string;
    payment_account?: { id: number; name: string };
    recorder?: { name: string };
}

interface StatementData {
    from_date: string;
    to_date: string;
    operating: {
        sales_received: number;
        refunds_paid: number;
        expenses_paid: number;
        stock_paid: number;
        net: number;
    };
    investing?: {
        equipment_purchased: number;
        selling_assets: number;
        net: number;
    };
    financing: {
        owner_contributions: number;
        owner_withdrawals: number;
        net: number;
    };
    beginning_cash_balance: number;
    change_in_cash: number;
    ending_cash_balance: number;
}

interface Props {
    accounts: AccountBalance[];
    statement: StatementData;
    movements: Movement[];
    consolidated: { money_in: number; money_out: number; net: number };
    expectedDrawerCash: number | null;
    filters: { from_date: string; to_date: string; payment_account_id: number | null };
}

export default function CashFlowIndex({
    accounts,
    statement,
    movements,
    consolidated,
    expectedDrawerCash,
    filters,
}: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const isOwner = auth.user?.is_owner ?? false;
    const theme = resolveTheme(shopSettings.ui_theme);

    const [dateMode, setDateMode] = useState<'date' | 'range' | 'month' | 'year'>(
        filters.from_date === filters.to_date ? 'date' : 'range',
    );
    const [selectedDate, setSelectedDate] = useState(filters.to_date);
    const [fromDate, setFromDate] = useState(filters.from_date);
    const [toDate, setToDate] = useState(filters.to_date);
    const [selectedMonth, setSelectedMonth] = useState(filters.from_date.slice(0, 7));
    const [selectedYear, setSelectedYear] = useState(filters.from_date.slice(0, 4));
    const [filterAccountId, setFilterAccountId] = useState(
        filters.payment_account_id ? String(filters.payment_account_id) : '',
    );

    const currentYearNum = Number(filters.to_date.slice(0, 4)) || new Date().getFullYear();
    const yearOptions = Array.from({ length: 6 }, (_, idx) => String(currentYearNum - 4 + idx));

    const getMonthBounds = (ym: string) => {
        const [y, m] = ym.split('-').map(Number);
        const lastDay = new Date(y, m, 0).getDate();
        return {
            start: `${ym}-01`,
            end: `${ym}-${String(lastDay).padStart(2, '0')}`,
        };
    };

    const runCashFlowFilter = (nextFrom: string, nextTo: string, nextAccount = filterAccountId) => {
        setFromDate(nextFrom);
        setToDate(nextTo);
        router.get(
            '/cash-flow',
            {
                from_date: nextFrom,
                to_date: nextTo,
                payment_account_id: nextAccount || undefined,
            },
            { preserveState: true },
        );
    };

    const handleModeChange = (mode: string) => {
        const nextMode = mode as 'date' | 'range' | 'month' | 'year';
        setDateMode(nextMode);
        if (nextMode === 'date') {
            const d = selectedDate || toDate;
            setSelectedDate(d);
            runCashFlowFilter(d, d);
        } else if (nextMode === 'month') {
            const ym = selectedMonth || fromDate.slice(0, 7);
            setSelectedMonth(ym);
            const { start, end } = getMonthBounds(ym);
            runCashFlowFilter(start, end);
        } else if (nextMode === 'year') {
            const yr = selectedYear || fromDate.slice(0, 4);
            setSelectedYear(yr);
            runCashFlowFilter(`${yr}-01-01`, `${yr}-12-31`);
        }
    };

    const [manualType, setManualType] = useState<
        'owner_contribution' | 'owner_withdrawal' | 'equipment_purchase' | 'asset_sale' | 'transfer'
    >('equipment_purchase');
    const [manualDate, setManualDate] = useState(filters.to_date);
    const [manualAmount, setManualAmount] = useState('');
    const [fromAccountId, setFromAccountId] = useState(accounts[0]?.id ?? 1);
    const [toAccountId, setToAccountId] = useState(accounts[3]?.id ?? accounts[1]?.id ?? 1);
    const [manualDesc, setManualDesc] = useState('');

    const applyFilter = () => {
        runCashFlowFilter(fromDate, toDate, filterAccountId);
    };

    const submitManual = () => {
        router.post(
            '/cash-flow/manual',
            {
                type: manualType,
                business_date: manualDate,
                amount: Number(manualAmount),
                payment_account_id: fromAccountId,
                to_payment_account_id: manualType === 'transfer' ? toAccountId : null,
                description: manualDesc || manualType.replace('_', ' '),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setManualAmount('');
                    setManualDesc('');
                },
            },
        );
    };

    return (
        <AppLayout>
            <Head title="Cash Flow" />

            <div className="space-y-5">
                <div className="coffee-card rounded-[10px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="dc-h text-2xl text-foreground">Cash Flow & Accounts</h2>
                            <p className="text-xs text-muted-foreground">
                                Internal transfers between business accounts are excluded from consolidated inflows and outflows.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <SegmentedControl
                                options={[
                                    { value: 'date', label: 'Select Date' },
                                    { value: 'range', label: 'Date Range' },
                                    { value: 'month', label: 'Month' },
                                    { value: 'year', label: 'Year' },
                                ]}
                                value={dateMode}
                                onValueChange={handleModeChange}
                            />

                            {dateMode === 'date' && (
                                <input
                                    type="date"
                                    value={selectedDate}
                                    onChange={(e) => {
                                        const d = e.target.value;
                                        setSelectedDate(d);
                                        if (d) {
                                            runCashFlowFilter(d, d);
                                        }
                                    }}
                                    className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                                />
                            )}

                            {dateMode === 'range' && (
                                <>
                                    <input
                                        type="date"
                                        value={fromDate}
                                        onChange={(e) => setFromDate(e.target.value)}
                                        className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                                    />
                                    <span className="text-xs text-muted-foreground">to</span>
                                    <input
                                        type="date"
                                        value={toDate}
                                        onChange={(e) => setToDate(e.target.value)}
                                        className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                                    />
                                </>
                            )}

                            {dateMode === 'month' && (
                                <input
                                    type="month"
                                    value={selectedMonth}
                                    onChange={(e) => {
                                        const ym = e.target.value;
                                        setSelectedMonth(ym);
                                        if (ym) {
                                            const { start, end } = getMonthBounds(ym);
                                            runCashFlowFilter(start, end);
                                        }
                                    }}
                                    className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                                />
                            )}

                            {dateMode === 'year' && (
                                <select
                                    value={selectedYear}
                                    onChange={(e) => {
                                        const yr = e.target.value;
                                        setSelectedYear(yr);
                                        runCashFlowFilter(`${yr}-01-01`, `${yr}-12-31`);
                                    }}
                                    className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                                >
                                    {yearOptions.map((yr) => (
                                        <option key={yr} value={yr}>
                                            {yr}
                                        </option>
                                    ))}
                                </select>
                            )}

                            <select
                                value={filterAccountId}
                                onChange={(e) => {
                                    const nextAcc = e.target.value;
                                    setFilterAccountId(nextAcc);
                                    if (dateMode !== 'range') {
                                        runCashFlowFilter(fromDate, toDate, nextAcc);
                                    }
                                }}
                                className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                            >
                                <option value="">All Accounts</option>
                                {accounts.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                            {dateMode === 'range' && (
                                <Button variant="prominent" tint={theme.primaryHex} size="small" onClick={applyFilter}>
                                    Update
                                </Button>
                            )}
                        </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-[10px] border border-emerald-200 bg-emerald-50/75 p-4">
                            <div className="text-xs font-medium text-muted-foreground">Consolidated Money In</div>
                            <div className="dc-num mt-1 text-xl font-bold text-emerald-700">
                                {fmtMoney(consolidated.money_in, sym)}
                            </div>
                        </div>
                        <div className="rounded-[10px] border border-destructive/25 bg-destructive/8 p-4">
                            <div className="text-xs font-medium text-muted-foreground">Consolidated Money Out</div>
                            <div className="dc-num mt-1 text-xl font-bold text-destructive">
                                {fmtMoney(consolidated.money_out, sym)}
                            </div>
                        </div>
                        <div className="rounded-[10px] border border-border bg-background/75 p-4">
                            <div className="text-xs font-medium text-muted-foreground">Net Cash Flow</div>
                            <div className="dc-num mt-1 text-xl font-bold text-primary">
                                {fmtMoney(consolidated.net, sym)}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Cash Flow Statement & Selectable Templates Dropdown */}
                <CashFlowTemplates
                    statement={statement}
                    shopName={shopSettings.shop_name}
                    currencyCode={shopSettings.currency_code}
                    sym={sym}
                    fromDate={fromDate}
                    toDate={toDate}
                />

                {/* Record Movement & Transfer */}
                <div className="coffee-card rounded-[10px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="dc-h text-xl text-foreground">Record Movement &amp; Transfer</h3>
                            <p className="text-xs text-muted-foreground">
                                Record Equipment Bought, Selling Assets, Owner Contributions/Withdrawals, or Transfers across Cash, Bank, or E-Wallet with a reason.
                            </p>
                        </div>
                    </div>

                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            submitManual();
                        }}
                        className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
                    >
                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-muted-foreground">Type</label>
                            <select
                                value={manualType}
                                onChange={(e) =>
                                    setManualType(
                                        e.target.value as
                                            | 'owner_contribution'
                                            | 'owner_withdrawal'
                                            | 'equipment_purchase'
                                            | 'asset_sale'
                                            | 'transfer',
                                    )
                                }
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs font-medium"
                            >
                                <option value="equipment_purchase">− Equipment Bought (Investing)</option>
                                <option value="asset_sale">+ Selling Assets (Investing)</option>
                                <option value="owner_contribution">+ Owner Contribution (Financing)</option>
                                <option value="owner_withdrawal">− Owner Withdrawal (Financing)</option>
                                <option value="transfer">⇄ Account Transfer</option>
                            </select>
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-muted-foreground">Date</label>
                            <input
                                type="date"
                                value={manualDate}
                                onChange={(e) => setManualDate(e.target.value)}
                                required
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-muted-foreground">
                                {manualType === 'transfer' ? 'From Account' : 'Account'}
                            </label>
                            <select
                                value={fromAccountId}
                                onChange={(e) => setFromAccountId(Number(e.target.value))}
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            >
                                {accounts.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {manualType === 'transfer' && (
                            <div className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-muted-foreground">To Account</label>
                                <select
                                    value={toAccountId}
                                    onChange={(e) => setToAccountId(Number(e.target.value))}
                                    className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                                >
                                    {accounts.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-muted-foreground">Amount ({sym})</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                placeholder="0.00"
                                value={manualAmount}
                                onChange={(e) => setManualAmount(e.target.value)}
                                required
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-muted-foreground">Reason / Description</label>
                            <input
                                type="text"
                                placeholder="e.g. Bought coffee blender via GCash"
                                value={manualDesc}
                                onChange={(e) => setManualDesc(e.target.value)}
                                required
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            />
                        </div>

                        <div className="flex items-end">
                            <Button
                                type="submit"
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="small"
                                className="w-full"
                            >
                                Save Movement
                            </Button>
                        </div>
                    </form>
                </div>

                {/* Account Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {accounts.map((acc) => (
                        <div key={acc.id} className="coffee-card rounded-[10px] p-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <span className="font-semibold text-foreground">{acc.name}</span>
                                    {(acc.account_holder_name || acc.account_number) && (
                                        <div className="text-[11px] font-medium text-muted-foreground">
                                            {[acc.account_holder_name, acc.account_number].filter(Boolean).join(' · ')}
                                        </div>
                                    )}
                                </div>
                                <span className="dc-icon">
                                    <Wallet className="size-4" />
                                </span>
                            </div>
                            <div className="dc-num mt-3 space-y-1 text-xs">
                                <div className="flex justify-between text-muted-foreground">
                                    <span>Opening</span>
                                    <span>{fmtMoney(acc.opening_balance, sym)}</span>
                                </div>
                                <div className="flex justify-between text-emerald-700">
                                    <span>Money In</span>
                                    <span>+{fmtMoney(acc.money_in, sym)}</span>
                                </div>
                                <div className="flex justify-between text-destructive">
                                    <span>Money Out</span>
                                    <span>-{fmtMoney(acc.money_out, sym)}</span>
                                </div>
                                <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold text-primary">
                                    <span>Closing</span>
                                    <span>{fmtMoney(acc.closing_balance, sym)}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Movement Ledger */}
                <div className="coffee-card rounded-[10px] p-5">
                    <h3 className="dc-h text-xl text-foreground">Cash Movements Ledger</h3>
                    <div className="mt-3 space-y-2 text-xs">
                        {movements.length === 0 ? (
                            <p className="py-6 text-center text-muted-foreground">
                                No cash movements in this date range.
                            </p>
                        ) : (
                            movements.map((m) => {
                                const isTransfer =
                                    m.movement_type === 'transfer_in' ||
                                    m.movement_type === 'transfer_out';
                                return (
                                    <div
                                        key={m.id}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border bg-background/70 px-3.5 py-2.5"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            {isTransfer ? (
                                                <ArrowLeftRight className="size-4 text-primary" />
                                            ) : m.direction === 'in' ? (
                                                <ArrowDownLeft className="size-4 text-emerald-700" />
                                            ) : (
                                                <ArrowUpRight className="size-4 text-destructive" />
                                            )}
                                            <div>
                                                <div className="font-semibold text-foreground">
                                                    {m.description}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {m.business_date} · {m.payment_account?.name} ·{' '}
                                                    {m.movement_type.replace('_', ' ')}
                                                    {m.source_type && m.source_id
                                                        ? ` · Source: ${m.source_type} #${m.source_id}`
                                                        : ''}
                                                </div>
                                            </div>
                                        </div>
                                        <span
                                            className={`dc-num text-sm font-bold ${
                                                isTransfer
                                                    ? 'text-primary'
                                                    : m.direction === 'in'
                                                      ? 'text-emerald-700'
                                                      : 'text-destructive'
                                            }`}
                                        >
                                            {m.direction === 'in' ? '+' : '-'}
                                            {fmtMoney(m.amount, sym)}
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}

function StatementRow({
    label,
    value,
    sym,
    indent = false,
    bold = false,
    bg = '',
}: {
    label: string;
    value: number;
    sym: string;
    indent?: boolean;
    bold?: boolean;
    bg?: string;
}) {
    const abs = Math.abs(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    const formatted = value < 0 ? `(${sym}${abs})` : `${sym}${abs}`;
    return (
        <div
            className={`flex items-center justify-between px-5 py-2 ${bg} ${
                bold ? 'font-bold text-foreground' : 'text-foreground/85'
            }`}
        >
            <span className={indent ? 'pl-4' : ''}>{label}</span>
            <span className="dc-num">{formatted}</span>
        </div>
    );
}
