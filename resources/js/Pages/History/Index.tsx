import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ChevronDown,
    ChevronRight,
    Download,
    Eye,
    FileSpreadsheet,
    FileText,
    FolderOpen,
    Printer,
    RotateCcw,
    Search,
    Filter,
    Trash2,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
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
import { Switch } from '@/components/liquikit/switch';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

interface SaleRecord {
    id: number;
    receipt_number: string;
    business_date: string;
    entry_source: 'pos' | 'notebook';
    notebook_reference: string | null;
    entered_at: string;
    gross_sales: number;
    discount_amount: number;
    tax_amount: number;
    net_sales: number;
    total_collected: number;
    total_cogs: number;
    has_missing_cost: boolean;
    is_late_entry: boolean;
    status: string;
    cashier?: { id: number; name: string };
    shift?: { id: number; shift_label: string; business_date: string; is_revised: boolean } | null;
    items: Array<{
        id: number;
        product_name_snapshot: string;
        size_name_snapshot: string;
        quantity: number;
        unit_price_snapshot: number;
        line_discount: number;
        line_total: number;
        line_cogs: number;
    }>;
    payments: Array<{
        id: number;
        amount: number;
        payment_account?: { id: number; name: string };
    }>;
    refunds: Array<{
        id: number;
        amount: number;
        reason: string;
        stock_recovered: boolean;
        business_date: string;
        payment_account?: { name: string };
        processor?: { name: string };
    }>;
}

interface DailySalesFile {
    date: string;
    formatted_date: string;
    sale_count: number;
    items_count: number;
    net_sales: number;
    total_collected: number;
    total_cogs: number;
    gross_profit: number;
    sales: SaleRecord[];
}

interface Props {
    sales: SaleRecord[];
    dailyFiles: DailySalesFile[];
    auditLogs: Array<{
        id: number;
        action: string;
        auditable_type: string;
        auditable_id: number;
        reason: string | null;
        created_at: string;
        user?: { name: string };
    }>;
    shifts: Array<{ id: number; business_date: string; shift_label: string; status: string; is_revised: boolean }>;
    cashiers: Array<{ id: number; name: string; role: string }>;
    paymentAccounts: Array<{ id: number; name: string; type: string }>;
    filters: Record<string, string | null>;
}

export default function HistoryIndex({
    dailyFiles,
    auditLogs,
    shifts,
    cashiers,
    paymentAccounts,
    filters,
}: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const isOwner = auth.user?.is_owner ?? false;
    const theme = resolveTheme(shopSettings.ui_theme);

    const [localFilters, setLocalFilters] = useState({
        business_date: filters.business_date ?? '',
        month: filters.month ?? '',
        shift_id: filters.shift_id ?? '',
        receipt_number: filters.receipt_number ?? '',
        cashier_id: filters.cashier_id ?? '',
        payment_account_id: filters.payment_account_id ?? '',
        entry_source: filters.entry_source ?? '',
    });

    const [expandedDates, setExpandedDates] = useState<string[]>(() =>
        dailyFiles[0] ? [dailyFiles[0].date] : [],
    );
    const [deleteFile, setDeleteFile] = useState<DailySalesFile | null>(null);
    const [deleteReason, setDeleteReason] = useState('');
    const [deleting, setDeleting] = useState(false);

    const toggleDateExpand = (date: string) => {
        setExpandedDates((prev) =>
            prev.includes(date) ? prev.filter((d) => d !== date) : [...prev, date],
        );
    };

    const handleDeleteFile = () => {
        if (!deleteFile || deleting) return;
        setDeleting(true);
        router.post(
            '/sales/clear-day',
            {
                business_date: deleteFile.date,
                reason: deleteReason.trim() || `Deleted Daily Sales File (${deleteFile.date})`,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDeleteFile(null);
                    setDeleteReason('');
                },
                onFinish: () => setDeleting(false),
            },
        );
    };

    const [voidSale, setVoidSale] = useState<SaleRecord | null>(null);
    const voidForm = useForm({ reason: '' });
    const [refundSale, setRefundSale] = useState<SaleRecord | null>(null);
    const [refundAmount, setRefundAmount] = useState<string>('');
    const [refundAccountId, setRefundAccountId] = useState<number>(paymentAccounts[0]?.id ?? 1);
    const [refundReason, setRefundReason] = useState<string>('');
    const [stockRecovered, setStockRecovered] = useState<boolean>(false);

    const applyFilters = () => {
        router.get('/history', localFilters, { preserveState: true, preserveScroll: true });
    };

    const resetFilters = () => {
        const empty = {
            business_date: '',
            month: '',
            shift_id: '',
            receipt_number: '',
            cashier_id: '',
            payment_account_id: '',
            entry_source: '',
        };
        setLocalFilters(empty);
        router.get('/history', {}, { preserveState: true });
    };

    const submitRefund = () => {
        if (!refundSale) return;
        router.post(
            `/sales/${refundSale.id}/refund`,
            {
                amount: Number(refundAmount),
                payment_account_id: refundAccountId,
                reason: refundReason,
                stock_recovered: stockRecovered,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRefundSale(null);
                    setRefundReason('');
                    setStockRecovered(false);
                },
            },
        );
    };

    return (
        <AppLayout>
            <Head title="Sales History" />

            <div className="space-y-5">
                <div className="coffee-card rounded-[10px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="dc-h text-2xl text-foreground">Sales History</h2>
                            <p className="text-xs text-muted-foreground">
                                Filter completed sales, inspect snapshots and linked refunds, or export filtered reports.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {(() => {
                                const params = new URLSearchParams(
                                    Object.entries(localFilters).filter(([, v]) => Boolean(v)),
                                ).toString();
                                const qs = params ? `?${params}` : '';
                                return (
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
                                                <MenuGroupLabel>Export Sales History</MenuGroupLabel>
                                                <MenuItem
                                                    onClick={() => {
                                                        window.location.href = `/history/export/excel${qs}`;
                                                    }}
                                                >
                                                    <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                                                        <FileSpreadsheet className="size-4 text-emerald-700" />
                                                        Export Excel (.xls)
                                                    </span>
                                                </MenuItem>
                                                <MenuItem
                                                    onClick={() => {
                                                        window.location.href = `/history/export/doc${qs}`;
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
                                                            `/history/export/pdf${qs}`,
                                                            '_blank',
                                                        );
                                                    }}
                                                >
                                                    <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                                                        <Printer className="size-4 text-slate-800" />
                                                        Export PDF
                                                    </span>
                                                </MenuItem>
                                            </MenuGroup>
                                        </MenuPopup>
                                    </MenuRoot>
                                );
                            })()}
                        </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-7">
                        <div className="relative">
                            <Filter className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <input
                                type="date"
                                title="Filter by Day"
                                value={localFilters.business_date}
                                onChange={(e) =>
                                    setLocalFilters({ ...localFilters, business_date: e.target.value })
                                }
                                className="coffee-input w-full rounded-[6px] py-2 pl-8 pr-3 text-xs"
                            />
                        </div>
                        <div className="relative">
                            <Filter className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <input
                                type="month"
                                title="Filter by Month"
                                value={localFilters.month}
                                onChange={(e) =>
                                    setLocalFilters({ ...localFilters, month: e.target.value })
                                }
                                className="coffee-input w-full rounded-[6px] py-2 pl-8 pr-3 text-xs"
                            />
                        </div>
                        <input
                            type="text"
                            placeholder="Receipt #"
                            value={localFilters.receipt_number}
                            onChange={(e) =>
                                setLocalFilters({ ...localFilters, receipt_number: e.target.value })
                            }
                            className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                        />
                        <select
                            value={localFilters.shift_id}
                            onChange={(e) =>
                                setLocalFilters({ ...localFilters, shift_id: e.target.value })
                            }
                            className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                        >
                            <option value="">All Shifts</option>
                            {shifts.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.business_date} — {s.shift_label}
                                    {s.is_revised ? ' [Revised]' : ''}
                                </option>
                            ))}
                        </select>
                        <select
                            value={localFilters.cashier_id}
                            onChange={(e) =>
                                setLocalFilters({ ...localFilters, cashier_id: e.target.value })
                            }
                            className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                        >
                            <option value="">All Cashiers</option>
                            {cashiers.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={localFilters.payment_account_id}
                            onChange={(e) =>
                                setLocalFilters({
                                    ...localFilters,
                                    payment_account_id: e.target.value,
                                })
                            }
                            className="coffee-input rounded-[6px] px-3 py-2 text-xs"
                        >
                            <option value="">All Payments</option>
                            {paymentAccounts.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="mt-3 flex gap-2">
                        <Button variant="prominent" tint={theme.primaryHex} size="small" onClick={applyFilters}>
                            <span className="inline-flex items-center gap-1.5">
                                <Search className="size-3.5" />
                                Apply Filters
                            </span>
                        </Button>
                        <Button variant="glass" size="small" onClick={resetFilters}>
                            Reset
                        </Button>
                    </div>
                </div>

                {/* Daily Sales Files List */}
                <div className="coffee-card rounded-[10px] p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="dc-h text-xl text-foreground">Daily Sales Files</h3>
                            <p className="text-xs text-muted-foreground">
                                Each day’s POS sales are grouped into a daily file. Click <strong>View</strong> to open the full daily report or expand to inspect individual receipts.
                            </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                            {dailyFiles.length} daily file{dailyFiles.length === 1 ? '' : 's'}
                        </span>
                    </div>

                    <div className="space-y-3">
                        {dailyFiles.length === 0 ? (
                            <div className="py-10 text-center text-sm text-muted-foreground">
                                No daily sales files match your current filters.
                            </div>
                        ) : (
                            dailyFiles.map((file) => {
                                const isExpanded = expandedDates.includes(file.date);
                                return (
                                    <div
                                        key={file.date}
                                        className="overflow-hidden rounded-[12px] border border-border bg-white/65"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                                            <button
                                                type="button"
                                                onClick={() => toggleDateExpand(file.date)}
                                                className="flex items-center gap-3 text-left"
                                            >
                                                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-900/5 text-primary">
                                                    <FolderOpen className="size-5" />
                                                </div>
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">
                                                        <span>Daily Sales — {file.formatted_date}</span>
                                                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                                            {file.sale_count} order
                                                            {file.sale_count === 1 ? '' : 's'} ·{' '}
                                                            {file.items_count} item
                                                            {file.items_count === 1 ? '' : 's'}
                                                        </span>
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-muted-foreground">
                                                        File Date: {file.date} · Cost of Goods Sale:{' '}
                                                        {fmtMoney(file.total_cogs, sym)} · Gross Profit:{' '}
                                                        <span className="font-semibold text-emerald-700">
                                                            {fmtMoney(file.gross_profit, sym)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </button>

                                            <div className="flex flex-wrap items-center gap-2">
                                                <div className="mr-2 text-right">
                                                    <div className="dc-num text-base font-bold text-foreground">
                                                        {fmtMoney(file.net_sales, sym)}
                                                    </div>
                                                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                                                        Net Sales
                                                    </div>
                                                </div>

                                                <Button
                                                    variant="prominent"
                                                    tint={theme.primaryHex}
                                                    size="small"
                                                    onClick={() =>
                                                        router.visit(
                                                            `/sales/overview?view=day&date=${file.date}`,
                                                        )
                                                    }
                                                >
                                                    <span className="inline-flex items-center gap-1.5 text-xs">
                                                        <Eye className="size-3.5" />
                                                        View
                                                    </span>
                                                </Button>

                                                <Button
                                                    variant="glass"
                                                    size="small"
                                                    onClick={() =>
                                                        router.visit(
                                                            `/cash-flow?from_date=${file.date}&to_date=${file.date}`,
                                                        )
                                                    }
                                                >
                                                    <span className="inline-flex items-center gap-1.5 text-xs">
                                                        <Wallet className="size-3.5 text-primary" />
                                                        View Cash Flow
                                                    </span>
                                                </Button>

                                                {isOwner && (
                                                    <Button
                                                        variant="glass"
                                                        size="small"
                                                        onClick={() => setDeleteFile(file)}
                                                    >
                                                        <span className="inline-flex items-center gap-1 text-xs text-destructive">
                                                            <Trash2 className="size-3.5" />
                                                            Delete
                                                        </span>
                                                    </Button>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => toggleDateExpand(file.date)}
                                                    aria-label="Toggle orders list"
                                                    className="flex size-8 items-center justify-center rounded-lg border border-border bg-white/80 text-muted-foreground hover:text-foreground"
                                                >
                                                    {isExpanded ? (
                                                        <ChevronDown className="size-4" />
                                                    ) : (
                                                        <ChevronRight className="size-4" />
                                                    )}
                                                </button>
                                            </div>
                                        </div>

                                        {isExpanded && (
                                            <div className="space-y-2.5 border-t border-border/70 bg-background/45 p-3.5">
                                                {file.sales.map((sale) => (
                                                    <div
                                                        key={sale.id}
                                                        className="rounded-[8px] border border-border bg-white/80 p-3.5"
                                                    >
                                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                                            <div>
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="dc-num text-xs font-bold text-primary">
                                                                        {sale.receipt_number}
                                                                    </span>
                                                                    {sale.status !== 'completed' && (
                                                                        <span className="dc-pill dc-pill-danger">
                                                                            {sale.status}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="mt-1 text-[11px] text-muted-foreground">
                                                                    Cashier: {sale.cashier?.name ?? '—'} ·{' '}
                                                                    {sale.items
                                                                        .map(
                                                                            (it) =>
                                                                                `${it.quantity}× ${it.product_name_snapshot} (${it.size_name_snapshot})`,
                                                                        )
                                                                        .join(', ')}
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center gap-3">
                                                                <div className="text-right">
                                                                    <div className="dc-num text-sm font-bold text-primary">
                                                                        {fmtMoney(sale.total_collected, sym)}
                                                                    </div>
                                                                    <div className="text-[10px] text-muted-foreground">
                                                                        {sale.payments
                                                                            .map(
                                                                                (p) =>
                                                                                    `${p.payment_account?.name}: ${fmtMoney(p.amount, sym)}`,
                                                                            )
                                                                            .join(' · ')}
                                                                    </div>
                                                                </div>

                                                                {isOwner && sale.status === 'completed' && sale.refunds.length === 0 && (
                                                                    <Button variant="glass" size="small" onClick={() => {
                                                                        voidForm.reset();
                                                                        voidForm.clearErrors();
                                                                        setVoidSale(sale);
                                                                    }}>Void</Button>
                                                                )}
                                                                {isOwner && ['completed', 'partially_refunded'].includes(sale.status) && (
                                                                    <Button
                                                                        variant="glass"
                                                                        size="small"
                                                                        onClick={() => {
                                                                            setRefundSale(sale);
                                                                            const refunded = sale.refunds.reduce(
                                                                                (s, r) => s + r.amount,
                                                                                0,
                                                                            );
                                                                            setRefundAmount(
                                                                                String(
                                                                                    Math.max(
                                                                                        0,
                                                                                        sale.total_collected -
                                                                                            refunded,
                                                                                    ),
                                                                                ),
                                                                            );
                                                                        }}
                                                                    >
                                                                        <span className="inline-flex items-center gap-1 text-xs text-foreground">
                                                                            <RotateCcw className="size-3.5" />
                                                                            Refund
                                                                        </span>
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

            </div>

            <Dialog.Root open={Boolean(voidSale)} onOpenChange={open => {
                if (!open && !voidForm.processing) setVoidSale(null);
            }}>
                <Dialog.Popup className="w-full max-w-md">
                    <Dialog.Title>Void sale {voidSale?.receipt_number}?</Dialog.Title>
                    <Dialog.Description>
                        Use this for an order entered by mistake. Voiding removes {fmtMoney(voidSale?.total_collected ?? 0, sym)} from the original day’s collections and returns all deducted stock to inventory. For an order that was prepared or paid and returned, use Refund.
                    </Dialog.Description>
                    <form className="mt-4 space-y-4" onSubmit={e => {
                        e.preventDefault();
                        if (voidSale && !voidForm.processing) voidForm.post(`/sales/${voidSale.id}/void`, {
                            preserveScroll: true, onSuccess: () => setVoidSale(null),
                        });
                    }}>
                        <label className="block text-xs font-semibold">Reason for voiding
                            <input className="coffee-input mt-1 w-full rounded-xl px-3 py-2" required minLength={3} maxLength={255}
                                value={voidForm.data.reason} onChange={e => voidForm.setData('reason', e.target.value)}
                                placeholder="e.g. Entered the same order twice" />
                        </label>
                        {voidForm.errors.reason && <p role="alert" className="text-sm text-destructive">{voidForm.errors.reason}</p>}
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="glass" disabled={voidForm.processing} onClick={() => setVoidSale(null)}>Cancel</Button>
                            <Button type="submit" variant="prominent" tint="#dc2626" disabled={voidForm.processing || voidForm.data.reason.trim().length < 3}>Confirm Void</Button>
                        </div>
                    </form>
                </Dialog.Popup>
            </Dialog.Root>

            {/* Refund Modal */}
            {refundSale && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#15163F]/45 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-[10px] border border-border bg-card p-6 shadow-2xl">
                        <h3 className="dc-h text-2xl text-foreground">
                            Refund Sale {refundSale.receipt_number}
                        </h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Original sale stays intact with an audit trail entry.
                        </p>

                        <div className="mt-4 space-y-3">
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Refund Amount ({sym})
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={refundAmount}
                                    onChange={(e) => setRefundAmount(e.target.value)}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Refund From Account
                                </label>
                                <select
                                    value={refundAccountId}
                                    onChange={(e) => setRefundAccountId(Number(e.target.value))}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-sm"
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
                                    Reason (Required)
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Wrong drink order"
                                    value={refundReason}
                                    onChange={(e) => setRefundReason(e.target.value)}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-sm"
                                />
                            </div>
                            <div className="flex items-center justify-between gap-3 rounded-[10px] border border-dc-band-line/70 bg-dc-band/45 p-3">
                                <div>
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-dc-band-fg">
                                        <AlertTriangle className="size-3.5 text-destructive" />
                                        Was stock actually recovered?
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-dc-band-muted">
                                        Leave OFF for prepared drinks (milk & beans are already used).
                                    </p>
                                </div>
                                <Switch
                                    checked={stockRecovered}
                                    onCheckedChange={setStockRecovered}
                                    aria-label="Stock recovered"
                                />
                            </div>
                        </div>

                        <div className="mt-5 flex justify-end gap-2">
                            <Button variant="glass" size="regular" onClick={() => setRefundSale(null)}>
                                Cancel
                            </Button>
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="regular"
                                disabled={!refundReason.trim() || Number(refundAmount) <= 0}
                                onClick={submitRefund}
                            >
                                Confirm Refund
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}
            {/* Delete Daily Sales File Warning Dialog */}
            <Dialog.Root
                open={Boolean(deleteFile)}
                onOpenChange={(open) => {
                    if (!open) setDeleteFile(null);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-md">
                    <div className="flex items-start gap-3 pr-6">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                            <AlertTriangle className="size-5" />
                        </div>
                        <div>
                            <Dialog.Title className="!m-0 text-base font-bold text-foreground">
                                Delete Daily Sales File?
                            </Dialog.Title>
                            <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                                This will move all{' '}
                                <strong>{deleteFile?.sales.length} sale(s)</strong> from{' '}
                                <strong>{deleteFile?.formatted_date}</strong> (Net Sales:{' '}
                                {fmtMoney(deleteFile?.net_sales ?? 0, sym)}) to the{' '}
                                <strong>Recycle Bin</strong>. You can restore them anytime from{' '}
                                <strong>Recycle</strong> in the sidebar.
                            </Dialog.Description>
                        </div>
                    </div>
                    <div className="mt-4">
                        <label className="text-xs font-semibold text-foreground">
                            Reason (Optional)
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Duplicate or wrong test entries"
                            value={deleteReason}
                            onChange={(e) => setDeleteReason(e.target.value)}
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
                            disabled={deleting}
                            onClick={handleDeleteFile}
                        >
                            {deleting ? 'Deleting…' : 'Delete to Recycle'}
                        </Button>
                    </div>
                </Dialog.Popup>
            </Dialog.Root>
        </AppLayout>
    );
}
