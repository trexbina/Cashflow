import { Head, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Calendar,
    CheckCircle2,
    Copy,
    Edit3,
    Package,
    Plus,
    Receipt,
    Sparkles,
    Target,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { Dialog } from '@/components/liquikit/dialog';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';

interface BudgetItemRow {
    id: number;
    month: string;
    budget_type: 'expense_category' | 'inventory_restock' | 'custom';
    expense_category_id: number | null;
    category_name: string | null;
    name: string;
    amount: number;
    spent: number;
    remaining: number;
    percent_used: number;
    tx_count: number;
    status: 'on_track' | 'near_limit' | 'over_budget';
    notes: string;
}

interface UnbudgetedRow {
    expense_category_id: number | null;
    name: string;
    spent: number;
    tx_count: number;
}

interface Props {
    budget: {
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
        items: BudgetItemRow[];
        unbudgeted: UnbudgetedRow[];
        total_unbudgeted_spent: number;
    };
    expenseCategories: Array<{ id: number; name: string }>;
    previousMonth: {
        month: string;
        label: string;
        count: number;
    };
}

const MONEY_PRESETS = [1000, 3000, 5000, 10000, 15000, 20000];

export default function BudgetsIndex({ budget, expenseCategories, previousMonth }: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const theme = resolveTheme(shopSettings.ui_theme);
    const isOwner = auth.user?.is_owner ?? false;

    const [modalOpen, setModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<BudgetItemRow | null>(null);
    const [budgetType, setBudgetType] = useState<'expense_category' | 'inventory_restock' | 'custom'>(
        'expense_category',
    );
    const [categoryId, setCategoryId] = useState<string>(
        expenseCategories[0] ? String(expenseCategories[0].id) : '',
    );
    const [name, setName] = useState('');
    const [amount, setAmount] = useState('5000');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<BudgetItemRow | null>(null);

    const handleMonthChange = (nextMonth: string) => {
        if (!nextMonth) return;
        router.get('/budgets', { month: nextMonth }, { preserveState: true, preserveScroll: true });
    };

    const openAddModal = (preset?: {
        type?: 'expense_category' | 'inventory_restock' | 'custom';
        expenseCategoryId?: number | null;
        name?: string;
        amount?: number;
    }) => {
        setEditingItem(null);
        const type = preset?.type ?? (expenseCategories.length > 0 ? 'expense_category' : 'inventory_restock');
        setBudgetType(type);
        setCategoryId(
            preset?.expenseCategoryId
                ? String(preset.expenseCategoryId)
                : expenseCategories[0]
                  ? String(expenseCategories[0].id)
                  : '',
        );
        setName(preset?.name ?? '');
        setAmount(String(preset?.amount ? Math.ceil(preset.amount / 500) * 500 : 5000));
        setNotes('');
        setModalOpen(true);
    };

    const openEditModal = (item: BudgetItemRow) => {
        setEditingItem(item);
        setBudgetType(item.budget_type);
        setCategoryId(item.expense_category_id ? String(item.expense_category_id) : '');
        setName(item.name);
        setAmount(String(item.amount));
        setNotes(item.notes || '');
        setModalOpen(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);

        if (editingItem) {
            router.patch(
                `/budgets/${editingItem.id}`,
                {
                    name: name.trim() || editingItem.name,
                    amount: Number(amount),
                    notes: notes.trim() || null,
                },
                {
                    preserveScroll: true,
                    onSuccess: () => setModalOpen(false),
                    onFinish: () => setSaving(false),
                },
            );
        } else {
            router.post(
                '/budgets',
                {
                    month: budget.month,
                    budget_type: budgetType,
                    expense_category_id:
                        budgetType === 'expense_category' && categoryId ? Number(categoryId) : null,
                    name: name.trim() || null,
                    amount: Number(amount),
                    notes: notes.trim() || null,
                },
                {
                    preserveScroll: true,
                    onSuccess: () => setModalOpen(false),
                    onFinish: () => setSaving(false),
                },
            );
        }
    };

    const handleDelete = () => {
        if (!confirmDelete) return;
        router.delete(`/budgets/${confirmDelete.id}`, {
            preserveScroll: true,
            onSuccess: () => setConfirmDelete(null),
        });
    };

    const handleCopyPrevious = () => {
        router.post('/budgets/copy-previous', { month: budget.month }, { preserveScroll: true });
    };

    const statusBadge =
        budget.status === 'over_budget'
            ? { label: 'Over Budget', cls: 'bg-rose-600 text-white' }
            : budget.status === 'near_limit'
              ? { label: 'Near Limit', cls: 'bg-amber-500 text-white' }
              : budget.status === 'on_track'
                ? { label: 'On Track', cls: 'bg-emerald-600 text-white' }
                : { label: 'Not Set', cls: 'bg-slate-200 text-slate-800' };

    return (
        <AppLayout>
            <Head title={`Monthly Budgets — ${budget.month_label}`} />

            <div className="space-y-6">
                {/* 1. Header & Month Controls */}
                <div className="coffee-card rounded-[26px] p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <div className="flex flex-wrap items-center gap-3">
                                <h1 className="dc-h inline-flex items-center gap-2.5 text-3xl font-extrabold text-foreground">
                                    <Target className="size-7 text-primary" />
                                    Monthly Budgets
                                </h1>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-1.5 text-sm font-bold text-primary sm:text-base">
                                    <Calendar className="size-4" />
                                    Month: {budget.month_label}
                                </span>
                                <span
                                    className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${statusBadge.cls}`}
                                >
                                    {statusBadge.label}
                                </span>
                            </div>
                            <p className="mt-1.5 text-sm font-medium text-muted-foreground sm:text-base">
                                {budget.headline}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <input
                                type="month"
                                value={budget.month}
                                onChange={(e) => handleMonthChange(e.target.value)}
                                className="coffee-input rounded-xl px-3.5 py-2 text-sm font-bold text-foreground"
                            />
                            {isOwner && previousMonth.count > 0 && (
                                <Button variant="glass" size="regular" onClick={handleCopyPrevious}>
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground sm:text-sm">
                                        <Copy className="size-4 text-primary" />
                                        Copy {previousMonth.label}
                                    </span>
                                </Button>
                            )}
                            {isOwner && (
                                <Button
                                    variant="prominent"
                                    tint={theme.primaryHex}
                                    size="regular"
                                    onClick={() => openAddModal()}
                                >
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                                        <Plus className="size-4" />
                                        Set Budget
                                    </span>
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* 4 Big Summary Cards */}
                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-2xl border border-border bg-white/65 p-5">
                            <div className="text-sm font-semibold text-muted-foreground">
                                Total Monthly Budget
                            </div>
                            <div className="dc-num mt-1.5 text-3xl font-extrabold text-foreground">
                                {fmtMoney(budget.total_budget, sym)}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                                Across {budget.items.length} budget item{budget.items.length === 1 ? '' : 's'}
                            </div>
                        </div>

                        <div className="rounded-2xl border border-border bg-white/65 p-5">
                            <div className="text-sm font-semibold text-muted-foreground">
                                Total Spent ({budget.month_label})
                            </div>
                            <div className="dc-num mt-1.5 text-3xl font-extrabold text-primary">
                                {fmtMoney(budget.total_spent, sym)}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                                {budget.percent_used}% of planned budget used
                            </div>
                        </div>

                        <div
                            className={`rounded-2xl border p-5 ${
                                budget.total_remaining < 0
                                    ? 'border-rose-300 bg-rose-50/80'
                                    : 'border-emerald-300/70 bg-emerald-50/70'
                            }`}
                        >
                            <div className="text-sm font-semibold text-muted-foreground">
                                {budget.total_remaining < 0 ? 'Over Budget By' : 'Remaining Budget'}
                            </div>
                            <div
                                className={`dc-num mt-1.5 text-3xl font-extrabold ${
                                    budget.total_remaining < 0 ? 'text-rose-700' : 'text-emerald-700'
                                }`}
                            >
                                {fmtMoney(Math.abs(budget.total_remaining), sym)}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                                {budget.total_remaining < 0
                                    ? 'Spending exceeded monthly limit'
                                    : 'Available before reaching limit'}
                            </div>
                        </div>

                        <div className="rounded-2xl border border-border bg-white/65 p-5">
                            <div className="text-sm font-semibold text-muted-foreground">
                                What Happened
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {budget.over_budget_count > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                                        <AlertTriangle className="size-3.5" />
                                        {budget.over_budget_count} Over
                                    </span>
                                )}
                                {budget.near_limit_count > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                                        <AlertTriangle className="size-3.5" />
                                        {budget.near_limit_count} Near Limit
                                    </span>
                                )}
                                {budget.over_budget_count === 0 &&
                                    budget.near_limit_count === 0 &&
                                    budget.items.length > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                                            <CheckCircle2 className="size-3.5" />
                                            All On Track
                                        </span>
                                    )}
                            </div>
                            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                        budget.status === 'over_budget'
                                            ? 'bg-rose-600'
                                            : budget.status === 'near_limit'
                                              ? 'bg-amber-500'
                                              : 'bg-emerald-600'
                                    }`}
                                    style={{ width: `${Math.min(100, budget.percent_used)}%` }}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* 2. Budget Items Grid */}
                <div className="coffee-card rounded-[26px] p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-xl font-bold text-foreground">
                                Budget Breakdown ({budget.items.length})
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                Actual spending is automatically synced from Operating Expenses and Receive Stock.
                            </p>
                        </div>
                    </div>

                    {budget.items.length === 0 ? (
                        <div className="mt-5 rounded-2xl border border-dashed border-border py-14 text-center">
                            <Target className="mx-auto size-10 text-muted-foreground/60" />
                            <p className="mt-3 text-base font-semibold text-foreground">
                                No budgets set for {budget.month_label} yet
                            </p>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Set custom monthly limits for Rent, Utilities, Inventory Restock, or any custom category.
                            </p>
                            {isOwner && (
                                <div className="mt-4 flex flex-wrap justify-center gap-2">
                                    <Button
                                        variant="prominent"
                                        tint={theme.primaryHex}
                                        size="regular"
                                        onClick={() => openAddModal()}
                                    >
                                        <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                                            <Plus className="size-4" />
                                            Add First Budget
                                        </span>
                                    </Button>
                                    <Button
                                        variant="glass"
                                        size="regular"
                                        onClick={() =>
                                            openAddModal({
                                                type: 'inventory_restock',
                                                name: 'Inventory & Stock Restock',
                                                amount: 15000,
                                            })
                                        }
                                    >
                                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                            <Package className="size-4 text-primary" />
                                            Set Stock Restock Budget
                                        </span>
                                    </Button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                            {budget.items.map((item) => {
                                const isOver = item.status === 'over_budget';
                                const isNear = item.status === 'near_limit';
                                const barColor = isOver
                                    ? 'bg-rose-600'
                                    : isNear
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-600';

                                return (
                                    <div
                                        key={item.id}
                                        className={`rounded-2xl border p-5 transition ${
                                            isOver
                                                ? 'border-rose-300 bg-rose-50/50'
                                                : isNear
                                                  ? 'border-amber-300 bg-amber-50/40'
                                                  : 'border-border bg-white/65'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="inline-flex size-8 items-center justify-center rounded-xl bg-primary/12 text-primary">
                                                        {item.budget_type === 'inventory_restock' ? (
                                                            <Package className="size-4" />
                                                        ) : item.budget_type === 'custom' ? (
                                                            <Sparkles className="size-4" />
                                                        ) : (
                                                            <Receipt className="size-4" />
                                                        )}
                                                    </span>
                                                    <h3 className="truncate text-lg font-bold text-foreground">
                                                        {item.name}
                                                    </h3>
                                                </div>
                                                <div className="mt-1 text-xs font-medium text-muted-foreground">
                                                    {item.budget_type === 'inventory_restock'
                                                        ? `Auto-tracked from Receive Stock (${item.tx_count} receipt${item.tx_count === 1 ? '' : 's'})`
                                                        : item.budget_type === 'expense_category'
                                                          ? `Auto-tracked from Operating Expenses (${item.tx_count} entr${item.tx_count === 1 ? 'y' : 'ies'})`
                                                          : 'Custom monthly allocation'}
                                                </div>
                                            </div>

                                            <span
                                                className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                                                    isOver
                                                        ? 'bg-rose-600 text-white'
                                                        : isNear
                                                          ? 'bg-amber-500 text-white'
                                                          : 'bg-emerald-100 text-emerald-800'
                                                }`}
                                            >
                                                {item.percent_used}% used
                                            </span>
                                        </div>

                                        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                                            <div>
                                                <span className="dc-num text-2xl font-extrabold text-foreground">
                                                    {fmtMoney(item.spent, sym)}
                                                </span>
                                                <span className="ml-1.5 text-sm font-medium text-muted-foreground">
                                                    of {fmtMoney(item.amount, sym)}
                                                </span>
                                            </div>
                                            <div
                                                className={`dc-num text-sm font-bold ${
                                                    isOver
                                                        ? 'text-rose-700'
                                                        : isNear
                                                          ? 'text-amber-800'
                                                          : 'text-emerald-700'
                                                }`}
                                            >
                                                {isOver
                                                    ? `Over by ${fmtMoney(Math.abs(item.remaining), sym)}`
                                                    : `${fmtMoney(item.remaining, sym)} left`}
                                            </div>
                                        </div>

                                        <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
                                            <div
                                                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                                style={{
                                                    width: `${Math.min(100, item.percent_used)}%`,
                                                }}
                                            />
                                        </div>

                                        {item.notes && (
                                            <p className="mt-2.5 text-xs text-muted-foreground">
                                                Note: {item.notes}
                                            </p>
                                        )}

                                        {isOwner && (
                                            <div className="mt-4 flex items-center justify-end gap-2 border-t border-border/60 pt-3">
                                                <Button
                                                    variant="glass"
                                                    size="small"
                                                    onClick={() => openEditModal(item)}
                                                >
                                                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                                                        <Edit3 className="size-3.5" />
                                                        Customize Amount
                                                    </span>
                                                </Button>
                                                <Button
                                                    variant="glass"
                                                    size="small"
                                                    onClick={() => setConfirmDelete(item)}
                                                >
                                                    <span className="inline-flex items-center gap-1 text-xs text-destructive">
                                                        <Trash2 className="size-3.5" />
                                                    </span>
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* 3. Unbudgeted Spending Alert (What Happened Outside Budgets) */}
                {budget.unbudgeted.length > 0 && (
                    <div className="coffee-card rounded-[24px] border border-amber-300 bg-amber-50/60 p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="inline-flex items-center gap-2 text-lg font-bold text-amber-950">
                                    <AlertTriangle className="size-5 text-amber-600" />
                                    Unbudgeted Spending ({fmtMoney(budget.total_unbudgeted_spent, sym)})
                                </h3>
                                <p className="mt-0.5 text-sm text-amber-900/80">
                                    These expenses were recorded in {budget.month_label} without a monthly budget limit yet.
                                </p>
                            </div>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {budget.unbudgeted.map((u) => (
                                <div
                                    key={`${u.expense_category_id}-${u.name}`}
                                    className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-white/85 px-4 py-3"
                                >
                                    <div className="min-w-0">
                                        <div className="truncate text-sm font-bold text-foreground">
                                            {u.name}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {u.tx_count} expense{u.tx_count === 1 ? '' : 's'} ·{' '}
                                            <strong className="text-rose-600">
                                                {fmtMoney(u.spent, sym)}
                                            </strong>
                                        </div>
                                    </div>
                                    {isOwner && u.expense_category_id && (
                                        <Button
                                            variant="glass"
                                            size="small"
                                            onClick={() =>
                                                openAddModal({
                                                    type: 'expense_category',
                                                    expenseCategoryId: u.expense_category_id,
                                                    name: u.name,
                                                    amount: u.spent,
                                                })
                                            }
                                        >
                                            <span className="text-xs font-bold text-primary">
                                                + Set Budget
                                            </span>
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Add / Customize Budget Modal */}
            <Dialog.Root
                open={modalOpen}
                onOpenChange={(open) => {
                    if (!open && !saving) setModalOpen(false);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-xl [&_input]:text-base [&_label]:text-sm [&_select]:text-base">
                    <form onSubmit={handleSubmit}>
                        <Dialog.Title className="!m-0 text-lg font-bold text-foreground">
                            {editingItem
                                ? `Customize Budget — ${editingItem.name}`
                                : `Set Monthly Budget (${budget.month_label})`}
                        </Dialog.Title>
                        <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                            Choose a category and customize your monthly peso limit.
                        </Dialog.Description>

                        <div className="mt-4 space-y-3.5">
                            {!editingItem && (
                                <div>
                                    <label className="text-xs font-semibold text-foreground">
                                        Budget Type
                                    </label>
                                    <select
                                        value={budgetType}
                                        onChange={(e) => {
                                            const next = e.target.value as
                                                | 'expense_category'
                                                | 'inventory_restock'
                                                | 'custom';
                                            setBudgetType(next);
                                            if (next === 'inventory_restock') {
                                                setName('Inventory & Stock Restock');
                                            } else if (next === 'custom') {
                                                setName('');
                                            }
                                        }}
                                        className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs font-semibold"
                                    >
                                        <option value="expense_category">
                                            Operating Expense Category (Auto-tracked)
                                        </option>
                                        <option value="inventory_restock">
                                            Inventory & Stock Restock (Auto-tracked)
                                        </option>
                                        <option value="custom">Custom Budget Allocation</option>
                                    </select>
                                </div>
                            )}

                            {!editingItem && budgetType === 'expense_category' && (
                                <div>
                                    <label className="text-xs font-semibold text-foreground">
                                        Expense Category *
                                    </label>
                                    <select
                                        value={categoryId}
                                        onChange={(e) => setCategoryId(e.target.value)}
                                        required
                                        className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs font-semibold"
                                    >
                                        {expenseCategories.map((cat) => (
                                            <option key={cat.id} value={String(cat.id)}>
                                                {cat.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {(editingItem || budgetType !== 'expense_category') && (
                                <div>
                                    <label className="text-xs font-semibold text-foreground">
                                        Budget Label *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="e.g. Utilities, Equipment Fund"
                                        className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                    />
                                </div>
                            )}

                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    Monthly Budget Amount ({sym}) *
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="1"
                                    required
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    className="coffee-input dc-num mt-1 w-full rounded-xl px-3 py-2.5 text-base font-extrabold text-primary"
                                />
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {MONEY_PRESETS.map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setAmount(String(preset))}
                                            className="cursor-pointer rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-bold text-foreground transition hover:border-primary hover:text-primary"
                                        >
                                            {fmtMoney(preset, sym)}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    Notes (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="e.g. Electricity + water bills"
                                    className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                />
                            </div>
                        </div>

                        <div className="mt-5 flex justify-end gap-2">
                            <Dialog.Close variant="glass" size="small" disabled={saving}>
                                Cancel
                            </Dialog.Close>
                            <Button
                                type="submit"
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="small"
                                disabled={saving}
                            >
                                {saving ? 'Saving...' : editingItem ? 'Save Budget' : 'Create Budget'}
                            </Button>
                        </div>
                    </form>
                </Dialog.Popup>
            </Dialog.Root>

            {/* Confirm Delete Modal */}
            <Dialog.Root
                open={Boolean(confirmDelete)}
                onOpenChange={(open) => {
                    if (!open) setConfirmDelete(null);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-xl [&_input]:text-base [&_label]:text-sm [&_select]:text-base">
                    <div className="flex items-start gap-3 pr-6">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                            <AlertTriangle className="size-5" />
                        </div>
                        <div>
                            <Dialog.Title className="!m-0 text-base font-bold text-foreground">
                                Remove Budget?
                            </Dialog.Title>
                            <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                                Remove the <strong>{confirmDelete?.name}</strong> budget for{' '}
                                <strong>{budget.month_label}</strong>? Your recorded expenses will not be deleted.
                            </Dialog.Description>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <Dialog.Close variant="glass" size="small">
                            Cancel
                        </Dialog.Close>
                        <Button
                            variant="prominent"
                            tint="#dc2626"
                            size="small"
                            onClick={handleDelete}
                        >
                            Remove Budget
                        </Button>
                    </div>
                </Dialog.Popup>
            </Dialog.Root>
        </AppLayout>
    );
}
