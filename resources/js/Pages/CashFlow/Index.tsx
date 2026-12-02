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
import { Button } from '@/components/liquikit/button';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';

interface AccountBalance {
    id: number;
    name: string;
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

    const [fromDate, setFromDate] = useState(filters.from_date);
    const [toDate, setToDate] = useState(filters.to_date);
    const [filterAccountId, setFilterAccountId] = useState(
        filters.payment_account_id ? String(filters.payment_account_id) : '',
    );

    const [manualType, setManualType] = useState<'owner_contribution' | 'owner_withdrawal' | 'transfer'>(
        'transfer',
    );
    const [manualDate, setManualDate] = useState(filters.to_date);
    const [manualAmount, setManualAmount] = useState('');
    const [fromAccountId, setFromAccountId] = useState(accounts[0]?.id ?? 1);
    const [toAccountId, setToAccountId] = useState(accounts[3]?.id ?? accounts[1]?.id ?? 1);
    const [manualDesc, setManualDesc] = useState('');

    const applyFilter = () => {
        router.get(
            '/cash-flow',
            {
                from_date: fromDate,
                to_date: toDate,
                payment_account_id: filterAccountId || undefined,
            },
            { preserveState: true },
        );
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
                            <select
                                value={filterAccountId}
                                onChange={(e) => setFilterAccountId(e.target.value)}
                                className="coffee-input rounded-[6px] px-3 py-1.5 text-xs"
                            >
                                <option value="">All Accounts</option>
                                {accounts.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                            <Button variant="prominent" tint={theme.primaryHex} size="small" onClick={applyFilter}>
                                Update
                            </Button>
                        </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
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
                        <div className="rounded-[10px] border border-dc-band-line/70 bg-dc-band/45 p-4">
                            <div className="text-xs font-medium text-dc-band-muted">
                                Expected Active Drawer Cash
                            </div>
                            <div className="dc-num mt-1 text-xl font-bold text-dc-band-fg">
                                {expectedDrawerCash !== null
                                    ? fmtMoney(expectedDrawerCash, sym)
                                    : 'No open shift'}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Formal Cash Flow Statement Template + Export (Excel, Word, PDF) */}
                <div className="coffee-card overflow-hidden rounded-[10px] p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h3 className="dc-h text-xl text-foreground">
                                Formal Cash Flow Statement
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                Export directly to Excel (.xls), Word Document (.doc), or PDF.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <a
                                href={`/cash-flow/export/excel?from_date=${fromDate}&to_date=${toDate}`}
                                className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-dc-highlight/60 hover:text-primary"
                            >
                                <FileSpreadsheet className="size-3.5 text-emerald-700" />
                                Export Excel
                            </a>
                            <a
                                href={`/cash-flow/export/doc?from_date=${fromDate}&to_date=${toDate}`}
                                className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-dc-highlight/60 hover:text-primary"
                            >
                                <FileText className="size-3.5 text-primary" />
                                Export Word
                            </a>
                            <a
                                href={`/cash-flow/export/pdf?from_date=${fromDate}&to_date=${toDate}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-[6px] bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                            >
                                <Printer className="size-3.5" />
                                Export PDF
                            </a>
                        </div>
                    </div>

                    <div className="overflow-hidden rounded-[10px] border border-border bg-card">
                        <div className="bg-primary px-5 py-3.5 text-primary-foreground">
                            <div className="dc-h text-center text-2xl tracking-wide">
                                Cash Flow Statement
                            </div>
                            <div className="mt-1 flex justify-between text-xs italic text-white/85">
                                <span>
                                    {shopSettings.shop_name} · Figures in {shopSettings.currency_code}
                                </span>
                                <span>
                                    {statement.from_date} to {statement.to_date}
                                </span>
                            </div>
                        </div>

                        <div className="divide-y divide-border/70 text-xs sm:text-sm">
                            <div className="px-5 py-2.5 font-bold text-foreground">
                                Operating Activities
                            </div>
                            <StatementRow
                                label="Cash Received from Sales"
                                value={statement.operating.sales_received}
                                sym={sym}
                                indent
                            />
                            <StatementRow
                                label="Customer Refunds Paid"
                                value={statement.operating.refunds_paid}
                                sym={sym}
                                indent
                            />
                            <StatementRow
                                label="Operating Expenses Paid"
                                value={statement.operating.expenses_paid}
                                sym={sym}
                                indent
                            />
                            <StatementRow
                                label="Inventory & Packaging Stock Paid"
                                value={statement.operating.stock_paid}
                                sym={sym}
                                indent
                            />
                            <StatementRow
                                label="Cash Flow from Operating Activities"
                                value={statement.operating.net}
                                sym={sym}
                                bold
                                bg="bg-background/70"
                            />

                            <div className="px-5 py-2.5 font-bold text-foreground">
                                Financing Activities
                            </div>
                            <StatementRow
                                label="Owner Contributions"
                                value={statement.financing.owner_contributions}
                                sym={sym}
                                indent
                            />
                            <StatementRow
                                label="Owner Withdrawals"
                                value={statement.financing.owner_withdrawals}
                                sym={sym}
                                indent
                            />
                            <StatementRow
                                label="Cash Flow from Financing Activities"
                                value={statement.financing.net}
                                sym={sym}
                                bold
                                bg="bg-background/70"
                            />

                            <StatementRow
                                label="Beginning Cash Balance"
                                value={statement.beginning_cash_balance}
                                sym={sym}
                            />
                            <StatementRow
                                label="Change in Cash"
                                value={statement.change_in_cash}
                                sym={sym}
                            />
                            <StatementRow
                                label="Ending Cash Balance"
                                value={statement.ending_cash_balance}
                                sym={sym}
                                bold
                                bg="dc-band border-t-2 border-primary"
                            />
                        </div>
                    </div>
                </div>

                {/* Account Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {accounts.map((acc) => (
                        <div key={acc.id} className="coffee-card rounded-[10px] p-4">
                            <div className="flex items-center justify-between">
                                <span className="font-semibold text-foreground">{acc.name}</span>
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

                {/* Manual Entry */}
                {isOwner && (
                    <div className="coffee-card rounded-[10px] p-5">
                        <h3 className="dc-h text-xl text-foreground">
                            Record Owner Contribution, Withdrawal, or Transfer
                        </h3>
                        <p className="text-xs text-muted-foreground">
                            These movements update account balances and drawer cash without affecting Operating Profit.
                        </p>
                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                            <select
                                value={manualType}
                                onChange={(e) =>
                                    setManualType(
                                        e.target.value as
                                            | 'owner_contribution'
                                            | 'owner_withdrawal'
                                            | 'transfer',
                                    )
                                }
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            >
                                <option value="transfer">Internal Transfer</option>
                                <option value="owner_contribution">Owner Contribution (+)</option>
                                <option value="owner_withdrawal">Owner Withdrawal (-)</option>
                            </select>
                            <input
                                type="date"
                                value={manualDate}
                                onChange={(e) => setManualDate(e.target.value)}
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            />
                            <input
                                type="number"
                                step="0.01"
                                placeholder={`Amount (${sym})`}
                                value={manualAmount}
                                onChange={(e) => setManualAmount(e.target.value)}
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            />
                            <select
                                value={fromAccountId}
                                onChange={(e) => setFromAccountId(Number(e.target.value))}
                                className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                            >
                                {accounts.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {manualType === 'transfer' ? `From: ${a.name}` : a.name}
                                    </option>
                                ))}
                            </select>
                            {manualType === 'transfer' ? (
                                <select
                                    value={toAccountId}
                                    onChange={(e) => setToAccountId(Number(e.target.value))}
                                    className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                                >
                                    {accounts.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            To: {a.name}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    type="text"
                                    placeholder="Description / Note"
                                    value={manualDesc}
                                    onChange={(e) => setManualDesc(e.target.value)}
                                    className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                                />
                            )}
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="small"
                                disabled={!manualAmount || Number(manualAmount) <= 0}
                                onClick={submitManual}
                            >
                                Save Movement
                            </Button>
                        </div>
                    </div>
                )}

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
