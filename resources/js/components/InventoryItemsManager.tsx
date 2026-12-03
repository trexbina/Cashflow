import { router } from '@inertiajs/react';
import {
    ArrowDownRight,
    ArrowUpRight,
    Coffee,
    CupSoda,
    Droplets,
    History,
    ImagePlus,
    Leaf,
    Package,
    Pencil,
    Plus,
    SlidersHorizontal,
    Trash2,
    UtensilsCrossed,
    X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { GlassPane } from '@/components/liquikit/glass';
import {
    MenuCheckboxItem,
    MenuGroup,
    MenuGroupLabel,
    MenuPopup,
    MenuRoot,
    MenuSeparator,
    MenuTrigger,
} from '@/components/liquikit/menu';
import { type DressCodeTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

export interface InventoryBatchItem {
    id: number;
    batch_code: string;
    packs_initial: number;
    pack_size: number;
    initial_qty: number;
    remaining_qty: number;
    remaining_packs: number;
    cost_per_pack: number;
    unit_cost: number;
    received_date: string | null;
    expiry_date: string | null;
    status: string;
}

export interface InventoryMovementItem {
    id: number;
    movement_type: 'receipt' | 'sale_deduction' | 'waste' | 'count_adjustment' | string;
    quantity_change: number;
    unit_cost: number;
    total_cost: number;
    business_date: string | null;
    source_type: string | null;
    notes: string | null;
    created_at: string | null;
}

export interface InventoryPriceHistoryItem {
    id: number;
    old_unit_cost: number;
    new_unit_cost: number;
    old_pack_cost: number;
    new_pack_cost: number;
    source: string;
    notes: string | null;
    recorded_by_name: string | null;
    created_at: string | null;
}

export interface ManagedInventoryItem {
    id: number;
    name: string;
    sku: string | null;
    image_url?: string | null;
    kind: 'ingredient' | 'packaging' | 'finished_good';
    purchase_unit: string;
    recipe_unit: string;
    conversion_factor: number;
    stock_qty: number;
    stock_in_purchase_units: number;
    full_packs?: number;
    open_pack_qty?: number;
    weighted_avg_cost: number;
    cost_per_pack?: number;
    low_stock_threshold: number;
    reorder_qty: number;
    is_low_stock: boolean;
    has_missing_cost: boolean;
    batches?: InventoryBatchItem[];
    movements?: InventoryMovementItem[];
    price_histories?: InventoryPriceHistoryItem[];
}

export interface GlobalStockMovement extends InventoryMovementItem {
    inventory_item_id: number;
    item_name: string;
    item_kind: 'ingredient' | 'packaging' | 'finished_good';
    item_image_url?: string | null;
    recipe_unit: string;
}

interface Props {
    inventoryItems: ManagedInventoryItem[];
    recentMovements: GlobalStockMovement[];
    sym: string;
    isOwner: boolean;
    theme: DressCodeTheme;
}

const PRESETS = [
    {
        label: 'Milk / Liquid (1 pack = 1,000 ml)',
        kind: 'ingredient' as const,
        purchase_unit: 'pack',
        recipe_unit: 'ml',
        conversion_factor: '1000',
        low_stock_threshold: '2000',
    },
    {
        label: 'Coffee Beans (1 kg = 1,000 g)',
        kind: 'ingredient' as const,
        purchase_unit: 'kg',
        recipe_unit: 'g',
        conversion_factor: '1000',
        low_stock_threshold: '1000',
    },
    {
        label: 'Syrup Bottle (1 bottle = 750 ml)',
        kind: 'ingredient' as const,
        purchase_unit: 'bottle',
        recipe_unit: 'ml',
        conversion_factor: '750',
        low_stock_threshold: '750',
    },
    {
        label: 'Matcha / Powder (1 pack = 250 g)',
        kind: 'ingredient' as const,
        purchase_unit: 'pack',
        recipe_unit: 'g',
        conversion_factor: '250',
        low_stock_threshold: '250',
    },
    {
        label: 'Cups / Lids (1 pack = 100 pcs)',
        kind: 'packaging' as const,
        purchase_unit: 'pack',
        recipe_unit: 'pcs',
        conversion_factor: '100',
        low_stock_threshold: '100',
    },
];

export function ItemMiniPic({ item, size = 'md' }: { item: Pick<ManagedInventoryItem, 'name' | 'kind' | 'image_url'>; size?: 'sm' | 'md' }) {
    const dim = size === 'md' ? 'size-12 rounded-[10px]' : 'size-9 rounded-[8px]';
    if (item.image_url) {
        return (
            <img
                src={item.image_url}
                alt={item.name}
                className={`${dim} shrink-0 border border-border/70 object-cover shadow-xs`}
            />
        );
    }

    const n = item.name.toLowerCase();
    let bg = 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
    let Icon = Coffee;
    if (item.kind === 'packaging' || n.includes('cup') || n.includes('lid') || n.includes('straw')) {
        bg = 'bg-slate-500/15 text-slate-700 dark:text-slate-300';
        Icon = CupSoda;
    } else if (n.includes('milk') || n.includes('cream') || n.includes('syrup') || n.includes('water')) {
        bg = 'bg-sky-500/15 text-sky-700 dark:text-sky-300';
        Icon = Droplets;
    } else if (n.includes('matcha') || n.includes('tea')) {
        bg = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
        Icon = Leaf;
    } else if (n.includes('butter') || n.includes('sugar') || n.includes('pastry') || n.includes('croissant')) {
        bg = 'bg-orange-500/15 text-orange-700 dark:text-orange-300';
        Icon = UtensilsCrossed;
    }

    return (
        <div
            className={`flex shrink-0 items-center justify-center border border-border/60 ${dim} ${bg}`}
        >
            <Icon className={size === 'md' ? 'size-5' : 'size-4'} />
        </div>
    );
}

export default function InventoryItemsManager({
    inventoryItems,
    recentMovements,
    sym,
    isOwner,
    theme,
}: Props) {
    const [showIngredients, setShowIngredients] = useState(true);
    const [showPackaging, setShowPackaging] = useState(true);
    const [onlyLowStock, setOnlyLowStock] = useState(false);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<ManagedInventoryItem | null>(null);
    const [saving, setSaving] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [sku, setSku] = useState('');
    const [kind, setKind] = useState<'ingredient' | 'packaging' | 'finished_good'>('ingredient');
    const [purchaseUnit, setPurchaseUnit] = useState('pack');
    const [recipeUnit, setRecipeUnit] = useState('ml');
    const [qtyInsidePack, setQtyInsidePack] = useState('1');
    const [conversionFactor, setConversionFactor] = useState('1000');
    const [costPerPack, setCostPerPack] = useState('100');
    const [initialPacks, setInitialPacks] = useState('1');
    const [lowStockThreshold, setLowStockThreshold] = useState('1000');
    const [expiryDate, setExpiryDate] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [removeImage, setRemoveImage] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [historyItem, setHistoryItem] = useState<ManagedInventoryItem | null>(null);
    const [historyTab, setHistoryTab] = useState<'all' | 'stock' | 'price'>('all');
    const [allHistoryOpen, setAllHistoryOpen] = useState(false);
    const [allHistoryFilter, setAllHistoryFilter] = useState<'all' | 'in' | 'out'>('all');

    const filteredItems = useMemo(() => {
        return inventoryItems.filter((item) => {
            if (item.kind === 'ingredient' && !showIngredients) return false;
            if (item.kind === 'packaging' && !showPackaging) return false;
            if (onlyLowStock && !item.is_low_stock) return false;
            return true;
        });
    }, [inventoryItems, showIngredients, showPackaging, onlyLowStock]);

    const activeFilterCount =
        (showIngredients ? 0 : 1) + (showPackaging ? 0 : 1) + (onlyLowStock ? 1 : 0);

    const openAddDialog = () => {
        setEditingItem(null);
        setName('');
        setSku('');
        setKind('ingredient');
        setPurchaseUnit('pack');
        setRecipeUnit('ml');
        setQtyInsidePack('1');
        setConversionFactor('1000');
        setCostPerPack('100');
        setInitialPacks('1');
        setLowStockThreshold('2000');
        setExpiryDate('');
        setImageFile(null);
        setImagePreview(null);
        setRemoveImage(false);
        setConfirmDeleteOpen(false);
        setDialogOpen(true);
    };

    const openEditDialog = (item: ManagedInventoryItem) => {
        setEditingItem(item);
        setName(item.name);
        setSku(item.sku ?? '');
        setKind(item.kind);
        setPurchaseUnit(item.purchase_unit);
        setRecipeUnit(item.recipe_unit);
        setQtyInsidePack('1');
        setConversionFactor(String(item.conversion_factor));
        const computedPackCost =
            item.cost_per_pack ??
            Math.round(item.weighted_avg_cost * item.conversion_factor * 100) / 100;
        setCostPerPack(String(computedPackCost));
        setInitialPacks('0');
        setLowStockThreshold(String(item.low_stock_threshold));
        setExpiryDate('');
        setImageFile(null);
        setImagePreview(item.image_url ?? null);
        setRemoveImage(false);
        setConfirmDeleteOpen(false);
        setDialogOpen(true);
    };

    const handleFileSelect = (file: File | null) => {
        if (!file) return;
        setImageFile(file);
        setRemoveImage(false);
        const reader = new FileReader();
        reader.onload = () => setImagePreview(String(reader.result));
        reader.readAsDataURL(file);
    };

    const usesMultiItemPack =
        ['pack', 'box', 'bag'].includes(purchaseUnit) && recipeUnit !== 'pcs';
    const qtyInsideNum = usesMultiItemPack ? Math.max(1, Number(qtyInsidePack || 1)) : 1;
    const amountPerUnitNum = Math.max(0.0001, Number(conversionFactor || 1));
    const convNum = Math.round(qtyInsideNum * amountPerUnitNum * 10000) / 10000;
    const packCostNum = Math.max(0, Number(costPerPack || 0));
    const unitCostPreview = packCostNum / convNum;
    const costPerInsideItem = qtyInsideNum > 0 ? packCostNum / qtyInsideNum : packCostNum;
    const packsNum = Math.max(0, Number(initialPacks || 0));
    const totalAddedRecipeQty = Math.round(packsNum * convNum * 100) / 100;

    const handleSave = () => {
        if (!name.trim()) return;
        setSaving(true);

        const fd = new FormData();
        fd.append('name', name.trim());
        fd.append('sku', sku.trim());
        fd.append('kind', kind);
        fd.append('purchase_unit', purchaseUnit.trim() || 'pack');
        fd.append('recipe_unit', recipeUnit.trim() || 'g');
        fd.append('conversion_factor', String(convNum));
        fd.append('cost_per_pack', String(packCostNum));
        fd.append('low_stock_threshold', String(Number(lowStockThreshold || 0)));
        if (expiryDate) {
            fd.append('expiry_date', expiryDate);
        }
        if (editingItem) {
            if (packsNum > 0) {
                fd.append('add_packs', String(packsNum));
            }
            if (removeImage) {
                fd.append('remove_image', '1');
            }
        } else {
            fd.append('initial_packs', String(packsNum));
            fd.append('reorder_qty', '2');
        }
        if (imageFile) {
            fd.append('image', imageFile);
        }

        const url = editingItem ? `/inventory/items/${editingItem.id}` : '/inventory/items';
        router.post(url, fd, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setSaving(false);
                setDialogOpen(false);
            },
            onError: () => setSaving(false),
        });
    };

    const handleDelete = () => {
        if (!editingItem) return;
        router.delete(`/inventory/items/${editingItem.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setConfirmDeleteOpen(false);
                setDialogOpen(false);
            },
        });
    };

    return (
        <div className="w-full space-y-4">
            {/* Header Bar */}
            <GlassPane
                radius={16}
                variant="regular"
                tint={theme.glassSurfaceTint}
                tintOpacity={0.74}
                className="!block w-full p-5 shadow-[0_12px_30px_-18px_rgba(15,23,42,0.18)]"
            >
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h2 className="dc-h inline-flex items-center gap-2 text-2xl text-foreground">
                            <Package className="size-5 text-primary" />
                            Inventory Items
                        </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <MenuRoot>
                            <MenuTrigger
                                variant="glass"
                                size="regular"
                                title="Filter inventory items"
                            >
                                <span className="inline-flex items-center gap-1.5 text-foreground">
                                    <SlidersHorizontal className="size-4 text-primary" />
                                    <span className="text-xs font-semibold">Filter</span>
                                    {activeFilterCount > 0 && (
                                        <span className="rounded-full bg-primary px-1.5 py-0.2 text-[10px] font-bold text-primary-foreground">
                                            {activeFilterCount}
                                        </span>
                                    )}
                                </span>
                            </MenuTrigger>
                            <MenuPopup side="bottom" align="end" sideOffset={8}>
                                <MenuGroup>
                                    <MenuGroupLabel>Category</MenuGroupLabel>
                                    <MenuCheckboxItem
                                        checked={showIngredients}
                                        onCheckedChange={(checked) =>
                                            setShowIngredients(Boolean(checked))
                                        }
                                    >
                                        Ingredients
                                    </MenuCheckboxItem>
                                    <MenuCheckboxItem
                                        checked={showPackaging}
                                        onCheckedChange={(checked) =>
                                            setShowPackaging(Boolean(checked))
                                        }
                                    >
                                        Packaging
                                    </MenuCheckboxItem>
                                </MenuGroup>
                                <MenuSeparator />
                                <MenuGroup>
                                    <MenuGroupLabel>Stock Status</MenuGroupLabel>
                                    <MenuCheckboxItem
                                        checked={onlyLowStock}
                                        onCheckedChange={(checked) =>
                                            setOnlyLowStock(Boolean(checked))
                                        }
                                    >
                                        Low Stock Only
                                    </MenuCheckboxItem>
                                </MenuGroup>
                            </MenuPopup>
                        </MenuRoot>

                        <Button
                            variant="glass"
                            size="regular"
                            onClick={() => {
                                setAllHistoryFilter('all');
                                setAllHistoryOpen(true);
                            }}
                            title="View all stock in & out history"
                        >
                            <span className="inline-flex items-center gap-1.5 text-foreground">
                                <History className="size-4 text-primary" />
                                <span className="text-xs font-semibold">History</span>
                            </span>
                        </Button>

                        {isOwner && (
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="regular"
                                onClick={openAddDialog}
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <Plus className="size-4" />
                                    Add Item
                                </span>
                            </Button>
                        )}
                    </div>
                </div>
            </GlassPane>

            {/* Clean List Card (Full Width) */}
            <GlassPane
                radius={16}
                variant="regular"
                tint={theme.glassSurfaceTint}
                tintOpacity={0.78}
                className="!block w-full overflow-hidden border border-border/70 shadow-[0_14px_34px_-18px_rgba(15,23,42,0.2)]"
            >
                {/* Column Header Row */}
                <div className="hidden grid-cols-12 items-center gap-3 border-b border-border/70 bg-background/40 px-5 py-3 text-[11px] font-semibold text-muted-foreground md:grid">
                    <div className="col-span-4">Item</div>
                    <div className="col-span-2">On Hand (Recipe Unit)</div>
                    <div className="col-span-3">Purchase Unit Equiv.</div>
                    <div className="col-span-2">Weighted Avg Cost</div>
                    <div className="col-span-1 text-right">Status</div>
                </div>

                {/* Rows */}
                <div className="divide-y divide-border/60">
                    {filteredItems.map((item) => {
                        const fullPacks =
                            item.full_packs ??
                            Math.floor(Math.max(0, item.stock_qty) / Math.max(0.0001, item.conversion_factor));
                        const openQty =
                            item.open_pack_qty ??
                            Math.round((Math.max(0, item.stock_qty) - fullPacks * item.conversion_factor) * 100) / 100;
                        const packCost =
                            item.cost_per_pack ??
                            Math.round(item.weighted_avg_cost * item.conversion_factor * 100) / 100;

                        return (
                            <div
                                key={item.id}
                                className="grid grid-cols-1 items-center gap-3 px-5 py-3.5 transition hover:bg-white/60 dark:hover:bg-white/5 md:grid-cols-12"
                            >
                                {/* Left: Mini Picture + Bold Name + Subtitle */}
                                <div className="col-span-4 flex items-center gap-3.5">
                                    <ItemMiniPic item={item} size="md" />
                                    <div className="min-w-0">
                                        <div className="truncate text-sm font-bold text-foreground">
                                            {item.name}
                                        </div>
                                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                            1 {item.purchase_unit} = {item.conversion_factor.toLocaleString()}{' '}
                                            {item.recipe_unit} ·{' '}
                                            <span className="capitalize">{item.kind}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* On Hand (Recipe Unit) */}
                                <div className="col-span-2">
                                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground md:hidden">
                                        On Hand
                                    </div>
                                    <div className="dc-num text-sm font-bold text-foreground">
                                        {item.stock_qty.toLocaleString()} {item.recipe_unit}
                                    </div>
                                </div>

                                {/* Purchase Unit Equiv. */}
                                <div className="col-span-3">
                                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground md:hidden">
                                        Packs
                                    </div>
                                    <div className="text-xs font-semibold text-foreground">
                                        {fullPacks} {item.purchase_unit}
                                        {fullPacks === 1 ? '' : 's'}
                                        {openQty > 0 && (
                                            <span className="font-normal text-muted-foreground">
                                                {' '}
                                                + {openQty.toLocaleString()} {item.recipe_unit} open
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                                        {item.stock_in_purchase_units} {item.purchase_unit} (1{' '}
                                        {item.purchase_unit} = {item.conversion_factor}{' '}
                                        {item.recipe_unit})
                                    </div>
                                </div>

                                {/* Weighted Avg Cost + Cost per Pack */}
                                <div className="col-span-2">
                                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground md:hidden">
                                        Cost
                                    </div>
                                    <div className="dc-num text-sm font-bold text-primary">
                                        {fmtMoney(item.weighted_avg_cost, sym)} / {item.recipe_unit}
                                    </div>
                                    <div className="dc-num text-[11px] text-muted-foreground">
                                        {fmtMoney(packCost, sym)} / {item.purchase_unit}
                                    </div>
                                </div>

                                {/* Status + History & Edit Icon Buttons */}
                                <div className="col-span-1 flex items-center justify-between gap-1.5 md:justify-end">
                                    {item.stock_qty <= 0 ? (
                                        <span className="dc-pill dc-pill-danger text-[11px]">Out of stock</span>
                                    ) : item.is_low_stock ? (
                                        <span className="rounded-full bg-dc-band px-2.5 py-0.5 text-[11px] font-semibold text-dc-band-fg">
                                            Low
                                        </span>
                                    ) : (
                                        <span className="dc-pill dc-pill-hl text-[11px]">OK</span>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setHistoryTab('all');
                                            setHistoryItem(item);
                                        }}
                                        title={`View stock & price history for ${item.name}`}
                                        aria-label={`History for ${item.name}`}
                                        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card/80 text-muted-foreground transition hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
                                    >
                                        <History className="size-3.5" />
                                    </button>
                                    {isOwner && (
                                        <button
                                            type="button"
                                            onClick={() => openEditDialog(item)}
                                            title={`Edit ${item.name} & update cost`}
                                            aria-label={`Edit ${item.name}`}
                                            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card/80 text-muted-foreground transition hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
                                        >
                                            <Pencil className="size-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    {filteredItems.length === 0 && (
                        <div className="p-10 text-center text-xs text-muted-foreground">
                            No inventory items match this filter. Click <strong>Add Item</strong> to create one.
                        </div>
                    )}
                </div>
            </GlassPane>

            {/* Add / Configure Inventory Item Dialog */}
            {dialogOpen && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-sm">
                    <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[18px] border border-border bg-card shadow-2xl [&_input]:text-base [&_label]:text-sm [&_select]:text-base">
                        {/* Header */}
                        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
                            <div className="flex items-center gap-3">
                                <ItemMiniPic
                                    item={{
                                        name: name || 'New Item',
                                        kind,
                                        image_url: removeImage ? null : imagePreview,
                                    }}
                                    size="sm"
                                />
                                <div>
                                    <h3 className="dc-h text-2xl text-foreground">
                                        {editingItem ? `Settings — ${editingItem.name}` : 'Add Inventory Item'}
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        Configure pack size (g, ml, pcs) and cost — updated costs automatically reflect in Products &amp; Sales POS Cost of Goods Sale.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDialogOpen(false)}
                                className="flex size-8 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                            {/* Quick Presets (for easy setup) */}
                            {!editingItem && (
                                <div>
                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        Quick Unit Presets
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        {PRESETS.map((p) => (
                                            <button
                                                key={p.label}
                                                type="button"
                                                onClick={() => {
                                                    setKind(p.kind);
                                                    setPurchaseUnit(p.purchase_unit);
                                                    setRecipeUnit(p.recipe_unit);
                                                    setConversionFactor(p.conversion_factor);
                                                    setLowStockThreshold(p.low_stock_threshold);
                                                }}
                                                className="cursor-pointer rounded-full border border-border bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition hover:border-primary/50 hover:text-primary"
                                            >
                                                {p.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Image + Name + Type */}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                                <div className="sm:col-span-4">
                                    <label className="text-xs font-semibold text-foreground">
                                        Item Image
                                    </label>
                                    <div className="mt-1.5 flex flex-col gap-2">
                                        <div className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-[12px] border border-dashed border-border bg-muted/30">
                                            {imagePreview && !removeImage ? (
                                                <>
                                                    <img
                                                        src={imagePreview}
                                                        alt="Item preview"
                                                        className="h-full w-full object-cover"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setImageFile(null);
                                                            setImagePreview(null);
                                                            setRemoveImage(true);
                                                        }}
                                                        className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85"
                                                    >
                                                        <X className="size-3.5" />
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="flex flex-col items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                                                >
                                                    <ImagePlus className="size-5" />
                                                    <span>Upload Photo</span>
                                                </button>
                                            )}
                                        </div>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) =>
                                                handleFileSelect(e.target.files?.[0] ?? null)
                                            }
                                        />
                                        <Button
                                            variant="glass"
                                            size="small"
                                            block
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            <span className="inline-flex items-center gap-1.5 text-foreground">
                                                <ImagePlus className="size-3.5 text-primary" />
                                                {imagePreview ? 'Change Photo' : 'Choose Image'}
                                            </span>
                                        </Button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:col-span-8 sm:grid-cols-2">
                                    <div className="sm:col-span-2">
                                        <label className="text-xs font-semibold text-foreground">
                                            Ingredient / Packaging Name
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Fresh Milk, Espresso Beans, 12oz Cup"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            className="coffee-input mt-1 w-full rounded-[8px] px-3 py-2 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-foreground">
                                            Category Type
                                        </label>
                                        <select
                                            value={kind}
                                            onChange={(e) =>
                                                setKind(e.target.value as 'ingredient' | 'packaging' | 'finished_good')
                                            }
                                            className="coffee-input mt-1 w-full rounded-[8px] px-3 py-2 text-xs"
                                        >
                                            <option value="ingredient">Ingredient</option>
                                            <option value="packaging">Packaging</option>
                                            <option value="finished_good">Finished good</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-foreground">
                                            SKU (Optional)
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. MILK-1L"
                                            value={sku}
                                            onChange={(e) => setSku(e.target.value)}
                                            className="coffee-input mt-1 w-full rounded-[8px] px-3 py-2 text-xs"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Pack Size, Unit Conversion & Cost per Pack */}
                            <div className="rounded-[12px] border border-border bg-background/60 p-4">
                                <div className="text-xs font-bold text-foreground">
                                    Pack Conversion & Cost Setup
                                </div>
                                <div
                                    className={`mt-3 grid grid-cols-1 gap-3 ${
                                        usesMultiItemPack ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
                                    }`}
                                >
                                    <div>
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            Purchase Pack Unit
                                        </label>
                                        <select
                                            value={purchaseUnit}
                                            onChange={(e) => {
                                                const next = e.target.value;
                                                setPurchaseUnit(next);
                                                if (next === 'kg') {
                                                    setRecipeUnit('g');
                                                    setQtyInsidePack('1');
                                                    setConversionFactor('1000');
                                                } else if (next === 'L') {
                                                    setRecipeUnit('ml');
                                                    setQtyInsidePack('1');
                                                    setConversionFactor('1000');
                                                }
                                            }}
                                            className="coffee-input mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                        >
                                            <option value="pack">pack</option>
                                            <option value="kg">kg</option>
                                            <option value="L">L (Liter)</option>
                                            <option value="bottle">bottle</option>
                                            <option value="bag">bag</option>
                                            <option value="box">box</option>
                                            <option value="can">can</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            Recipe / Deduct Unit
                                        </label>
                                        <select
                                            value={recipeUnit}
                                            onChange={(e) => setRecipeUnit(e.target.value)}
                                            className="coffee-input mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                        >
                                            <option value="ml">ml (milliliters)</option>
                                            <option value="g">g (grams)</option>
                                            <option value="pcs">pcs (pieces)</option>
                                        </select>
                                    </div>
                                    {usesMultiItemPack && (
                                        <div>
                                            <label className="text-[11px] font-semibold text-muted-foreground">
                                                Qty Inside 1 {purchaseUnit}
                                            </label>
                                            <input
                                                type="number"
                                                step="1"
                                                min="1"
                                                value={qtyInsidePack}
                                                onChange={(e) => setQtyInsidePack(e.target.value)}
                                                className="coffee-input dc-num mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                            />
                                            <div className="mt-1.5 text-xs font-medium text-muted-foreground">
                                                e.g. 1 (bulk) or 10 pcs/sachets
                                            </div>
                                        </div>
                                    )}
                                    <div>
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            {usesMultiItemPack
                                                ? qtyInsideNum > 1
                                                    ? `${recipeUnit === 'g' ? 'Grams' : 'Volume'} per Item (${recipeUnit})`
                                                    : `${recipeUnit === 'g' ? 'Grams' : 'Volume'} per 1 ${purchaseUnit} (${recipeUnit})`
                                                : `Content per 1 ${purchaseUnit} (${recipeUnit})`}
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0.01"
                                            value={conversionFactor}
                                            onChange={(e) => setConversionFactor(e.target.value)}
                                            className="coffee-input dc-num mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                        />
                                        <div className="mt-1.5 text-xs font-semibold text-foreground/80">
                                            {usesMultiItemPack
                                                ? `Total: ${convNum.toLocaleString()} ${recipeUnit} / ${purchaseUnit}`
                                                : `1 ${purchaseUnit} = ${convNum.toLocaleString()} ${recipeUnit}`}
                                        </div>
                                    </div>
                                </div>

                                {/* Live Pack Breakdown Banner */}
                                <div className="mt-3 rounded-[10px] border border-primary/25 bg-primary/8 px-3.5 py-2.5 text-sm font-medium text-foreground">
                                    <span className="font-semibold text-primary">Conversion: </span>
                                    {usesMultiItemPack && qtyInsideNum > 1 ? (
                                        <>
                                            1 {purchaseUnit} = <strong>{qtyInsideNum}</strong> items ×{' '}
                                            <strong>{amountPerUnitNum.toLocaleString()} {recipeUnit}</strong> ={' '}
                                            <strong>{convNum.toLocaleString()} {recipeUnit}</strong> total
                                            {' · '}
                                            <strong>{fmtMoney(costPerInsideItem, sym)}</strong> / item
                                            {' · '}
                                            <strong>{fmtMoney(unitCostPreview, sym)}</strong> / {recipeUnit}
                                        </>
                                    ) : (
                                        <>
                                            1 {purchaseUnit} = <strong>{convNum.toLocaleString()} {recipeUnit}</strong>
                                            {' · '}
                                            <strong>{fmtMoney(packCostNum, sym)}</strong> / {purchaseUnit} ={' '}
                                            <strong>{fmtMoney(unitCostPreview, sym)}</strong> / {recipeUnit}
                                        </>
                                    )}
                                </div>

                                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div>
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            Cost per 1 {purchaseUnit} ({sym})
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={costPerPack}
                                            onChange={(e) => setCostPerPack(e.target.value)}
                                            className="coffee-input dc-num mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs font-bold text-primary"
                                        />
                                        <div className="mt-1.5 text-xs font-semibold text-foreground/80">
                                            Auto cost: <strong className="text-primary">{fmtMoney(unitCostPreview, sym)}</strong> /{' '}
                                            {recipeUnit}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            {editingItem
                                                ? `Add Packs (${purchaseUnit})`
                                                : `Initial Packs (${purchaseUnit})`}
                                        </label>
                                        <input
                                            type="number"
                                            step="0.5"
                                            min="0"
                                            value={initialPacks}
                                            onChange={(e) => setInitialPacks(e.target.value)}
                                            className="coffee-input dc-num mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                        />
                                        <div className="mt-1.5 text-xs font-semibold text-foreground/80">
                                            {packsNum > 0
                                                ? `+${totalAddedRecipeQty.toLocaleString()} ${recipeUnit} total`
                                                : 'Enter packs to add stock'}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="text-[11px] font-semibold text-muted-foreground">
                                            Low Stock Alert ({recipeUnit})
                                        </label>
                                        <input
                                            type="number"
                                            step="1"
                                            min="0"
                                            value={lowStockThreshold}
                                            onChange={(e) => setLowStockThreshold(e.target.value)}
                                            className="coffee-input dc-num mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                        />
                                        <div className="mt-1.5 text-xs font-semibold text-foreground/80">
                                            ≈ {(Number(lowStockThreshold || 0) / convNum).toFixed(1)}{' '}
                                            {purchaseUnit}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-between gap-2 border-t border-border/70 bg-background/50 px-6 py-4">
                            <div>
                                {editingItem && isOwner && (
                                    <Button
                                        variant="prominent"
                                        tint={theme.dangerHex}
                                        size="small"
                                        onClick={() => setConfirmDeleteOpen(true)}
                                    >
                                        <span className="inline-flex items-center gap-1">
                                            <Trash2 className="size-3.5" />
                                            Delete
                                        </span>
                                    </Button>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="glass"
                                    size="regular"
                                    onClick={() => setDialogOpen(false)}
                                >
                                    Cancel
                                </Button>
                                {isOwner && (
                                    <Button
                                        variant="prominent"
                                        tint={theme.primaryHex}
                                        size="regular"
                                        disabled={!name.trim() || saving}
                                        onClick={handleSave}
                                    >
                                        {saving
                                            ? 'Saving…'
                                            : editingItem
                                              ? 'Save Changes'
                                              : 'Add Item'}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {/* Stock History Dialog */}
            {historyItem && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-sm">
                    <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[18px] border border-border bg-card shadow-2xl">
                        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
                            <div className="flex items-center gap-3">
                                <ItemMiniPic item={historyItem} size="sm" />
                                <div>
                                    <h3 className="dc-h text-2xl text-foreground">
                                        {historyItem.name} — Stock History
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        On hand:{' '}
                                        <strong className="text-foreground">
                                            {historyItem.stock_qty.toLocaleString()}{' '}
                                            {historyItem.recipe_unit}
                                        </strong>{' '}
                                        ({historyItem.stock_in_purchase_units}{' '}
                                        {historyItem.purchase_unit})
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setHistoryItem(null)}
                                className="flex size-8 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        {/* History Tabs: All Combined, Stock In/Out, Price History */}
                        <div className="flex items-center gap-2 border-b border-border/60 bg-background/50 px-6 py-2.5">
                            <button
                                type="button"
                                onClick={() => setHistoryTab('all')}
                                className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                                    historyTab === 'all'
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'border border-border bg-card text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                All (
                                {(historyItem.movements ?? []).length +
                                    (historyItem.price_histories ?? []).length}
                                )
                            </button>
                            <button
                                type="button"
                                onClick={() => setHistoryTab('stock')}
                                className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                                    historyTab === 'stock'
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'border border-border bg-card text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                Stock In &amp; Out ({(historyItem.movements ?? []).length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setHistoryTab('price')}
                                className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                                    historyTab === 'price'
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'border border-border bg-card text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                Price History ({(historyItem.price_histories ?? []).length})
                            </button>
                        </div>

                        {/* Summary Strip */}
                        {(historyTab === 'all' || historyTab === 'stock') &&
                            (() => {
                                const movs = historyItem.movements ?? [];
                                const totalAdded = movs
                                    .filter((m) => m.quantity_change > 0)
                                    .reduce((acc, m) => acc + m.quantity_change, 0);
                                const totalDeducted = movs
                                    .filter((m) => m.quantity_change < 0)
                                    .reduce((acc, m) => acc + Math.abs(m.quantity_change), 0);

                                return (
                                    <div className="grid grid-cols-3 gap-3 border-b border-border/60 bg-background/40 px-6 py-3">
                                        <div>
                                            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                Total Added
                                            </div>
                                            <div className="dc-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                                                +{Math.round(totalAdded * 100) / 100}{' '}
                                                {historyItem.recipe_unit}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                Total Deducted
                                            </div>
                                            <div className="dc-num text-sm font-bold text-destructive">
                                                -{Math.round(totalDeducted * 100) / 100}{' '}
                                                {historyItem.recipe_unit}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                                Movements
                                            </div>
                                            <div className="dc-num text-sm font-bold text-foreground">
                                                {movs.length} record{movs.length === 1 ? '' : 's'}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}

                        {/* Movements & Price History Combined List */}
                        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
                            {(historyTab === 'all' || historyTab === 'price') &&
                                (historyItem.price_histories ?? []).length > 0 && (
                                    <div>
                                        {historyTab === 'all' && (
                                            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                                Price Changes
                                            </div>
                                        )}
                                        <div className="divide-y divide-border/60">
                                            {(historyItem.price_histories ?? []).map((ph) => {
                                                const diffPack =
                                                    Math.round(
                                                        (ph.new_pack_cost - ph.old_pack_cost) * 100,
                                                    ) / 100;
                                                const isUp = diffPack > 0;
                                                return (
                                                    <div
                                                        key={`ph-${ph.id}`}
                                                        className="flex items-start justify-between gap-3 py-2.5 text-xs"
                                                    >
                                                        <div>
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="rounded-md bg-primary/12 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                                                    {ph.source}
                                                                </span>
                                                                <span className="font-semibold text-foreground">
                                                                    {ph.notes || 'Cost updated'}
                                                                </span>
                                                            </div>
                                                            <div className="mt-1 text-[11px] text-muted-foreground">
                                                                {ph.created_at ?? '—'}
                                                                {ph.recorded_by_name
                                                                    ? ` · by ${ph.recorded_by_name}`
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                        <div className="shrink-0 text-right">
                                                            <div className="dc-num font-bold text-foreground">
                                                                {fmtMoney(ph.old_pack_cost, sym)} →{' '}
                                                                <span className="text-primary">
                                                                    {fmtMoney(
                                                                        ph.new_pack_cost,
                                                                        sym,
                                                                    )}
                                                                </span>{' '}
                                                                / {historyItem.purchase_unit}
                                                            </div>
                                                            <div className="mt-0.5 flex items-center justify-end gap-2 text-[11px]">
                                                                <span className="dc-num text-muted-foreground">
                                                                    (
                                                                    {fmtMoney(
                                                                        ph.new_unit_cost,
                                                                        sym,
                                                                    )}{' '}
                                                                    / {historyItem.recipe_unit})
                                                                </span>
                                                                {ph.old_pack_cost > 0 &&
                                                                    diffPack !== 0 && (
                                                                        <span
                                                                            className={`dc-num font-semibold ${
                                                                                isUp
                                                                                    ? 'text-destructive'
                                                                                    : 'text-emerald-600 dark:text-emerald-400'
                                                                            }`}
                                                                        >
                                                                            {isUp ? '+' : ''}
                                                                            {fmtMoney(
                                                                                diffPack,
                                                                                sym,
                                                                            )}
                                                                        </span>
                                                                    )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                            {historyTab === 'price' &&
                                (historyItem.price_histories ?? []).length === 0 && (
                                    <div className="py-10 text-center text-xs text-muted-foreground">
                                        No price changes recorded for {historyItem.name} yet.
                                    </div>
                                )}

                            {(historyTab === 'all' || historyTab === 'stock') && (
                                <div>
                                    {historyTab === 'all' && (
                                        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                            Stock In &amp; Out
                                        </div>
                                    )}
                                    {(historyItem.movements ?? []).length > 0 ? (
                                        <div className="divide-y divide-border/60">
                                            {(historyItem.movements ?? []).map((m) => {
                                                const isAdded = m.quantity_change > 0;
                                                const typeLabel =
                                                    m.movement_type === 'receipt'
                                                        ? 'Added'
                                                        : m.movement_type === 'sale_deduction'
                                                          ? 'Sold (POS)'
                                                          : m.movement_type === 'waste'
                                                            ? 'Waste'
                                                            : 'Adjustment';
                                                const badgeCls = isAdded
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                    : m.movement_type === 'waste'
                                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';

                                                return (
                                                    <div
                                                        key={m.id}
                                                        className="flex items-start justify-between gap-3 py-3 text-xs"
                                                    >
                                                        <div className="flex items-start gap-2.5">
                                                            <div
                                                                className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${badgeCls}`}
                                                            >
                                                                {isAdded ? (
                                                                    <ArrowUpRight className="size-3.5" />
                                                                ) : (
                                                                    <ArrowDownRight className="size-3.5" />
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span
                                                                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${badgeCls}`}
                                                                    >
                                                                        {typeLabel}
                                                                    </span>
                                                                    <span className="font-medium text-foreground">
                                                                        {m.notes || typeLabel}
                                                                    </span>
                                                                </div>
                                                                <div className="mt-1 text-[11px] text-muted-foreground">
                                                                    Date: {m.business_date ?? '—'}
                                                                    {m.created_at
                                                                        ? ` · Logged ${m.created_at}`
                                                                        : ''}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="shrink-0 text-right">
                                                            <div
                                                                className={`dc-num text-sm font-bold ${
                                                                    isAdded
                                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                                        : 'text-destructive'
                                                                }`}
                                                            >
                                                                {isAdded ? '+' : ''}
                                                                {m.quantity_change.toLocaleString()}{' '}
                                                                {historyItem.recipe_unit}
                                                            </div>
                                                            {m.total_cost > 0 && (
                                                                <div className="dc-num text-[11px] text-muted-foreground">
                                                                    {fmtMoney(m.total_cost, sym)}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="py-10 text-center text-xs text-muted-foreground">
                                            No stock movements recorded for {historyItem.name} yet.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end border-t border-border/70 bg-background/50 px-6 py-3.5">
                            <Button
                                variant="glass"
                                size="small"
                                onClick={() => setHistoryItem(null)}
                            >
                                Close
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {/* All Inventory In & Out History Dialog */}
            {allHistoryOpen && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-sm">
                    <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[18px] border border-border bg-card shadow-2xl">
                        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
                            <div className="flex items-center gap-3">
                                <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-border/70 bg-primary/10 text-primary">
                                    <History className="size-5" />
                                </div>
                                <div>
                                    <h3 className="dc-h text-2xl text-foreground">
                                        All Inventory In &amp; Out History
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        Complete log of all stock additions, POS sale deductions, waste, and adjustments.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAllHistoryOpen(false)}
                                className="flex size-8 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        {/* Filter Pills */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-background/40 px-6 py-3">
                            <div className="flex items-center gap-1.5">
                                {(
                                    [
                                        { key: 'all', label: 'All Movements' },
                                        { key: 'in', label: 'In (Added)' },
                                        { key: 'out', label: 'Out (Deducted)' },
                                    ] as const
                                ).map((tab) => {
                                    const active = allHistoryFilter === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() => setAllHistoryFilter(tab.key)}
                                            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                                                active
                                                    ? 'bg-primary text-primary-foreground shadow-xs'
                                                    : 'border border-border bg-card text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <span className="text-[11px] font-medium text-muted-foreground">
                                Showing{' '}
                                {
                                    recentMovements.filter((m) =>
                                        allHistoryFilter === 'in'
                                            ? m.quantity_change > 0
                                            : allHistoryFilter === 'out'
                                              ? m.quantity_change < 0
                                              : true,
                                    ).length
                                }{' '}
                                records
                            </span>
                        </div>

                        {/* Movements List */}
                        <div className="flex-1 overflow-y-auto px-6 py-4">
                            {(() => {
                                const list = recentMovements.filter((m) =>
                                    allHistoryFilter === 'in'
                                        ? m.quantity_change > 0
                                        : allHistoryFilter === 'out'
                                          ? m.quantity_change < 0
                                          : true,
                                );

                                if (list.length === 0) {
                                    return (
                                        <div className="py-10 text-center text-xs text-muted-foreground">
                                            No stock movements found for this filter.
                                        </div>
                                    );
                                }

                                return (
                                    <div className="divide-y divide-border/60">
                                        {list.map((m) => {
                                            const isAdded = m.quantity_change > 0;
                                            const typeLabel =
                                                m.movement_type === 'receipt'
                                                    ? 'Added'
                                                    : m.movement_type === 'sale_deduction'
                                                      ? 'Sold (POS)'
                                                      : m.movement_type === 'waste'
                                                        ? 'Waste'
                                                        : 'Adjustment';
                                            const badgeCls = isAdded
                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                : m.movement_type === 'waste'
                                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';

                                            return (
                                                <div
                                                    key={m.id}
                                                    className="flex items-start justify-between gap-3 py-3 text-xs"
                                                >
                                                    <div className="flex items-start gap-3">
                                                        <ItemMiniPic
                                                            item={{
                                                                name: m.item_name,
                                                                kind: m.item_kind,
                                                                image_url: m.item_image_url,
                                                            }}
                                                            size="sm"
                                                        />
                                                        <div>
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="font-bold text-foreground">
                                                                    {m.item_name}
                                                                </span>
                                                                <span
                                                                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${badgeCls}`}
                                                                >
                                                                    {typeLabel}
                                                                </span>
                                                            </div>
                                                            <div className="mt-0.5 text-foreground/85">
                                                                {m.notes || typeLabel}
                                                            </div>
                                                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                                                Date: {m.business_date ?? '—'}
                                                                {m.created_at
                                                                    ? ` · Logged ${m.created_at}`
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="shrink-0 text-right">
                                                        <div
                                                            className={`dc-num text-sm font-bold ${
                                                                isAdded
                                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                                    : 'text-destructive'
                                                            }`}
                                                        >
                                                            {isAdded ? '+' : ''}
                                                            {m.quantity_change.toLocaleString()}{' '}
                                                            {m.recipe_unit}
                                                        </div>
                                                        {m.total_cost > 0 && (
                                                            <div className="dc-num text-[11px] text-muted-foreground">
                                                                {fmtMoney(m.total_cost, sym)}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })()}
                        </div>

                        <div className="flex justify-end border-t border-border/70 bg-background/50 px-6 py-3.5">
                            <Button
                                variant="glass"
                                size="small"
                                onClick={() => setAllHistoryOpen(false)}
                            >
                                Close
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {/* Delete Confirmation */}
            {confirmDeleteOpen && editingItem && (
                <ModalPortal>
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-sm rounded-[16px] border border-border bg-card p-6 shadow-2xl">
                        <h3 className="dc-h text-xl text-foreground">Delete Inventory Item?</h3>
                        <p className="mt-2 text-xs text-muted-foreground">
                            Remove <strong>{editingItem.name}</strong> from active inventory? (If used in recipes or past sales, it will be safely archived.)
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                            <Button
                                variant="glass"
                                size="small"
                                onClick={() => setConfirmDeleteOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="prominent"
                                tint={theme.dangerHex}
                                size="small"
                                onClick={handleDelete}
                            >
                                Delete Item
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}
        </div>
    );
}

