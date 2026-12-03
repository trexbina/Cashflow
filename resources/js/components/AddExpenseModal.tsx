import { router, usePage } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, HelpCircle, Receipt, X } from 'lucide-react';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import { type FormEvent, useEffect, useState } from 'react';
import type { SharedProps } from '@/Layouts/AppLayout';
import { fmtMoney } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

interface CategoryOption {
    id: number;
    name: string;
}

interface AccountOption {
    id: number;
    name: string;
    type: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    categories: CategoryOption[];
    paymentAccounts: AccountOption[];
    defaultDate: string;
    defaultShiftId?: number | null;
}

const inputClass =
    'w-full rounded-[6px] border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/70 transition focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none';

export function AddExpenseModal({
    open,
    onClose,
    categories,
    paymentAccounts,
    defaultDate,
    defaultShiftId = null,
}: Props) {
    const { shopSettings, activeShift } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;

    const [selectedCategoryName, setSelectedCategoryName] = useState<string>(
        categories[0]?.name ?? 'Rent',
    );
    const [isCustomCategory, setIsCustomCategory] = useState<boolean>(categories.length === 0);
    const [customCategoryName, setCustomCategoryName] = useState<string>('');
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [amountBasis, setAmountBasis] = useState<'daily' | 'total'>('daily');
    const [amount, setAmount] = useState<string>('');
    const [dateIncurred, setDateIncurred] = useState<string>(
        activeShift?.business_date ?? defaultDate,
    );
    const [paymentStatus, setPaymentStatus] = useState<'paid' | 'unpaid'>('paid');
    const [paymentAccountId, setPaymentAccountId] = useState<number>(paymentAccounts[0]?.id ?? 1);
    const [dueDate, setDueDate] = useState<string>(defaultDate);
    const [title, setTitle] = useState<string>('');
    const [receiptRef, setReceiptRef] = useState<string>('');

    // Multi-day coverage (One Day, Spread Calendar Days, or Selected Days)
    const [allocationMode, setAllocationMode] = useState<
        'single_day' | 'calendar_days' | 'selected_days'
    >('single_day');
    const [coverageStart, setCoverageStart] = useState<string>(defaultDate);
    const [coverageEnd, setCoverageEnd] = useState<string>(defaultDate);
    const [selectedDates, setSelectedDates] = useState<string[]>([defaultDate]);
    const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
        const d = new Date(defaultDate);
        return Number.isNaN(d.getTime()) ? new Date() : new Date(d.getFullYear(), d.getMonth(), 1);
    });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !saving) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, saving, onClose]);

    if (!open) return null;

    const selectedCategory =
        categories.find((c) => c.name === selectedCategoryName) ?? categories[0];

    const dayCount = (() => {
        if (allocationMode === 'single_day') return 1;
        if (allocationMode === 'selected_days') return selectedDates.length;
        const s = new Date(coverageStart);
        const e = new Date(coverageEnd);
        if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
        return Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
    })();

    const toggleDate = (iso: string) => {
        setSelectedDates((prev) =>
            prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort(),
        );
    };

    const totalAmount = amountBasis === 'daily' ? Math.round(Number(amount) * 100) * dayCount / 100 : Number(amount);
    const dailySharePreview =
        Number(amount) > 0 && dayCount > 0 && allocationMode !== 'single_day' ? totalAmount / dayCount : null;

    const canSubmit =
        Number(amount) > 0 &&
        dayCount > 0 && !saving &&
        (isCustomCategory ? customCategoryName.trim().length > 0 : Boolean(selectedCategory));

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;

        setSaving(true);
        setSubmitError(null);
        router.post(
            '/expenses',
            {
                expense_category_id: isCustomCategory ? null : selectedCategory?.id,
                custom_category_name: isCustomCategory ? customCategoryName.trim() : null,
                title:
                    title.trim() ||
                    (isCustomCategory
                        ? customCategoryName.trim()
                        : (selectedCategory?.name ?? 'Operating Expense')),
                amount: totalAmount,
                date_incurred: dateIncurred,
                coverage_start_date:
                    allocationMode === 'single_day'
                        ? dateIncurred
                        : allocationMode === 'selected_days'
                          ? (selectedDates[0] ?? dateIncurred)
                          : coverageStart,
                coverage_end_date:
                    allocationMode === 'single_day'
                        ? dateIncurred
                        : allocationMode === 'selected_days'
                          ? (selectedDates[selectedDates.length - 1] ?? dateIncurred)
                          : coverageEnd,
                allocation_mode: allocationMode,
                selected_dates: allocationMode === 'selected_days' ? selectedDates : null,
                shift_id: defaultShiftId ?? activeShift?.id ?? null,
                payment_status: paymentStatus,
                date_paid: paymentStatus === 'paid' ? dateIncurred : null,
                due_date: paymentStatus === 'unpaid' ? dueDate : null,
                payment_account_id: paymentStatus === 'paid' ? paymentAccountId : null,
                receipt_ref: receiptRef.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setAmount('');
                    setTitle('');
                    setReceiptRef('');
                    setCustomCategoryName('');
                    setIsCustomCategory(false);
                    setAllocationMode('single_day');
                    setSubmitError(null);
                    onClose();
                },
                onError: (errors) => {
                    const firstMsg = Object.values(errors)[0];
                    setSubmitError(typeof firstMsg === 'string' ? firstMsg : 'Could not save expense. Please check all fields.');
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <ModalPortal>
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#15163F]/45 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-expense-modal-title"
            onClick={(e) => {
                if (e.target === e.currentTarget && !saving) onClose();
            }}
        >
            <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[16px] border border-border bg-card shadow-2xl [&_input]:text-base [&_label]:text-sm [&_select]:text-base [&_textarea]:text-base">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-border px-6 py-4">
                    <div className="flex items-center gap-3">
                        <div className="dc-icon shrink-0">
                            <Receipt className="size-4" />
                        </div>
                        <div>
                            <h2
                                id="add-expense-modal-title"
                                className="dc-h text-2xl leading-tight text-foreground"
                            >
                                Add Operating Expense
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                {activeShift
                                    ? `Attached to ${activeShift.shift_label} (${activeShift.business_date})`
                                    : `Business date: ${dateIncurred}`}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        aria-label="Close modal"
                        className="rounded-[6px] p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                        {submitError && (
                            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
                                {submitError}
                            </div>
                        )}
                        {/* Category */}
                        <div>
                            <div className="mb-1.5 flex items-center justify-between">
                                <label className="text-xs font-medium text-foreground">
                                    Category
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setIsCustomCategory((prev) => !prev)}
                                    className="text-xs font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
                                >
                                    {isCustomCategory ? 'Choose existing' : '+ Custom expense'}
                                </button>
                            </div>

                            {isCustomCategory ? (
                                <input
                                    type="text"
                                    placeholder="e.g. Ice Delivery, Equipment"
                                    value={customCategoryName}
                                    onChange={(e) => setCustomCategoryName(e.target.value)}
                                    className={inputClass}
                                    autoFocus
                                />
                            ) : (
                                <select
                                    value={selectedCategoryName}
                                    onChange={(e) => setSelectedCategoryName(e.target.value)}
                                    className={inputClass}
                                >
                                    {categories.map((cat) => (
                                        <option key={cat.id} value={cat.name}>
                                            {cat.name}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>

                        {/* Amount & Expense Date */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-foreground">
                                    {allocationMode === 'single_day' ? 'Amount' : amountBasis === 'daily' ? 'Daily rate' : 'Total bill'} ({sym})
                                </label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    placeholder="0.00"
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    className={`${inputClass} dc-num`}
                                    required
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-foreground">
                                    Expense Date
                                </label>
                                <input
                                    type="date"
                                    value={dateIncurred}
                                    onChange={(e) => {
                                        setDateIncurred(e.target.value);
                                        if (allocationMode === 'single_day') {
                                            setCoverageStart(e.target.value);
                                            setCoverageEnd(e.target.value);
                                        }
                                    }}
                                    className={inputClass}
                                    required
                                />
                            </div>
                        </div>

                        {/* Payment Status */}
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-foreground">
                                Payment Status
                            </label>
                            <div className="grid grid-cols-2 gap-1 rounded-[6px] bg-muted p-1">
                                {(
                                    [
                                        { value: 'paid', label: 'Paid Now' },
                                        { value: 'unpaid', label: 'Unpaid (Owed)' },
                                    ] as const
                                ).map((opt) => {
                                    const active = paymentStatus === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setPaymentStatus(opt.value)}
                                            className={`rounded-[4px] px-3 py-1.5 text-xs font-medium transition ${
                                                active
                                                    ? 'bg-card text-primary shadow-xs'
                                                    : 'text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Account if Paid, or Due Date if Unpaid */}
                        {paymentStatus === 'paid' ? (
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-foreground">
                                    Paid From Account
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    {paymentAccounts.map((acc) => {
                                        const active = paymentAccountId === acc.id;
                                        return (
                                            <button
                                                key={acc.id}
                                                type="button"
                                                onClick={() => setPaymentAccountId(acc.id)}
                                                className={`rounded-[6px] border px-3 py-2 text-xs font-medium transition ${
                                                    active
                                                        ? 'border-primary bg-primary text-primary-foreground'
                                                        : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-dc-highlight/50'
                                                }`}
                                            >
                                                {acc.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : (
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-foreground">
                                    Due Date{' '}
                                    <span className="font-normal text-muted-foreground">
                                        (Optional)
                                    </span>
                                </label>
                                <input
                                    type="date"
                                    value={dueDate}
                                    onChange={(e) => setDueDate(e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        )}

                        {/* Coverage Period */}
                        <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label className="text-xs font-medium text-foreground">
                                    Coverage Period
                                </label>
                                <div className="group relative inline-flex items-center">
                                    <button
                                        type="button"
                                        aria-label="How expense period works"
                                        className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                                    >
                                        <HelpCircle className="size-3.5 text-primary" />
                                        <span>How it divides</span>
                                    </button>
                                    <div className="pointer-events-none absolute right-0 bottom-full z-50 mb-2 hidden w-72 rounded-[10px] border border-border bg-foreground p-3 text-[11px] leading-relaxed text-background shadow-lg group-hover:block group-focus-within:block">
                                        <p className="font-semibold text-white">
                                            {allocationMode === 'single_day'
                                                ? 'One Day (Full amount on 1 date)'
                                                : allocationMode === 'calendar_days'
                                                  ? 'Spread across calendar days'
                                                  : 'Selected dates only'}
                                        </p>
                                        <p className="mt-1 text-white/80">
                                            {allocationMode === 'single_day'
                                                ? 'Enter the full cost for this single day. All of it is deducted from that day’s operating profit.'
                                                : allocationMode === 'calendar_days'
                                                  ? 'Daily rate multiplies by every calendar day in the range. Total bill spreads one amount across the range.'
                                                  : 'Pick the dates this cost applies to. Use Daily rate to charge each selected day, or Total bill to share one amount.'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-1 rounded-[6px] bg-muted p-1">
                                {(
                                    [
                                        { value: 'single_day', label: 'One Day' },
                                        { value: 'calendar_days', label: 'Spread Days' },
                                        { value: 'selected_days', label: 'Selected Days' },
                                    ] as const
                                ).map((opt) => {
                                    const active = allocationMode === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setAllocationMode(opt.value)}
                                            className={`rounded-[4px] px-2 py-1.5 text-xs font-medium transition ${
                                                active
                                                    ? 'bg-card text-primary shadow-xs'
                                                    : 'text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>

                            {allocationMode === 'single_day' && (
                                <p className="mt-2 rounded-[6px] border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
                                    Full amount (
                                    <span className="dc-num font-semibold text-primary">
                                        {amount ? fmtMoney(Number(amount), sym) : `${sym}0.00`}
                                    </span>
                                    ) will be charged to{' '}
                                    <span className="font-semibold text-foreground">
                                        {dateIncurred}
                                    </span>
                                    .
                                </p>
                            )}

                            {allocationMode !== 'single_day' && <SegmentedControl aria-label="Amount basis" value={amountBasis} options={[{ value: 'daily', label: 'Daily rate × days' }, { value: 'total', label: 'Divide total bill' }]} onValueChange={v => setAmountBasis(v as 'daily' | 'total')} />}
                            {allocationMode === 'calendar_days' && (
                                <div className="mt-2.5 grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1 block text-xs text-muted-foreground">
                                            Period Start
                                        </label>
                                        <input
                                            type="date"
                                            value={coverageStart}
                                            onChange={(e) => setCoverageStart(e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-muted-foreground">
                                            Period End
                                        </label>
                                        <input
                                            type="date"
                                            value={coverageEnd}
                                            onChange={(e) => setCoverageEnd(e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                </div>
                            )}

                            {allocationMode === 'selected_days' && (
                                <div className="mt-2.5 rounded-[10px] border border-border bg-card p-3">
                                    <div className="mb-2 flex items-center justify-between">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCalendarMonth(
                                                    (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1),
                                                )
                                            }
                                            className="flex size-7 items-center justify-center rounded-[6px] border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                                        >
                                            <ChevronLeft className="size-4" />
                                        </button>
                                        <span className="text-xs font-semibold text-foreground">
                                            {calendarMonth.toLocaleString('en-US', {
                                                month: 'long',
                                                year: 'numeric',
                                            })}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCalendarMonth(
                                                    (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1),
                                                )
                                            }
                                            className="flex size-7 items-center justify-center rounded-[6px] border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                                        >
                                            <ChevronRight className="size-4" />
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
                                        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                                            <div key={d}>{d}</div>
                                        ))}
                                    </div>

                                    <div className="mt-1 grid grid-cols-7 gap-1">
                                        {(() => {
                                            const year = calendarMonth.getFullYear();
                                            const month = calendarMonth.getMonth();
                                            const firstDay = new Date(year, month, 1).getDay();
                                            const daysInMonth = new Date(year, month + 1, 0).getDate();
                                            const cells = [];
                                            for (let i = 0; i < firstDay; i++) {
                                                cells.push(<div key={`empty-${i}`} />);
                                            }
                                            for (let day = 1; day <= daysInMonth; day++) {
                                                const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                                const active = selectedDates.includes(iso);
                                                cells.push(
                                                    <button
                                                        key={iso}
                                                        type="button"
                                                        onClick={() => toggleDate(iso)}
                                                        className={`h-7 rounded-[6px] text-xs font-medium transition ${
                                                            active
                                                                ? 'bg-primary text-primary-foreground'
                                                                : 'text-foreground hover:bg-dc-highlight'
                                                        }`}
                                                    >
                                                        {day}
                                                    </button>,
                                                );
                                            }
                                            return cells;
                                        })()}
                                    </div>

                                    <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2 text-xs text-muted-foreground">
                                        <span>{selectedDates.length} day(s) selected</span>
                                        {selectedDates.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedDates([])}
                                                className="font-medium text-destructive hover:underline"
                                            >
                                                Clear dates
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}

                            {dailySharePreview !== null && (
                                <p className="mt-2 rounded-[6px] border border-primary/20 bg-dc-highlight/70 px-3 py-2 text-xs text-foreground">
                                    Divided share:{' '}
                                    <strong className="dc-num text-primary">
                                        {fmtMoney(dailySharePreview, sym)} / day
                                    </strong>{' '}
                                    across {dayCount}{' '}
                                    {allocationMode === 'selected_days' ? 'selected' : 'calendar'} days (totals{' '}
                                    <span className="dc-num font-medium">
                                        {fmtMoney(totalAmount, sym)}
                                    </span>
                                    ).
                                </p>
                            )}
                        </div>

                        {/* Optional Description & Receipt */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-foreground">
                                    Description{' '}
                                    <span className="font-normal text-muted-foreground">
                                        (Optional)
                                    </span>
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Shift barista wages"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-foreground">
                                    Receipt Ref{' '}
                                    <span className="font-normal text-muted-foreground">
                                        (Optional)
                                    </span>
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. OR #4821"
                                    value={receiptRef}
                                    onChange={(e) => setReceiptRef(e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2 border-t border-border bg-background px-6 py-3.5">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={saving}
                            className="rounded-[6px] border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={!canSubmit}
                            className="rounded-[6px] bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {saving ? 'Saving…' : 'Save Expense'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
        </ModalPortal>
    );
}
