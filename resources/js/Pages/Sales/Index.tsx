import { Head, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    BookOpen,
    CheckCircle2,
    Clock,
    Coffee,
    Minus,
    Plus,
    Trash2,
    TrendingUp,
    Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CoffeeArtwork } from '@/components/CoffeeArtwork';
import { Button } from '@/components/liquikit/button';
import { GlassPane } from '@/components/liquikit/glass';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney, newIdempotencyKey } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

interface ProductSize {
    id: number;
    size_name: string;
    selling_price: number;
    recipe_cost: number;
    has_missing_cost: boolean;
    image_url?: string | null;
}

function getDynamicSizeScale(sizes: ProductSize[], activeSize: ProductSize): number {
    if (sizes.length <= 1) return 1;

    const parseSizeValue = (label: string, fallbackPrice: number): number => {
        const lower = label.toLowerCase();
        const numMatch = lower.match(/(\d+(?:\.\d+)?)\s*(oz|ml|l|g|pc|pcs)?/);
        if (numMatch) {
            const val = parseFloat(numMatch[1]);
            const unit = numMatch[2];
            return unit === 'l' ? val * 1000 : val;
        }
        if (lower.includes('xs') || lower.includes('mini')) return 1;
        if (lower.includes('small') || lower === 's') return 2;
        if (lower.includes('regular') || lower.includes('medium') || lower === 'm') return 3;
        if (lower.includes('large') || lower === 'l') return 4;
        if (lower.includes('xl') || lower.includes('venti') || lower.includes('jumbo')) return 5;
        return fallbackPrice;
    };

    const ranked = [...sizes]
        .map((s) => ({ id: s.id, val: parseSizeValue(s.size_name, s.selling_price) }))
        .sort((a, b) => a.val - b.val);

    const idx = ranked.findIndex((r) => r.id === activeSize.id);
    if (idx === -1 || ranked.length <= 1) return 1;

    const ratio = idx / (ranked.length - 1); // 0 (smallest) -> 1 (largest)
    return 0.84 + ratio * 0.2; // 0.84x -> 1.04x, fits cleanly inside card
}

interface Product {
    id: number;
    name: string;
    category: string;
    color_tag: string;
    image_url?: string | null;
    sizes: ProductSize[];
}

interface Addon {
    id: number;
    name: string;
    selling_price: number;
}

interface PaymentAccount {
    id: number;
    name: string;
    code: string;
    type: string;
}

interface ShiftSummary {
    shift_id: number;
    business_date: string;
    shift_label: string;
    status: string;
    is_revised: boolean;
    sale_count: number;
    gross_sales: number;
    discounts: number;
    sales_returns: number;
    net_sales: number;
    cogs: number;
    gross_profit: number;
    operating_expenses: number;
    operating_profit: number;
    daily_profit_goal?: number;
    profit_goal_variance?: number;
    is_provisional: boolean;
    provisional_reasons: string[];
    excluded_shared_expenses: Array<{ id: number; title: string; category: string; amount: number }>;
    sales_by_payment: Array<{ account_id: number; account_name: string; amount: number }>;
    opening_float: number;
    expected_drawer_cash: number;
    actual_drawer_cash: number | null;
    cash_variance: number | null;
}

interface RecentShift {
    id: number;
    business_date: string;
    shift_label: string;
    status: string;
    is_revised: boolean;
    opening_float: number;
    expected_drawer_cash: number | null;
    actual_drawer_cash: number | null;
    cash_variance: number | null;
}

interface CartLine {
    key: string;
    product_id: number;
    product_name: string;
    product_size_id: number;
    size_name: string;
    unit_price: number;
    recipe_cost: number;
    has_missing_cost: boolean;
    quantity: number;
    line_discount: number;
    addon_ids: number[];
}

interface Props {
    products: Product[];
    addons: Addon[];
    paymentAccounts: PaymentAccount[];
    openShiftSummary: ShiftSummary | null;
    recentShifts: RecentShift[];
    today: string;
}

export default function SalesIndex({
    products,
    addons,
    paymentAccounts,
    openShiftSummary,
    recentShifts,
    today,
}: Props) {
    const { auth, shopSettings, activeShift, users } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const theme = resolveTheme(shopSettings.ui_theme);

    const [mode] = useState<'pos' | 'notebook'>('pos');
    const [selectedCategory, setSelectedCategory] = useState<string>('All');
    const [selectedSizeByProduct, setSelectedSizeByProduct] = useState<Record<number, number>>({});
    const [cart, setCart] = useState<CartLine[]>([]);
    const [orderDiscount, setOrderDiscount] = useState<number>(0);
    const [businessDate, setBusinessDate] = useState<string>(activeShift?.business_date ?? today);
    const [selectedShiftId, setSelectedShiftId] = useState<string>(
        activeShift ? String(activeShift.id) : '',
    );
    const [cashierId, setCashierId] = useState<string>(String(auth.user?.id ?? ''));
    const [notebookRef, setNotebookRef] = useState<string>('');
    const [notes, setNotes] = useState<string>('');

    const posPaymentAccounts = useMemo(() => {
        const filtered = paymentAccounts.filter(
            (a) => a.type === 'drawer' || a.type === 'ewallet',
        );
        return filtered.length > 0 ? filtered : paymentAccounts.slice(0, 2);
    }, [paymentAccounts]);

    const defaultAccountId = posPaymentAccounts[0]?.id ?? 1;
    const [splitMode, setSplitMode] = useState<boolean>(false);
    const [primaryAccountId, setPrimaryAccountId] = useState<number>(defaultAccountId);
    const [splitPayments, setSplitPayments] = useState<Array<{ payment_account_id: number; amount: string }>>([
        { payment_account_id: defaultAccountId, amount: '' },
        { payment_account_id: posPaymentAccounts[1]?.id ?? defaultAccountId, amount: '' },
    ]);

    const [idempotencyKey, setIdempotencyKey] = useState<string>(() => newIdempotencyKey());
    const [saving, setSaving] = useState<boolean>(false);
    const [duplicateMatches, setDuplicateMatches] = useState<
        Array<{ id: number; receipt_number: string; total_collected: number; notebook_reference: string | null }>
    >([]);

    const [showOpenShift, setShowOpenShift] = useState<boolean>(false);
    const [openShiftDate, setOpenShiftDate] = useState<string>(today);
    const [openShiftLabel, setOpenShiftLabel] = useState<string>('Morning Shift');
    const [openingFloat, setOpeningFloat] = useState<string>('200');

    const [showCloseShift, setShowCloseShift] = useState<boolean>(false);
    const [saveToast, setSaveToast] = useState<string | null>(null);
    const [actualCount, setActualCount] = useState<string>('');
    const [closeNotes, setCloseNotes] = useState<string>('');

    const categories = useMemo(() => {
        const set = new Set<string>(['All']);
        products.forEach((p) => set.add(p.category));
        return Array.from(set);
    }, [products]);

    const filteredProducts = useMemo(() => {
        if (selectedCategory === 'All') return products;
        return products.filter((p) => p.category === selectedCategory);
    }, [products, selectedCategory]);

    const addonMap = useMemo(() => {
        const m = new Map<number, Addon>();
        addons.forEach((a) => m.set(a.id, a));
        return m;
    }, [addons]);

    const addToCart = (product: Product, size: ProductSize) => {
        setDuplicateMatches([]);
        setCart((prev) => {
            const idx = prev.findIndex(
                (l) => l.product_size_id === size.id && l.addon_ids.length === 0,
            );
            if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
                return copy;
            }
            return [
                ...prev,
                {
                    key: `${size.id}-${Date.now()}-${Math.random()}`,
                    product_id: product.id,
                    product_name: product.name,
                    product_size_id: size.id,
                    size_name: size.size_name,
                    unit_price: size.selling_price,
                    recipe_cost: size.recipe_cost,
                    has_missing_cost: size.has_missing_cost,
                    quantity: 1,
                    line_discount: 0,
                    addon_ids: [],
                },
            ];
        });
    };

    const updateQty = (key: string, delta: number) => {
        setCart((prev) =>
            prev
                .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
                .filter((l) => l.quantity > 0),
        );
    };

    const toggleAddon = (key: string, addonId: number) => {
        setCart((prev) =>
            prev.map((l) => {
                if (l.key !== key) return l;
                const exists = l.addon_ids.includes(addonId);
                return {
                    ...l,
                    addon_ids: exists
                        ? l.addon_ids.filter((id) => id !== addonId)
                        : [...l.addon_ids, addonId],
                };
            }),
        );
    };

    const totals = useMemo(() => {
        let gross = 0;
        let lineDiscounts = 0;
        let estCogs = 0;
        let missingCost = false;

        cart.forEach((l) => {
            const addonPrice = l.addon_ids.reduce(
                (sum, id) => sum + (addonMap.get(id)?.selling_price ?? 0),
                0,
            );
            gross += (l.unit_price + addonPrice) * l.quantity;
            lineDiscounts += l.line_discount;
            estCogs += l.recipe_cost * l.quantity;
            if (l.has_missing_cost) missingCost = true;
        });

        const totalDiscount = Math.min(gross, lineDiscounts + orderDiscount);
        const netSales = Math.max(0, gross - totalDiscount);
        const tax = shopSettings.tax_enabled ? netSales * shopSettings.tax_rate : 0;
        const totalCollected = netSales + tax;

        return {
            gross: Math.round(gross * 100) / 100,
            totalDiscount: Math.round(totalDiscount * 100) / 100,
            netSales: Math.round(netSales * 100) / 100,
            tax: Math.round(tax * 100) / 100,
            totalCollected: Math.round(totalCollected * 100) / 100,
            estCogs: Math.round(estCogs * 100) / 100,
            missingCost,
        };
    }, [cart, orderDiscount, addonMap, shopSettings]);

    const submitSale = async (skipDuplicateCheck = false) => {
        if (cart.length === 0 || saving) return;

        const payments = splitMode
            ? splitPayments
                  .filter((p) => Number(p.amount) > 0)
                  .map((p) => ({
                      payment_account_id: p.payment_account_id,
                      amount: Number(p.amount),
                  }))
            : [{ payment_account_id: primaryAccountId, amount: totals.totalCollected }];

        const paidSum = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
        if (Math.abs(paidSum - totals.totalCollected) > 0.01) {
            alert(
                `Split payments (${fmtMoney(paidSum, sym)}) must equal order total (${fmtMoney(
                    totals.totalCollected,
                    sym,
                )}).`,
            );
            return;
        }

        if (!skipDuplicateCheck && mode === 'notebook') {
            try {
                const token = (
                    document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null
                )?.content;
                const res = await fetch('/sales/check-duplicate', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        ...(token ? { 'X-CSRF-TOKEN': token } : {}),
                    },
                    body: JSON.stringify({
                        business_date: businessDate,
                        total_collected: totals.totalCollected,
                        notebook_reference: notebookRef || null,
                    }),
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.matches && data.matches.length > 0) {
                        setDuplicateMatches(data.matches);
                        return;
                    }
                }
            } catch {
                // proceed
            }
        }

        setSaving(true);
        router.post(
            '/sales',
            {
                idempotency_key: idempotencyKey,
                entry_source: mode,
                business_date: businessDate,
                shift_id:
                    mode === 'pos'
                        ? activeShift && activeShift.business_date === businessDate
                            ? activeShift.id
                            : null
                        : selectedShiftId
                          ? Number(selectedShiftId)
                          : null,
                cashier_id: cashierId ? Number(cashierId) : auth.user?.id,
                notebook_reference: mode === 'notebook' ? notebookRef || null : null,
                order_discount: orderDiscount,
                notes: notes || null,
                items: cart.map((l) => ({
                    product_size_id: l.product_size_id,
                    quantity: l.quantity,
                    line_discount: l.line_discount,
                    addon_ids: l.addon_ids,
                })),
                payments,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    const savedAmount = fmtMoney(totals.totalCollected, sym);
                    setCart([]);
                    setOrderDiscount(0);
                    setNotebookRef('');
                    setNotes('');
                    setDuplicateMatches([]);
                    setSplitMode(false);
                    setIdempotencyKey(newIdempotencyKey());
                    setSaveToast(`Sale saved · ${savedAmount}`);
                    window.setTimeout(() => setSaveToast(null), 2000);
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    const handleOpenShift = () => {
        router.post(
            '/shifts/open',
            {
                business_date: openShiftDate,
                shift_label: openShiftLabel,
                opening_float: Number(openingFloat || 0),
            },
            {
                preserveScroll: true,
                onSuccess: () => setShowOpenShift(false),
            },
        );
    };

    const handleCloseShift = () => {
        if (!openShiftSummary) return;
        router.post(
            `/shifts/${openShiftSummary.shift_id}/close`,
            {
                actual_drawer_cash: Number(actualCount || 0),
                notes: closeNotes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCloseShift(false);
                    setActualCount('');
                    setCloseNotes('');
                },
            },
        );
    };

    const countedNum = actualCount === '' ? null : Number(actualCount);
    const liveVariance =
        openShiftSummary && countedNum !== null
            ? Math.round((countedNum - openShiftSummary.expected_drawer_cash) * 100) / 100
            : null;

    return (
        <AppLayout>
            <Head title="Sales Transactions" />

            {/* Header + Actions */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <GlassPane radius="capsule" variant="regular" className="inline-flex">
                    <span className="px-4 py-1.5 text-sm font-semibold text-foreground">
                        Enter Sales
                    </span>
                </GlassPane>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-2 rounded-full border border-border bg-white/75 px-3 py-1.5 backdrop-blur-md">
                        <span className="text-[11px] font-semibold text-muted-foreground">
                            Target Date:
                        </span>
                        <input
                            type="date"
                            value={businessDate}
                            onChange={(e) => setBusinessDate(e.target.value)}
                            className="bg-transparent text-xs font-semibold text-foreground focus:outline-none"
                        />
                        {businessDate !== today && (
                            <button
                                type="button"
                                onClick={() => setBusinessDate(today)}
                                className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-200"
                            >
                                Today
                            </button>
                        )}
                    </div>

                    {activeShift && (
                        <Button variant="glass" size="regular" onClick={() => setShowCloseShift(true)}>
                            <span className="inline-flex items-center gap-1.5 text-foreground">
                                <CheckCircle2 className="size-4 text-primary" />
                                Close Shift ({openShiftSummary?.shift_label})
                            </span>
                        </Button>
                    )}
                </div>
            </div>

            {/* Live Shift KPI Row */}
            {openShiftSummary && (
                <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <ShiftKpiCard
                        label="Shift Net Sales"
                        value={fmtMoney(openShiftSummary.net_sales, sym)}
                        sub={`${openShiftSummary.sale_count} orders`}
                    />
                    <ShiftKpiCard
                        label="Cost of Goods Sale"
                        value={fmtMoney(openShiftSummary.cogs, sym)}
                        sub={`Gross Profit: ${fmtMoney(openShiftSummary.gross_profit, sym)}`}
                    />
                    <ShiftKpiCard
                        label={`Operating Profit${openShiftSummary.is_provisional ? ' (Prov.)' : ''}`}
                        value={fmtMoney(openShiftSummary.operating_profit, sym)}
                        sub={`Expenses: ${fmtMoney(openShiftSummary.operating_expenses, sym)}`}
                        accent={openShiftSummary.operating_profit >= 0 ? 'primary' : 'danger'}
                    />
                    <ShiftKpiCard
                        label="Expected Drawer Cash"
                        value={fmtMoney(openShiftSummary.expected_drawer_cash, sym)}
                        sub={`Float: ${fmtMoney(openShiftSummary.opening_float, sym)}`}
                        accent="band"
                    />
                </div>
            )}

            {/* Main 2-Column POS Layout */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left: Menu Product Grid (LiquiKit GlassPane Product Cards) */}
                <div className="lg:col-span-7">
                    <div className="coffee-card rounded-[10px] p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="dc-h text-2xl text-foreground">
                                Enter Sales — Select Items
                            </h2>
                            <div className="flex flex-wrap items-center gap-2">
                                {categories.map((cat) => {
                                    const active = selectedCategory === cat;
                                    return (
                                        <button
                                            key={cat}
                                            type="button"
                                            onClick={() => setSelectedCategory(cat)}
                                            className="cursor-pointer bg-transparent p-0"
                                        >
                                            <GlassPane
                                                radius="capsule"
                                                variant={active ? 'regular' : 'clear'}
                                                tint={active ? theme.primaryHex : undefined}
                                                tintOpacity={active ? 0.88 : undefined}
                                            >
                                                <span
                                                    className={`block px-4 py-1.5 text-xs font-semibold ${
                                                        active ? 'text-white' : 'text-foreground/80'
                                                    }`}
                                                >
                                                    {cat}
                                                </span>
                                            </GlassPane>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {filteredProducts.map((product) => {
                                const activeSizeId =
                                    selectedSizeByProduct[product.id] ?? product.sizes[0]?.id;
                                const activeSize =
                                    product.sizes.find((s) => s.id === activeSizeId) ??
                                    product.sizes[0];
                                if (!activeSize) return null;

                                const cartLine = cart.find(
                                    (l) =>
                                        l.product_size_id === activeSize.id &&
                                        l.addon_ids.length === 0,
                                );
                                const qtyInCart = cartLine?.quantity ?? 0;

                                return (
                                    <GlassPane
                                        key={product.id}
                                        radius={14}
                                        variant="regular"
                                        tint={theme.glassSurfaceTint}
                                        tintOpacity={0.68}
                                        className="flex flex-col justify-between p-4 shadow-[0_12px_28px_-14px_rgba(21,22,63,0.14)]"
                                    >
                                        <div>
                                            {/* Dynamic Product & Size Image Stage */}
                                            {(() => {
                                                const activeImageUrl =
                                                    activeSize.image_url || product.image_url;
                                                const sizeScale = getDynamicSizeScale(
                                                    product.sizes,
                                                    activeSize,
                                                );
                                                return (
                                                    <div className="relative mb-2 flex h-36 w-full items-center justify-center overflow-hidden rounded-[12px] border border-border/50 bg-gradient-to-b from-muted/20 to-muted/40 p-2">
                                                        <div
                                                            className="flex h-full w-full items-center justify-center transition-transform duration-300 ease-out"
                                                            style={{ transform: `scale(${sizeScale})` }}
                                                        >
                                                            {activeImageUrl ? (
                                                                <img
                                                                    src={activeImageUrl}
                                                                    alt={`${product.name} (${activeSize.size_name})`}
                                                                    className="h-full w-full object-contain drop-shadow-xs"
                                                                />
                                                            ) : (
                                                                <CoffeeArtwork
                                                                    name={product.name}
                                                                    category={product.category}
                                                                />
                                                            )}
                                                        </div>
                                                        <span className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                                                            {activeSize.size_name}
                                                        </span>
                                                    </div>
                                                );
                                            })()}

                                            {/* Title + Size Pills */}
                                            <div className="mt-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <h3 className="truncate text-base font-semibold text-foreground">
                                                        {product.name}
                                                    </h3>
                                                </div>

                                                {product.sizes.length > 1 ? (
                                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                                        {product.sizes.map((s) => {
                                                            const isSelected =
                                                                s.id === activeSize.id;
                                                            return (
                                                                <button
                                                                    key={s.id}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setSelectedSizeByProduct(
                                                                            (prev) => ({
                                                                                ...prev,
                                                                                [product.id]: s.id,
                                                                            }),
                                                                        )
                                                                    }
                                                                    className="cursor-pointer bg-transparent p-0"
                                                                >
                                                                    <GlassPane
                                                                        radius="capsule"
                                                                        variant={
                                                                            isSelected
                                                                                ? 'regular'
                                                                                : 'clear'
                                                                        }
                                                                        tint={isSelected ? theme.primaryHex : undefined}
                                                                        tintOpacity={
                                                                            isSelected
                                                                                ? 0.86
                                                                                : undefined
                                                                        }
                                                                    >
                                                                        <span
                                                                            className={`block px-2.5 py-0.5 text-[11px] font-medium ${
                                                                                isSelected
                                                                                    ? 'text-white'
                                                                                    : 'text-muted-foreground'
                                                                            }`}
                                                                        >
                                                                            {s.size_name}
                                                                        </span>
                                                                    </GlassPane>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    <div className="mt-1 text-[11px] text-muted-foreground">
                                                        {activeSize.size_name}
                                                    </div>
                                                )}

                                                {activeSize.has_missing_cost ? (
                                                    <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-destructive">
                                                        <AlertTriangle className="size-3" />
                                                        No recipe cost
                                                    </div>
                                                ) : (
                                                    <div className="mt-1.5 text-[10px] font-medium text-muted-foreground">
                                                        Recipe cost: {fmtMoney(activeSize.recipe_cost, sym)}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Bottom Row: Price + Inline Quantity Stepper */}
                                        <div className="mt-4 flex items-end justify-between gap-2 pt-2">
                                            <div>
                                                <div className="text-[11px] text-muted-foreground">Price</div>
                                                <div className="dc-num text-base font-bold text-primary">
                                                    {fmtMoney(activeSize.selling_price, sym)}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                {qtyInCart > 0 && cartLine && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                updateQty(cartLine.key, -1)
                                                            }
                                                            aria-label={`Decrease ${product.name}`}
                                                            className="flex size-8 items-center justify-center rounded-[6px] border border-border bg-white/85 text-foreground transition hover:border-primary/40 hover:bg-white active:scale-95"
                                                        >
                                                            <Minus className="size-3.5" />
                                                        </button>
                                                        <GlassPane
                                                            radius={6}
                                                            tint={theme.primaryHex}
                                                            tintOpacity={0.92}
                                                            className="flex h-8 min-w-[38px] items-center justify-center px-2"
                                                        >
                                                            <span className="dc-num text-xs font-bold text-white">
                                                                {qtyInCart}
                                                            </span>
                                                        </GlassPane>
                                                    </>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => addToCart(product, activeSize)}
                                                    aria-label={`Add ${product.name}`}
                                                    className="flex size-8 items-center justify-center rounded-[6px] border border-border bg-white/85 text-primary transition hover:border-primary hover:bg-dc-highlight active:scale-95"
                                                >
                                                    <Plus className="size-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </GlassPane>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Right: Liquid Receipt-Style Order Summary */}
                <div className="lg:col-span-5">
                    <GlassPane
                        radius={14}
                        variant="clear"
                        tint={theme.glassSurfaceTint}
                        tintOpacity={0.42}
                        style={{ width: '100%', display: 'block' }}
                        className="!w-full p-5 shadow-[0_20px_50px_-18px_rgba(21,22,63,0.16)]"
                    >
                        {/* Compact POS Cart Header */}
                        <div className="flex items-center justify-between border-b border-dashed border-border pb-2 text-xs">
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-foreground">Order Summary</span>
                                <span className="text-[11px] text-muted-foreground">
                                    · {businessDate}
                                </span>
                                {businessDate < today && (
                                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                        Backdated
                                    </span>
                                )}
                            </div>
                            {cart.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setCart([])}
                                    className="text-[11px] font-semibold text-destructive hover:underline"
                                >
                                    Clear
                                </button>
                            )}
                        </div>

                        {/* Compact Receipt Cart Items (with mini picture, stretched full width) */}
                        <div className="mt-2 divide-y divide-border/60">
                            {cart.length === 0 ? (
                                <div className="my-3 rounded-[10px] border border-dashed border-border bg-white/30 py-8 text-center text-xs text-muted-foreground">
                                    Tap <strong className="text-primary">+</strong> on any item to add it here.
                                </div>
                            ) : (
                                cart.map((line) => {
                                    const addonExtra = line.addon_ids.reduce(
                                        (sum, id) => sum + (addonMap.get(id)?.selling_price ?? 0),
                                        0,
                                    );
                                    const lineSubtotal =
                                        (line.unit_price + addonExtra) * line.quantity -
                                        line.line_discount;

                                    return (
                                        <div key={line.key} className="py-2.5">
                                            <div className="flex items-center justify-between gap-2.5">
                                                {/* Mini Coffee Picture */}
                                                <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-white/75 p-0.5">
                                                    <div className="scale-[0.34]">
                                                        <CoffeeArtwork
                                                            name={line.product_name}
                                                            category=""
                                                        />
                                                    </div>
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-xs font-semibold text-foreground">
                                                        {line.product_name}{' '}
                                                        <span className="font-normal text-muted-foreground">
                                                            ({line.size_name})
                                                        </span>
                                                    </div>
                                                    <div className="dc-num text-[11px] text-muted-foreground">
                                                        {fmtMoney(line.unit_price, sym)} each
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => updateQty(line.key, -1)}
                                                        className="flex size-6 items-center justify-center rounded border border-border bg-white/75 text-foreground hover:bg-white"
                                                    >
                                                        <Minus className="size-3" />
                                                    </button>
                                                    <span className="dc-num w-6 text-center text-xs font-bold text-primary">
                                                        {line.quantity}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => updateQty(line.key, 1)}
                                                        className="flex size-6 items-center justify-center rounded border border-border bg-white/75 text-foreground hover:bg-white"
                                                    >
                                                        <Plus className="size-3" />
                                                    </button>
                                                </div>

                                                <div className="dc-num w-16 text-right text-xs font-bold text-primary">
                                                    {fmtMoney(lineSubtotal, sym)}
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => updateQty(line.key, -line.quantity)}
                                                    aria-label={`Remove ${line.product_name}`}
                                                    className="flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                >
                                                    <Trash2 className="size-3" />
                                                </button>
                                            </div>

                                            {false && addons.length > 0 && (
                                                <div className="mt-1.5 flex flex-wrap gap-1 pl-11">
                                                    {addons.map((a) => {
                                                        const active = line.addon_ids.includes(a.id);
                                                        return (
                                                            <button
                                                                key={a.id}
                                                                type="button"
                                                                onClick={() => toggleAddon(line.key, a.id)}
                                                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition ${
                                                                    active
                                                                        ? 'bg-primary text-primary-foreground'
                                                                        : 'border border-border bg-white/55 text-muted-foreground hover:bg-dc-highlight'
                                                                }`}
                                                            >
                                                                +{a.name} ({fmtMoney(a.selling_price, sym)})
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* Discount & Payment Method */}
                        <div className="mt-3 space-y-3 border-t border-border/70 pt-3.5">
                            <div className="flex items-center justify-between gap-3">
                                <label className="text-xs font-medium text-foreground">
                                    Order Discount ({sym})
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={orderDiscount || ''}
                                    onChange={(e) => setOrderDiscount(Math.max(0, Number(e.target.value)))}
                                    placeholder="0.00"
                                    className="coffee-input dc-num w-28 rounded-[6px] px-2.5 py-1 text-right text-xs"
                                />
                            </div>

                            <div>
                                <div className="mb-1.5 flex items-center justify-between">
                                    <span className="text-xs font-semibold text-foreground">
                                        Payment Method
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const next = !splitMode;
                                            setSplitMode(next);
                                            if (next) {
                                                setSplitPayments([
                                                    {
                                                        payment_account_id: posPaymentAccounts[0]?.id ?? 1,
                                                        amount: String(totals.totalCollected),
                                                    },
                                                    {
                                                        payment_account_id:
                                                            posPaymentAccounts[1]?.id ??
                                                            posPaymentAccounts[0]?.id ??
                                                            1,
                                                        amount: '0',
                                                    },
                                                ]);
                                            }
                                        }}
                                        className="text-[11px] font-semibold text-primary hover:underline"
                                    >
                                        {splitMode ? 'Single Payment' : 'Split Payment'}
                                    </button>
                                </div>

                                {!splitMode ? (
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {posPaymentAccounts.map((acc) => {
                                            const active = primaryAccountId === acc.id;
                                            return (
                                                <button
                                                    key={acc.id}
                                                    type="button"
                                                    onClick={() => setPrimaryAccountId(acc.id)}
                                                    className="cursor-pointer bg-transparent p-0"
                                                >
                                                    <GlassPane
                                                        radius="capsule"
                                                        variant={active ? 'regular' : 'clear'}
                                                        tint={active ? theme.primaryHex : theme.glassSurfaceTint}
                                                        tintOpacity={active ? 0.88 : 0.35}
                                                        className="w-full py-1.5 text-center"
                                                    >
                                                        <span
                                                            className={`text-xs font-semibold ${
                                                                active ? 'text-white' : 'text-foreground'
                                                            }`}
                                                        >
                                                            {acc.type === 'drawer' ? 'Cash' : acc.name}
                                                        </span>
                                                    </GlassPane>
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="space-y-2 rounded-[10px] border border-border bg-white/45 p-2.5">
                                        {splitPayments.map((row, idx) => (
                                            <div key={idx} className="flex items-center gap-2">
                                                <select
                                                    value={row.payment_account_id}
                                                    onChange={(e) => {
                                                        const copy = [...splitPayments];
                                                        copy[idx].payment_account_id = Number(e.target.value);
                                                        setSplitPayments(copy);
                                                    }}
                                                    className="coffee-input flex-1 rounded-[6px] px-2.5 py-1.5 text-xs"
                                                >
                                                    {posPaymentAccounts.map((acc) => (
                                                        <option key={acc.id} value={acc.id}>
                                                            {acc.type === 'drawer' ? 'Cash' : acc.name}
                                                        </option>
                                                    ))}
                                                </select>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={row.amount}
                                                    onChange={(e) => {
                                                        const copy = [...splitPayments];
                                                        copy[idx].amount = e.target.value;
                                                        setSplitPayments(copy);
                                                    }}
                                                    className="coffee-input dc-num w-24 rounded-[6px] px-2.5 py-1.5 text-right text-xs"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Total Summary Row */}
                            <div className="border-t border-border/70 pt-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <div className="dc-h text-xl text-foreground">Total</div>
                                        <div className="text-[11px] text-muted-foreground">
                                            Items: {cart.length}, Quantity:{' '}
                                            {cart.reduce((s, l) => s + l.quantity, 0)}
                                        </div>
                                    </div>
                                    <div className="dc-num text-2xl font-bold text-primary">
                                        {fmtMoney(totals.totalCollected, sym)}
                                    </div>
                                </div>
                                <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
                                    <span>
                                        Net Sales: {fmtMoney(totals.netSales, sym)}
                                        {totals.totalDiscount > 0
                                            ? ` (Disc -${fmtMoney(totals.totalDiscount, sym)})`
                                            : ''}
                                    </span>
                                    <span>
                                        Cost of Goods Sale: {fmtMoney(totals.estCogs, sym)}
                                        {totals.missingCost ? ' (Prov.)' : ''}
                                    </span>
                                </div>
                            </div>

                            {duplicateMatches.length > 0 && (
                                <div className="rounded-[10px] border border-dc-band-line bg-dc-band/70 p-3 text-xs text-dc-band-fg">
                                    <div className="flex items-center gap-2 font-semibold">
                                        <AlertTriangle className="size-4 text-destructive" />
                                        Likely duplicate sale found for {businessDate}
                                    </div>
                                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                        {duplicateMatches.map((m) => (
                                            <li key={m.id}>
                                                {m.receipt_number} — {fmtMoney(m.total_collected, sym)}{' '}
                                                {m.notebook_reference ? `(Ref: ${m.notebook_reference})` : ''}
                                            </li>
                                        ))}
                                    </ul>
                                    <div className="mt-2 flex gap-2">
                                        <Button
                                            variant="prominent"
                                            tint={theme.primaryHex}
                                            size="small"
                                            onClick={() => submitSale(true)}
                                        >
                                            Save Anyway
                                        </Button>
                                        <Button
                                            variant="glass"
                                            size="small"
                                            onClick={() => setDuplicateMatches([])}
                                        >
                                            Cancel
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* View Sales + Save Sale Action Buttons */}
                            <div className="space-y-2 pt-1">
                                <Button
                                    variant="clear"
                                    size="regular"
                                    block
                                    onClick={() =>
                                        router.visit(`/sales/overview?view=day&date=${businessDate}`)
                                    }
                                >
                                    <span className="inline-flex items-center gap-2 text-foreground">
                                        <TrendingUp className="size-4 text-primary" />
                                        View Sales
                                    </span>
                                </Button>

                                <Button
                                    variant="prominent"
                                    tint={theme.primaryHex}
                                    size="large"
                                    block
                                    disabled={cart.length === 0 || saving}
                                    onClick={() => submitSale(false)}
                                >
                                    <span className="inline-flex items-center gap-2">
                                        <Wallet className="size-4" />
                                        {saving
                                            ? 'Saving Sale…'
                                            : `Save Sale · ${fmtMoney(totals.totalCollected, sym)}`}
                                    </span>
                                </Button>
                            </div>
                        </div>
                    </GlassPane>
                </div>
            </div>

            {/* Open Shift Modal */}
            {showOpenShift && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#15163F]/45 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-[10px] border border-border bg-card p-6 shadow-2xl">
                        <h3 className="dc-h text-2xl text-foreground">Open Shift</h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Enter the starting cash float inside the cash drawer.
                        </p>
                        <div className="mt-4 space-y-3">
                            <div>
                                <label className="text-xs font-medium text-foreground">Business Date</label>
                                <input
                                    type="date"
                                    value={openShiftDate}
                                    onChange={(e) => setOpenShiftDate(e.target.value)}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">Shift Name</label>
                                <input
                                    type="text"
                                    value={openShiftLabel}
                                    onChange={(e) => setOpenShiftLabel(e.target.value)}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Opening Cash Float ({sym})
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={openingFloat}
                                    onChange={(e) => setOpeningFloat(e.target.value)}
                                    className="coffee-input dc-num mt-1 w-full rounded-[6px] px-3 py-2 text-sm"
                                />
                            </div>
                        </div>
                        <div className="mt-5 flex justify-end gap-2">
                            <Button variant="glass" size="regular" onClick={() => setShowOpenShift(false)}>
                                Cancel
                            </Button>
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="regular"
                                onClick={handleOpenShift}
                            >
                                Start Shift
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {/* Close Shift Modal */}
            {showCloseShift && openShiftSummary && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#15163F]/45 p-4 backdrop-blur-sm">
                    <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[10px] border border-border bg-card p-6 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="dc-h text-2xl text-foreground">
                                    Close Shift — {openShiftSummary.shift_label}
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    Business Date: {openShiftSummary.business_date}
                                </p>
                            </div>
                            {openShiftSummary.is_provisional && (
                                <span className="rounded-full bg-dc-band px-3 py-1 text-xs font-semibold text-dc-band-fg">
                                    Provisional
                                </span>
                            )}
                        </div>

                        <div className="dc-num mt-4 space-y-2 rounded-[10px] border border-border bg-background/60 p-4 text-sm">
                            <div className="flex justify-between text-muted-foreground">
                                <span>Net Sales ({openShiftSummary.sale_count} sales)</span>
                                <span className="text-foreground">{fmtMoney(openShiftSummary.net_sales, sym)}</span>
                            </div>
                            <div className="flex justify-between text-muted-foreground">
                                <span>Cost of Goods Sale</span>
                                <span className="text-foreground">-{fmtMoney(openShiftSummary.cogs, sym)}</span>
                            </div>
                            <div className="flex justify-between font-semibold text-foreground">
                                <span>Gross Profit</span>
                                <span>{fmtMoney(openShiftSummary.gross_profit, sym)}</span>
                            </div>
                            <div className="flex justify-between text-muted-foreground">
                                <span>Shift Operating Expenses</span>
                                <span className="text-foreground">-{fmtMoney(openShiftSummary.operating_expenses, sym)}</span>
                            </div>
                            <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
                                <span className="text-foreground">
                                    Operating Profit or Loss
                                    {openShiftSummary.is_provisional ? ' (Provisional)' : ''}
                                </span>
                                <span
                                    className={
                                        openShiftSummary.operating_profit >= 0
                                            ? 'text-primary'
                                            : 'text-destructive'
                                    }
                                >
                                    {fmtMoney(openShiftSummary.operating_profit, sym)}
                                </span>
                            </div>
                            {openShiftSummary.daily_profit_goal !== undefined &&
                                openShiftSummary.profit_goal_variance !== undefined && (
                                    <div className="flex justify-between pt-1 text-xs">
                                        <span className="text-muted-foreground">
                                            Daily Profit Goal ({fmtMoney(openShiftSummary.daily_profit_goal, sym)})
                                        </span>
                                        <span
                                            className={`font-semibold ${
                                                openShiftSummary.profit_goal_variance >= 0
                                                    ? 'text-primary'
                                                    : 'text-destructive'
                                            }`}
                                        >
                                            {openShiftSummary.profit_goal_variance >= 0
                                                ? `${fmtMoney(openShiftSummary.profit_goal_variance, sym)} above target`
                                                : `${fmtMoney(Math.abs(openShiftSummary.profit_goal_variance), sym)} short`}
                                        </span>
                                    </div>
                                )}
                        </div>

                        {openShiftSummary.sales_by_payment.length > 0 && (
                            <div className="mt-3 rounded-[10px] border border-border bg-card p-3.5 text-xs">
                                <div className="mb-1.5 font-semibold text-foreground">
                                    Sales by Payment Method
                                </div>
                                {openShiftSummary.sales_by_payment.map((pm) => (
                                    <div key={pm.account_id} className="flex justify-between py-0.5 text-muted-foreground">
                                        <span>{pm.account_name}</span>
                                        <span className="dc-num font-semibold text-foreground">{fmtMoney(pm.amount, sym)}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {openShiftSummary.excluded_shared_expenses.length > 0 && (
                            <div className="mt-3 rounded-[10px] border border-dc-band-line bg-dc-band/55 p-3.5 text-xs text-dc-band-fg">
                                <div className="font-semibold">
                                    Shared daily expenses excluded from this shift (counted once in Daily Report):
                                </div>
                                <ul className="mt-1 list-disc pl-4">
                                    {openShiftSummary.excluded_shared_expenses.map((ex) => (
                                        <li key={ex.id}>
                                            {ex.title} ({ex.category}): {fmtMoney(ex.amount, sym)}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <div className="mt-4 rounded-[10px] border border-border bg-dc-highlight/55 p-4">
                            <div className="flex justify-between text-sm">
                                <span className="font-medium text-foreground">Expected Drawer Cash</span>
                                <span className="dc-num font-bold text-primary">
                                    {fmtMoney(openShiftSummary.expected_drawer_cash, sym)}
                                </span>
                            </div>
                            <div className="mt-3">
                                <label className="text-xs font-medium text-foreground">
                                    Actual Counted Cash in Drawer ({sym})
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={actualCount}
                                    onChange={(e) => setActualCount(e.target.value)}
                                    placeholder={String(openShiftSummary.expected_drawer_cash)}
                                    className="coffee-input dc-num mt-1 w-full rounded-[6px] px-3 py-2 text-base font-bold"
                                />
                            </div>
                            {liveVariance !== null && (
                                <div
                                    className={`dc-num mt-2.5 text-sm font-bold ${
                                        liveVariance === 0
                                            ? 'text-primary'
                                            : liveVariance < 0
                                              ? 'text-destructive'
                                              : 'text-dc-band-fg'
                                    }`}
                                >
                                    {liveVariance === 0
                                        ? 'Cash Variance: Exact Match (0.00)'
                                        : liveVariance < 0
                                          ? `Cash Shortage: ${fmtMoney(Math.abs(liveVariance), sym)}`
                                          : `Cash Overage: ${fmtMoney(liveVariance, sym)}`}
                                </div>
                            )}
                            <div className="mt-3">
                                <label className="text-xs font-medium text-foreground">
                                    Closing Notes (optional)
                                </label>
                                <input
                                    type="text"
                                    value={closeNotes}
                                    onChange={(e) => setCloseNotes(e.target.value)}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-sm"
                                />
                            </div>
                        </div>

                        <div className="mt-5 flex justify-end gap-2">
                            <Button variant="glass" size="regular" onClick={() => setShowCloseShift(false)}>
                                Cancel
                            </Button>
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="regular"
                                disabled={actualCount === ''}
                                onClick={handleCloseShift}
                            >
                                Confirm Close Shift
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}
            {/* Bottom-Center 2-Second Confirmation Toast */}
            {saveToast && (
                <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xl">
                        <CheckCircle2 className="size-4 shrink-0" />
                        <span>{saveToast}</span>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}

function ShiftKpiCard({
    label,
    value,
    sub,
    accent = 'default',
}: {
    label: string;
    value: string;
    sub: string;
    accent?: 'default' | 'primary' | 'danger' | 'band';
}) {
    const color =
        accent === 'primary'
            ? 'text-primary'
            : accent === 'danger'
              ? 'text-destructive'
              : accent === 'band'
                ? 'text-dc-band-fg'
                : 'text-primary';
    return (
        <div
            className={`coffee-card rounded-[10px] p-4 ${
                accent === 'band' ? '!bg-dc-band/55 !border-dc-band-line/70' : ''
            }`}
        >
            <div className="text-xs font-medium text-muted-foreground">{label}</div>
            <div className={`dc-num mt-1 text-xl font-bold ${color}`}>{value}</div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-dc-highlight">
                <div className="h-full w-2/3 rounded-full bg-primary" />
            </div>
            <div className="mt-1.5 text-[11px] text-muted-foreground">{sub}</div>
        </div>
    );
}
