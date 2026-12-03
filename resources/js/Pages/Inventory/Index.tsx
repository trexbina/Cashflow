import { Head, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    ClipboardList,
    Coffee,
    Package,
    PackagePlus,
    Trash2,
    UtensilsCrossed,
    Search,
    History,
    X,
} from 'lucide-react';
import { Popover } from '@base-ui/react/popover';
import { useState } from 'react';
import { Button } from '@/components/liquikit/button';
import InventoryItemsManager, {
    ItemMiniPic,
    type GlobalStockMovement,
    type ManagedInventoryItem,
} from '@/components/InventoryItemsManager';
import ProductCatalogManager, { type CatalogProduct } from '@/components/ProductCatalogManager';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

type InventoryItem = ManagedInventoryItem;

type ProductItem = CatalogProduct;

interface StockReceipt {
    id: number;
    reference_no: string;
    supplier_name: string | null;
    business_date: string;
    total_cost: number;
    payment_status: 'paid' | 'unpaid';
    paid_at: string | null;
    payment_account?: { name: string } | null;
}

interface Props {
    activeTab: 'receive' | 'ingredients' | 'products' | 'recipes' | 'waste' | string;
    inventoryItems: InventoryItem[];
    products: ProductItem[];
    unpaidReceipts: StockReceipt[];
    recentReceipts: StockReceipt[];
    recentMovements: GlobalStockMovement[];
    paymentAccounts: Array<{ id: number; name: string; type: string }>;
    today: string;
}

export default function InventoryIndex({
    activeTab,
    inventoryItems,
    products,
    unpaidReceipts,
    recentReceipts,
    recentMovements,
    paymentAccounts,
    today,
}: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const isOwner = auth.user?.is_owner ?? false;
    const theme = resolveTheme(shopSettings.ui_theme);

    // Receive Stock state
    const [rcvItemId, setRcvItemId] = useState<number>(inventoryItems[0]?.id ?? 1);
    const [rcvSearch, setRcvSearch] = useState('');
    const [rcvOpen, setRcvOpen] = useState(false);
    const [showRcvHistory, setShowRcvHistory] = useState(false);
    const [rcvQty, setRcvQty] = useState<string>('1');
    const [rcvCost, setRcvCost] = useState<string>('500');
    const [rcvDate, setRcvDate] = useState<string>(today);
    const [rcvStatus, setRcvStatus] = useState<'paid' | 'unpaid'>('paid');
    const [rcvAccountId, setRcvAccountId] = useState<number>(paymentAccounts[0]?.id ?? 1);
    const [rcvSupplier, setRcvSupplier] = useState<string>('');

    // New Ingredient / Packaging state
    const [itemName, setItemName] = useState('');
    const [itemKind, setItemKind] = useState<'ingredient' | 'packaging' | 'finished_good'>('ingredient');
    const [itemPurchaseUnit, setItemPurchaseUnit] = useState('kg');
    const [itemRecipeUnit, setItemRecipeUnit] = useState('g');
    const [itemConv, setItemConv] = useState('1000');
    const [itemCost, setItemCost] = useState('0');
    const [itemThreshold, setItemThreshold] = useState('500');

    // Waste / Stock Count state
    const [actionItemId, setActionItemId] = useState<number>(inventoryItems[0]?.id ?? 1);
    const [wasteQty, setWasteQty] = useState<string>('');
    const [wasteNotes, setWasteNotes] = useState<string>('');
    const [countQty, setCountQty] = useState<string>('');

    // Recipe Ingredient modal state
    const [recipeSizeId, setRecipeSizeId] = useState<number | null>(null);
    const [recipeInvId, setRecipeInvId] = useState<number>(inventoryItems[0]?.id ?? 1);
    const [recipeQty, setRecipeQty] = useState<string>('18');

    // New Product & Size state
    const [prodName, setProdName] = useState('');
    const [prodCat, setProdCat] = useState('Espresso');
    const [prodSize, setProdSize] = useState('Regular');
    const [prodPrice, setProdPrice] = useState('120');

    const selectedRcvItem = inventoryItems.find((i) => i.id === rcvItemId);

    const submitReceive = () => {
        router.post(
            '/inventory/receive',
            {
                inventory_item_id: rcvItemId,
                purchase_qty: Number(rcvQty),
                total_cost: Number(rcvCost),
                business_date: rcvDate,
                payment_status: rcvStatus,
                payment_account_id: rcvStatus === 'paid' ? rcvAccountId : null,
                supplier_name: rcvSupplier || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setRcvSupplier(''),
            },
        );
    };

    const submitNewItem = () => {
        router.post(
            '/inventory/items',
            {
                name: itemName,
                kind: itemKind,
                purchase_unit: itemPurchaseUnit,
                recipe_unit: itemRecipeUnit,
                conversion_factor: Number(itemConv),
                weighted_avg_cost: Number(itemCost),
                low_stock_threshold: Number(itemThreshold),
                reorder_qty: 2,
            },
            {
                preserveScroll: true,
                onSuccess: () => setItemName(''),
            },
        );
    };

    const submitWaste = () => {
        router.post(
            '/inventory/waste',
            {
                inventory_item_id: actionItemId,
                recipe_qty: Number(wasteQty),
                business_date: today,
                notes: wasteNotes,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setWasteQty('');
                    setWasteNotes('');
                },
            },
        );
    };

    const submitCount = () => {
        router.post(
            '/inventory/count',
            {
                inventory_item_id: actionItemId,
                counted_qty: Number(countQty),
                business_date: today,
            },
            {
                preserveScroll: true,
                onSuccess: () => setCountQty(''),
            },
        );
    };

    const saveRecipeLine = () => {
        if (!recipeSizeId) return;
        router.post(
            `/inventory/sizes/${recipeSizeId}/recipe`,
            {
                inventory_item_id: recipeInvId,
                quantity: Number(recipeQty),
            },
            {
                preserveScroll: true,
                onSuccess: () => setRecipeSizeId(null),
            },
        );
    };

    const submitProduct = () => {
        router.post(
            '/inventory/products',
            {
                name: prodName,
                category: prodCat,
                size_name: prodSize,
                selling_price: Number(prodPrice),
            },
            {
                preserveScroll: true,
                onSuccess: () => setProdName(''),
            },
        );
    };

    const pageTitles: Record<string, string> = {
        receive: 'Receive Stock',
        ingredients: 'Ingredients & Packaging',
        products: 'Products & Sizes',
        recipes: 'Recipes & Costing',
        waste: 'Waste & Stock Count',
    };

    return (
        <AppLayout>
            <Head title={pageTitles[activeTab] ?? 'Inventory'} />

            <div className="space-y-5">
                <dl aria-label="Inventory overview" className="coffee-card grid grid-cols-2 gap-3 rounded-lg px-4 py-3 sm:grid-cols-4">
                    {[
                        ['On-hand value', fmtMoney(inventoryItems.reduce((sum, item) => sum + Math.max(0, item.stock_qty) * item.weighted_avg_cost, 0), sym)],
                        ['Active items', inventoryItems.length],
                    ].map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="dc-num font-semibold">{value}</dd></div>)}
                    {['Low stock', 'Out of stock'].map(label => {
                        const items = inventoryItems.filter(i => label === 'Low stock' ? i.stock_qty > 0 && i.is_low_stock : i.stock_qty <= 0);
                        return <div key={label}><dt className="flex items-center gap-1 text-xs text-muted-foreground">{label}
                            {items.length > 0 && <Popover.Root><Popover.Trigger openOnHover aria-label={`Show ${label.toLowerCase()} items`} className="rounded p-1 text-red-600 hover:bg-red-50"><AlertTriangle size={15}/></Popover.Trigger>
                                <Popover.Portal><Popover.Positioner sideOffset={5} className="z-50"><Popover.Popup className="max-h-64 w-64 overflow-y-auto rounded-xl border border-border bg-card p-3 text-xs shadow-lg">
                                    <Popover.Title className="font-semibold">{label}</Popover.Title>
                                    {items.map(i => <div className="mt-2" key={i.id}><strong>{i.name}</strong><p>{i.stock_qty} {i.recipe_unit} left · Reorder {i.reorder_qty} {i.purchase_unit}</p></div>)}
                                </Popover.Popup></Popover.Positioner></Popover.Portal>
                            </Popover.Root>}
                        </dt><dd className="dc-num font-semibold">{items.length}</dd></div>;
                    })}
                </dl>

                {/* SUBMENU 1: RECEIVE STOCK */}
                {activeTab === 'receive' && (
                    <div className="space-y-6">
                        {isOwner ? (
                            <div className="coffee-card rounded-[16px] p-6 [&_input]:py-2.5 [&_input]:text-base [&_label]:text-sm [&_select]:py-2.5 [&_select]:text-base">
                                <h2 className="dc-h inline-flex items-center gap-2.5 text-2xl font-bold text-foreground sm:text-3xl">
                                    <PackagePlus className="size-6 text-primary" />
                                    Receive Stock (Weighted Average Costing)
                                </h2>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    Stock purchases increase inventory & cash flow when paid, and stay separate from operating expenses.
                                </p>

                                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                    <div>
                                        <label className="text-xs font-medium text-foreground">
                                            Ingredient / Packaging
                                        </label>
                                        <div className="mt-1 flex gap-2">
                                            <div className="relative flex-1">
                                                {selectedRcvItem && !rcvOpen && <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 scale-75"><ItemMiniPic item={selectedRcvItem} size="sm" /></span>}
                                                {(!selectedRcvItem || rcvOpen) && <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />}
                                                <input
                                                    type="text"
                                                    value={rcvOpen ? rcvSearch : selectedRcvItem ? `${selectedRcvItem.name} (1 ${selectedRcvItem.purchase_unit} = ${selectedRcvItem.conversion_factor} ${selectedRcvItem.recipe_unit})` : ''}
                                                    placeholder="Type to search item…"
                                                    onFocus={() => {
                                                        setRcvSearch('');
                                                        setRcvOpen(true);
                                                    }}
                                                    onBlur={() => setTimeout(() => setRcvOpen(false), 150)}
                                                    onChange={(e) => setRcvSearch(e.target.value)}
                                                    className="coffee-input w-full rounded-[6px] py-2 pl-11 pr-3 text-xs"
                                                />
                                                {rcvOpen && (
                                                    <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-[8px] border border-border bg-white py-1 shadow-xl">
                                                        {inventoryItems
                                                            .filter((i) => i.name.toLowerCase().includes(rcvSearch.toLowerCase()))
                                                            .map((i) => (
                                                                <button
                                                                    type="button"
                                                                    key={i.id}
                                                                    onMouseDown={(e) => {
                                                                        e.preventDefault();
                                                                        setRcvItemId(i.id);
                                                                        setRcvOpen(false);
                                                                    }}
                                                                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-slate-100 ${i.id === rcvItemId ? 'bg-slate-100 font-semibold' : ''}`}
                                                                >
                                                                    <ItemMiniPic item={i} size="sm" />
                                                                    <span className="mx-2 flex-1">
                                                                        {i.name}{' '}
                                                                        <span className="text-muted-foreground">
                                                                            (1 {i.purchase_unit} = {i.conversion_factor} {i.recipe_unit})
                                                                        </span>
                                                                    </span>
                                                                    <span className="text-[10px] text-muted-foreground">
                                                                        {i.stock_qty} {i.recipe_unit}
                                                                    </span>
                                                                </button>
                                                            ))}
                                                        {inventoryItems.filter((i) => i.name.toLowerCase().includes(rcvSearch.toLowerCase())).length === 0 && (
                                                            <p className="px-3 py-2 text-xs text-muted-foreground">No items found.</p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                title="Restock history"
                                                disabled={!selectedRcvItem}
                                                onClick={() => setShowRcvHistory(true)}
                                                className="flex size-[34px] shrink-0 items-center justify-center rounded-[6px] border border-border bg-white text-foreground hover:bg-slate-50 disabled:opacity-40"
                                            >
                                                <History className="size-4" />
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-foreground">
                                            Quantity Purchased ({selectedRcvItem?.purchase_unit ?? 'unit'})
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={rcvQty}
                                            onChange={(e) => setRcvQty(e.target.value)}
                                            className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-foreground">
                                            Total Purchase Cost ({sym})
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={rcvCost}
                                            onChange={(e) => setRcvCost(e.target.value)}
                                            className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-foreground">
                                            Payment Status
                                        </label>
                                        <select
                                            value={rcvStatus}
                                            onChange={(e) =>
                                                setRcvStatus(e.target.value as 'paid' | 'unpaid')
                                            }
                                            className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                        >
                                            <option value="paid">Paid Immediately</option>
                                            <option value="unpaid">Bought on Credit (Payable)</option>
                                        </select>
                                    </div>
                                    {rcvStatus === 'paid' && (
                                        <div>
                                            <label className="text-xs font-medium text-foreground">
                                                Paid From Account
                                            </label>
                                            <select
                                                value={rcvAccountId}
                                                onChange={(e) => setRcvAccountId(Number(e.target.value))}
                                                className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                            >
                                                {paymentAccounts.map((a) => (
                                                    <option key={a.id} value={a.id}>
                                                        {a.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <label className="text-xs font-medium text-foreground">
                                            Receipt Date & Supplier
                                        </label>
                                        <div className="mt-1 flex gap-2">
                                            <input
                                                type="date"
                                                value={rcvDate}
                                                onChange={(e) => setRcvDate(e.target.value)}
                                                className="coffee-input w-36 rounded-[6px] px-2.5 py-2 text-xs"
                                            />
                                            <input
                                                type="text"
                                                placeholder="Supplier"
                                                value={rcvSupplier}
                                                onChange={(e) => setRcvSupplier(e.target.value)}
                                                className="coffee-input flex-1 rounded-[6px] px-2.5 py-2 text-xs"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-4">
                                    <Button
                                        variant="prominent"
                                        tint={theme.primaryHex}
                                        size="regular"
                                        onClick={submitReceive}
                                    >
                                        Confirm Stock Receipt
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="coffee-card rounded-[10px] p-5 text-sm text-foreground">
                                Only the Owner can receive stock.
                            </div>
                        )}

                        {isOwner && unpaidReceipts.length > 0 && (
                            <div className="coffee-card rounded-[10px] p-5">
                                <h3 className="dc-h text-xl text-foreground">
                                    Unpaid Credit Stock Receipts (Payables)
                                </h3>
                                <div className="mt-3 space-y-2 text-xs">
                                    {unpaidReceipts.map((r) => (
                                        <div
                                            key={r.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-dc-band-line/70 bg-dc-band/40 px-3.5 py-2.5"
                                        >
                                            <div className="text-foreground">
                                                <span className="font-semibold">{r.reference_no}</span> ·{' '}
                                                {r.supplier_name ?? 'Supplier'} · {r.business_date} · Owed:{' '}
                                                <span className="dc-num font-bold text-primary">
                                                    {fmtMoney(r.total_cost, sym)}
                                                </span>
                                            </div>
                                            <Button
                                                variant="prominent"
                                                tint={theme.primaryHex}
                                                size="small"
                                                onClick={() =>
                                                    router.post(`/inventory/receipts/${r.id}/pay`, {
                                                        payment_account_id:
                                                            paymentAccounts[0]?.id ?? 1,
                                                        date_paid: today,
                                                    })
                                                }
                                            >
                                                <span className="inline-flex items-center gap-1">
                                                    <CheckCircle2 className="size-3.5" />
                                                    Pay from {paymentAccounts[0]?.name}
                                                </span>
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="coffee-card rounded-[16px] p-6">
                            <h3 className="dc-h text-2xl font-bold text-foreground">Recent Stock Receipts</h3>
                            <div className="mt-4 space-y-2.5 text-sm">
                                {recentReceipts.length === 0 ? (
                                    <p className="text-muted-foreground">No stock receipts recorded yet.</p>
                                ) : (
                                    recentReceipts.map((r) => (
                                        <div
                                            key={r.id}
                                            className="flex justify-between rounded-[6px] border border-border bg-background/70 px-3.5 py-2.5 text-foreground"
                                        >
                                            <span>
                                                {r.reference_no} · {r.business_date} ·{' '}
                                                {r.supplier_name ?? 'Direct'} ({r.payment_status})
                                            </span>
                                            <span className="dc-num font-bold text-primary">
                                                {fmtMoney(r.total_cost, sym)}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* SUBMENU 2: INGREDIENTS & PACKAGING */}
                {activeTab === 'ingredients' && (
                    <InventoryItemsManager
                        inventoryItems={inventoryItems}
                        recentMovements={recentMovements}
                        sym={sym}
                        isOwner={isOwner}
                        theme={theme}
                    />
                )}

                {/* SUBMENU 3 & 4: PRODUCTS, PRICING & RECIPES (Medium GlassPane Card Grid) */}
                {(activeTab === 'products' || activeTab === 'recipes') && (
                    <ProductCatalogManager
                        products={products}
                        inventoryItems={inventoryItems}
                        sym={sym}
                        isOwner={isOwner}
                        theme={theme}
                    />
                )}

                {/* SUBMENU 5: WASTE & STOCK COUNT */}
                {activeTab === 'waste' && (
                    <div className="coffee-card rounded-[16px] p-6 [&_input]:py-2.5 [&_input]:text-base [&_select]:py-2.5 [&_select]:text-base">
                        <h2 className="dc-h inline-flex items-center gap-2.5 text-2xl font-bold text-foreground sm:text-3xl">
                            <ClipboardList className="size-6 text-primary" />
                            Record Waste or Physical Stock Count
                        </h2>
                        <div className="mt-5 max-w-4xl space-y-5">
                            <select
                                value={actionItemId}
                                onChange={(e) => setActionItemId(Number(e.target.value))}
                                className="coffee-input w-full rounded-[10px] px-4 py-2.5 text-base font-medium"
                            >
                                {inventoryItems.map((i) => (
                                    <option key={i.id} value={i.id}>
                                        {i.name} (On hand: {i.stock_qty} {i.recipe_unit})
                                    </option>
                                ))}
                            </select>

                            <div className="rounded-[14px] border border-border bg-background/70 p-5">
                                <div className="text-base font-bold text-destructive">Record Waste</div>
                                <div className="mt-3 flex flex-wrap gap-3">
                                    <input
                                        type="number"
                                        step="0.01"
                                        placeholder="Qty wasted (recipe unit)"
                                        value={wasteQty}
                                        onChange={(e) => setWasteQty(e.target.value)}
                                        className="coffee-input w-44 rounded-[6px] px-2.5 py-2 text-xs"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Reason (e.g. Spoiled milk)"
                                        value={wasteNotes}
                                        onChange={(e) => setWasteNotes(e.target.value)}
                                        className="coffee-input flex-1 rounded-[6px] px-2.5 py-2 text-xs"
                                    />
                                </div>
                                <div className="mt-3">
                                    <Button
                                        variant="prominent"
                                        tint={theme.dangerHex}
                                        size="small"
                                        disabled={!wasteQty}
                                        onClick={submitWaste}
                                    >
                                        <span className="inline-flex items-center gap-1">
                                            <Trash2 className="size-3.5" /> Save Waste
                                        </span>
                                    </Button>
                                </div>
                            </div>

                            {isOwner && (
                                <div className="rounded-[10px] border border-border bg-background/70 p-4">
                                    <div className="text-xs font-bold text-primary">
                                        Physical Stock Count Adjustment
                                    </div>
                                    <div className="mt-2 flex gap-2">
                                        <input
                                            type="number"
                                            step="0.01"
                                            placeholder="Actual counted qty (recipe unit)"
                                            value={countQty}
                                            onChange={(e) => setCountQty(e.target.value)}
                                            className="coffee-input flex-1 rounded-[6px] px-2.5 py-2 text-xs"
                                        />
                                        <Button
                                            variant="prominent"
                                            tint={theme.primaryHex}
                                            size="small"
                                            disabled={countQty === ''}
                                            onClick={submitCount}
                                        >
                                            Adjust Count
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {recipeSizeId && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#15163F]/45 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-sm rounded-[10px] border border-border bg-card p-6 shadow-2xl">
                        <h3 className="dc-h text-2xl text-foreground">Add Recipe Ingredient</h3>
                        <div className="mt-4 space-y-3">
                            <select
                                value={recipeInvId}
                                onChange={(e) => setRecipeInvId(Number(e.target.value))}
                                className="coffee-input w-full rounded-[6px] px-3 py-2 text-xs"
                            >
                                {inventoryItems.map((i) => (
                                    <option key={i.id} value={i.id}>
                                        {i.name} ({i.recipe_unit})
                                    </option>
                                ))}
                            </select>
                            <input
                                type="number"
                                step="0.01"
                                placeholder="Quantity in recipe unit"
                                value={recipeQty}
                                onChange={(e) => setRecipeQty(e.target.value)}
                                className="coffee-input w-full rounded-[6px] px-3 py-2 text-xs"
                            />
                        </div>
                        <div className="mt-4 flex justify-end gap-2">
                            <Button variant="glass" size="small" onClick={() => setRecipeSizeId(null)}>
                                Cancel
                            </Button>
                            <Button variant="prominent" tint={theme.primaryHex} size="small" onClick={saveRecipeLine}>
                                Save Ingredient
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {showRcvHistory && selectedRcvItem && (
                <ModalPortal>
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
                        onClick={() => setShowRcvHistory(false)}
                    >
                        <div
                            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-start justify-between">
                                <div>
                                    <h3 className="text-lg font-bold text-slate-900">{selectedRcvItem.name}</h3>
                                    <p className="text-xs text-slate-500">Restock history &amp; item information</p>
                                </div>
                                <button onClick={() => setShowRcvHistory(false)} className="rounded-md p-1 text-slate-500 hover:bg-slate-100">
                                    <X className="size-4" />
                                </button>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-slate-200 p-3 text-xs">
                                <div><span className="text-slate-500">Type:</span> <span className="capitalize">{selectedRcvItem.kind.replace('_', ' ')}</span></div>
                                <div><span className="text-slate-500">SKU:</span> {selectedRcvItem.sku ?? '—'}</div>
                                <div><span className="text-slate-500">Unit:</span> 1 {selectedRcvItem.purchase_unit} = {selectedRcvItem.conversion_factor} {selectedRcvItem.recipe_unit}</div>
                                <div><span className="text-slate-500">On hand:</span> <b>{selectedRcvItem.stock_qty} {selectedRcvItem.recipe_unit}</b></div>
                                <div><span className="text-slate-500">Avg cost:</span> {fmtMoney(selectedRcvItem.weighted_avg_cost, sym)} / {selectedRcvItem.recipe_unit}</div>
                                <div><span className="text-slate-500">Low stock at:</span> {selectedRcvItem.low_stock_threshold} {selectedRcvItem.recipe_unit}</div>
                            </div>

                            <h4 className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-500">Restock Dates</h4>
                            {(() => {
                                const restocks = (selectedRcvItem.movements ?? []).filter((m) => m.movement_type === 'receipt');
                                if (restocks.length === 0) {
                                    return <p className="mt-2 text-xs text-slate-500">No restock recorded yet.</p>;
                                }
                                return (
                                    <table className="mt-2 w-full text-xs">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-left text-slate-500">
                                                <th className="py-1.5">Date</th>
                                                <th className="py-1.5 text-right">Qty Added</th>
                                                <th className="py-1.5 text-right">Total Cost</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {restocks.map((m) => (
                                                <tr key={m.id} className="border-b border-slate-100">
                                                    <td className="py-1.5">
                                                        {m.business_date ?? m.created_at}
                                                        {m.notes && <div className="text-[10px] text-slate-400">{m.notes}</div>}
                                                    </td>
                                                    <td className="py-1.5 text-right">+{m.quantity_change} {selectedRcvItem.recipe_unit}</td>
                                                    <td className="py-1.5 text-right">{fmtMoney(m.total_cost, sym)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                );
                            })()}
                        </div>
                    </div>
                </ModalPortal>
            )}
        </AppLayout>
    );
}
