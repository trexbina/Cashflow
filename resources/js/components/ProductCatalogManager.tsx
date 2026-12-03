import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Coffee,
    CupSoda,
    Droplets,
    ImagePlus,
    Leaf,
    Package,
    Percent,
    Plus,
    Settings,
    Sparkles,
    Trash2,
    TrendingUp,
    UtensilsCrossed,
    X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { GlassPane } from '@/components/liquikit/glass';
import { type DressCodeTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

export interface CatalogInventoryItem {
    id: number;
    name: string;
    image_url?: string | null;
    kind: 'ingredient' | 'packaging' | 'finished_good';
    recipe_unit: string;
    stock_qty: number;
    weighted_avg_cost: number;
}

export interface CatalogIngredient {
    id?: number;
    inventory_item_id: number;
    item_name: string;
    recipe_unit: string;
    quantity: number;
    line_cost: number;
}

export interface CatalogProductSize {
    id?: number;
    size_name: string;
    selling_price: number;
    recipe_cost: number;
    has_missing_cost: boolean;
    ingredients: CatalogIngredient[];
}

export interface CatalogProduct {
    id: number;
    name: string;
    category: string;
    image_url?: string | null;
    description?: string | null;
    prep_time?: string | null;
    status?: 'active' | 'draft' | 'testing' | string;
    sizes: CatalogProductSize[];
}

interface DraftIngredient {
    inventory_item_id: number;
    quantity: string;
}

interface DraftSize {
    id?: number;
    size_name: string;
    selling_price: string;
    ingredients: DraftIngredient[];
}

interface Props {
    products: CatalogProduct[];
    inventoryItems: CatalogInventoryItem[];
    sym: string;
    isOwner: boolean;
    theme: DressCodeTheme;
}

const STATUS_META: Record<string, { label: string; className: string }> = {
    active: {
        label: 'Active',
        className: 'bg-emerald-600 text-white shadow-xs',
    },
    testing: {
        label: 'Testing',
        className: 'bg-blue-600 text-white shadow-xs',
    },
    draft: {
        label: 'Draft',
        className: 'bg-amber-500 text-white shadow-xs',
    },
};

function getFallbackGradient(category: string): string {
    const c = category.toLowerCase();
    if (c.includes('non-coffee') || c.includes('matcha') || c.includes('tea')) {
        return 'from-emerald-100 via-teal-50 to-amber-50 dark:from-emerald-950/60 dark:via-teal-950/50 dark:to-slate-900';
    }
    if (c.includes('pastr') || c.includes('food') || c.includes('bakery')) {
        return 'from-amber-100 via-orange-50 to-yellow-50 dark:from-amber-950/60 dark:via-orange-950/50 dark:to-slate-900';
    }
    return 'from-stone-200 via-amber-100/70 to-orange-50 dark:from-stone-900 dark:via-amber-950/50 dark:to-slate-900';
}

function IngredientThumb({
    name,
    kind,
    imageUrl,
    size = 'sm',
}: {
    name?: string;
    kind?: 'ingredient' | 'packaging' | 'finished_good';
    imageUrl?: string | null;
    size?: 'sm' | 'md';
}) {
    const dim = size === 'md' ? 'size-9 rounded-[9px]' : 'size-7 rounded-[7px]';
    if (imageUrl) {
        return (
            <img
                src={imageUrl}
                alt={name ?? 'Ingredient'}
                className={`${dim} shrink-0 border border-border/60 object-cover`}
            />
        );
    }

    const n = (name ?? '').toLowerCase();
    const iconSize = size === 'md' ? 'size-4' : 'size-3.5';

    let bg = 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
    let Icon = Coffee;

    if (kind === 'packaging' || n.includes('cup') || n.includes('lid') || n.includes('straw')) {
        bg = 'bg-slate-500/15 text-slate-700 dark:text-slate-300';
        Icon = CupSoda;
    } else if (n.includes('milk') || n.includes('cream') || n.includes('water') || n.includes('syrup')) {
        bg = 'bg-sky-500/15 text-sky-700 dark:text-sky-300';
        Icon = Droplets;
    } else if (n.includes('matcha') || n.includes('tea') || n.includes('leaf')) {
        bg = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
        Icon = Leaf;
    } else if (n.includes('croissant') || n.includes('butter') || n.includes('flour') || n.includes('sugar')) {
        bg = 'bg-orange-500/15 text-orange-700 dark:text-orange-300';
        Icon = UtensilsCrossed;
    } else if (kind === 'packaging') {
        bg = 'bg-slate-500/15 text-slate-700 dark:text-slate-300';
        Icon = Package;
    }

    return (
        <div
            className={`flex shrink-0 items-center justify-center border border-border/60 ${dim} ${bg}`}
            title={name}
        >
            <Icon className={iconSize} />
        </div>
    );
}

export default function ProductCatalogManager({
    products,
    inventoryItems,
    sym,
    isOwner,
    theme,
}: Props) {
    const [selectedCategory, setSelectedCategory] = useState<string>('All');
    const [selectedSizeByProduct, setSelectedSizeByProduct] = useState<Record<number, number>>({});

    // Dialog state
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<CatalogProduct | null>(null);
    const [saving, setSaving] = useState(false);

    // Form fields
    const [name, setName] = useState('');
    const [category, setCategory] = useState('Coffee');
    const [customCategoryMode, setCustomCategoryMode] = useState(false);
    const [customCategories, setCustomCategories] = useState<string[]>([]);
    const [status, setStatus] = useState<'active' | 'draft' | 'testing'>('active');
    const [prepTime, setPrepTime] = useState('3 min');
    const [description, setDescription] = useState('');
    const [imageUrl, setImageUrl] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [removeImage, setRemoveImage] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // Sizes & ingredients draft state
    const [draftSizes, setDraftSizes] = useState<DraftSize[]>([]);
    const [activeSizeIdx, setActiveSizeIdx] = useState(0);
    const [newSizeName, setNewSizeName] = useState('');

    // Ingredient picker inside dialog
    const [pickInvId, setPickInvId] = useState<number>(inventoryItems[0]?.id ?? 0);
    const [pickQty, setPickQty] = useState<string>('18');

    // Delete confirm state
    const [deletingProduct, setDeletingProduct] = useState<CatalogProduct | null>(null);

    const invMap = useMemo(() => {
        const m = new Map<number, CatalogInventoryItem>();
        for (const item of inventoryItems) {
            m.set(item.id, item);
        }
        return m;
    }, [inventoryItems]);

    const categories = useMemo(() => {
        const set = new Set<string>(['All']);
        for (const p of products) {
            set.add(p.category);
        }
        return Array.from(set);
    }, [products]);

    const filteredProducts = useMemo(() => {
        if (selectedCategory === 'All') return products;
        return products.filter((p) => p.category === selectedCategory);
    }, [products, selectedCategory]);

    const availableCategoryOptions = useMemo(() => {
        const set = new Set<string>([
            'Coffee',
            'Espresso',
            'Non-Coffee',
            'Soda Mix',
            'Frappe',
            'Cold Brew',
            'Pastries',
            'Snack',
            'Cake',
            'Bread',
            ...customCategories,
        ]);
        for (const p of products) {
            if (p.category) set.add(p.category);
        }
        return Array.from(set);
    }, [products, customCategories]);

    const openCreateDialog = () => {
        setEditingProduct(null);
        setName('');
        setCategory(availableCategoryOptions[0] ?? 'Coffee');
        setCustomCategoryMode(false);
        setStatus('active');
        setPrepTime('3 min');
        setDescription('');
        setImageUrl('');
        setImageFile(null);
        setImagePreview(null);
        setRemoveImage(false);
        setDraftSizes([
            { size_name: 'Small', selling_price: '85', ingredients: [] },
            { size_name: 'Regular', selling_price: '100', ingredients: [] },
            { size_name: 'Large', selling_price: '130', ingredients: [] },
        ]);
        setActiveSizeIdx(1);
        setPickInvId(inventoryItems[0]?.id ?? 0);
        setPickQty('18');
        setDialogOpen(true);
    };

    const openEditDialog = (p: CatalogProduct) => {
        setEditingProduct(p);
        setName(p.name);
        setCategory(p.category);
        setCustomCategoryMode(false);
        setStatus((p.status as 'active' | 'draft' | 'testing') || 'active');
        setPrepTime(p.prep_time || '3 min');
        setDescription(p.description || '');
        setImageUrl(p.image_url || '');
        setImageFile(null);
        setImagePreview(p.image_url || null);
        setRemoveImage(false);
        setDraftSizes(
            p.sizes.length > 0
                ? p.sizes.map((s) => ({
                      id: s.id,
                      size_name: s.size_name,
                      selling_price: String(s.selling_price),
                      ingredients: s.ingredients.map((i) => ({
                          inventory_item_id: i.inventory_item_id,
                          quantity: String(i.quantity),
                      })),
                  }))
                : [{ size_name: 'Regular', selling_price: '100', ingredients: [] }],
        );
        setActiveSizeIdx(0);
        setPickInvId(inventoryItems[0]?.id ?? 0);
        setPickQty('18');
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

    const activeDraft = draftSizes[activeSizeIdx] ?? draftSizes[0];

    const computeDraftCogs = (size: DraftSize | undefined): number => {
        if (!size) return 0;
        let sum = 0;
        for (const ing of size.ingredients) {
            const item = invMap.get(ing.inventory_item_id);
            const qty = Number(ing.quantity || 0);
            if (item && qty > 0) {
                sum += qty * item.weighted_avg_cost;
            }
        }
        return Math.round(sum * 100) / 100;
    };

    const activeCogs = computeDraftCogs(activeDraft);
    const activePrice = Number(activeDraft?.selling_price || 0);
    const activeNetProfit = Math.round((activePrice - activeCogs) * 100) / 100;
    const activeMarginPct =
        activePrice > 0 ? Math.round(((activePrice - activeCogs) / activePrice) * 1000) / 10 : 0;
    const activeMarkupPct =
        activeCogs > 0 ? Math.round(((activePrice - activeCogs) / activeCogs) * 1000) / 10 : 0;

    const updateActiveSize = (updater: (s: DraftSize) => DraftSize) => {
        setDraftSizes((prev) => prev.map((s, idx) => (idx === activeSizeIdx ? updater(s) : s)));
    };

    const handleMarginChange = (rawMargin: string) => {
        if (rawMargin.trim() === '') return;
        const pct = Number(rawMargin);
        if (Number.isNaN(pct) || pct < 0) return;
        if (activeCogs <= 0) return;
        // Under 100%: standard gross profit margin formula; 100%+: markup-over-cost formula so any % works
        const newPrice =
            pct < 100
                ? Math.round((activeCogs / (1 - pct / 100)) * 100) / 100
                : Math.round(activeCogs * (1 + pct / 100) * 100) / 100;
        updateActiveSize((s) => ({ ...s, selling_price: String(newPrice) }));
    };

    const handleNetProfitChange = (rawProfit: string) => {
        const profit = Number(rawProfit);
        if (Number.isNaN(profit)) return;
        const newPrice = Math.max(0, Math.round((activeCogs + profit) * 100) / 100);
        updateActiveSize((s) => ({ ...s, selling_price: String(newPrice) }));
    };

    const addDraftSize = (presetName?: string) => {
        const label = (presetName ?? newSizeName).trim();
        if (!label) return;
        if (draftSizes.some((s) => s.size_name.toLowerCase() === label.toLowerCase())) return;
        const nextIdx = draftSizes.length;
        setDraftSizes((prev) => [
            ...prev,
            { size_name: label, selling_price: '100', ingredients: [] },
        ]);
        setActiveSizeIdx(nextIdx);
        setNewSizeName('');
    };

    const removeDraftSize = (idx: number) => {
        if (draftSizes.length <= 1) return;
        setDraftSizes((prev) => prev.filter((_, i) => i !== idx));
        setActiveSizeIdx((prev) => Math.max(0, prev >= idx ? prev - 1 : prev));
    };

    const addIngredientToActiveSize = () => {
        if (!pickInvId || Number(pickQty) <= 0) return;
        updateActiveSize((s) => {
            const exists = s.ingredients.some((i) => i.inventory_item_id === pickInvId);
            if (exists) {
                return {
                    ...s,
                    ingredients: s.ingredients.map((i) =>
                        i.inventory_item_id === pickInvId ? { ...i, quantity: pickQty } : i,
                    ),
                };
            }
            return {
                ...s,
                ingredients: [
                    ...s.ingredients,
                    { inventory_item_id: pickInvId, quantity: pickQty },
                ],
            };
        });
    };

    const removeIngredientFromActiveSize = (invId: number) => {
        updateActiveSize((s) => ({
            ...s,
            ingredients: s.ingredients.filter((i) => i.inventory_item_id !== invId),
        }));
    };

    const updateIngredientQty = (invId: number, qty: string) => {
        updateActiveSize((s) => ({
            ...s,
            ingredients: s.ingredients.map((i) =>
                i.inventory_item_id === invId ? { ...i, quantity: qty } : i,
            ),
        }));
    };

    const handleSaveProduct = () => {
        if (!name.trim() || draftSizes.length === 0) return;
        setSaving(true);

        const formData = new FormData();
        formData.append('name', name.trim());
        formData.append('category', category.trim() || 'Espresso');
        formData.append('description', description.trim());
        formData.append('prep_time', prepTime.trim());
        formData.append('status', status);
        if (imageFile) {
            formData.append('image', imageFile);
        } else if (removeImage) {
            formData.append('remove_image', '1');
        } else if (imageUrl.trim()) {
            formData.append('image_url', imageUrl.trim());
        }

        const serializedSizes = draftSizes.map((s) => ({
            ...(s.id ? { id: s.id } : {}),
            size_name: s.size_name.trim(),
            selling_price: Number(s.selling_price || 0),
            ingredients: s.ingredients
                .filter((i) => Number(i.quantity) > 0)
                .map((i) => ({
                    inventory_item_id: i.inventory_item_id,
                    quantity: Number(i.quantity),
                })),
        }));
        formData.append('sizes_json', JSON.stringify(serializedSizes));

        const url = editingProduct
            ? `/inventory/products/${editingProduct.id}`
            : '/inventory/products';

        router.post(url, formData, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setDialogOpen(false);
                setSaving(false);
            },
            onError: () => {
                setSaving(false);
            },
        });
    };

    const confirmDelete = () => {
        if (!deletingProduct) return;
        router.delete(`/inventory/products/${deletingProduct.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeletingProduct(null),
        });
    };

    return (
        <div className="space-y-5">
            {/* Header Bar */}
            <GlassPane
                radius={16}
                variant="regular"
                tint={theme.glassSurfaceTint}
                tintOpacity={0.72}
                className="!block w-full p-5 shadow-[0_12px_30px_-18px_rgba(15,23,42,0.18)]"
            >
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h2 className="dc-h inline-flex items-center gap-2 text-2xl text-foreground">
                            <Coffee className="size-5 text-primary" />
                            Products, Pricing & Recipes
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Configure selling prices for Sales POS, link ingredients for automatic inventory deduction, and track profit margins.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* Category filter pills */}
                        <div className="flex flex-wrap items-center gap-1.5">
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
                                                className={`block px-3.5 py-1 text-xs font-semibold ${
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

                        {isOwner && (
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="regular"
                                onClick={openCreateDialog}
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <Plus className="size-4" />
                                    Add Product
                                </span>
                            </Button>
                        )}
                    </div>
                </div>
            </GlassPane>

            {/* Medium-Size Product Cards Grid */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {filteredProducts.map((product) => {
                    const activeSizeId =
                        selectedSizeByProduct[product.id] ?? product.sizes[0]?.id;
                    const activeSize =
                        product.sizes.find((s) => s.id === activeSizeId) ?? product.sizes[0];

                    const price = activeSize?.selling_price ?? 0;
                    const cogs = activeSize?.recipe_cost ?? 0;
                    const netProfit = Math.round((price - cogs) * 100) / 100;
                    const marginPct =
                        price > 0 ? Math.round(((price - cogs) / price) * 100) : 0;

                    const statusBadge =
                        STATUS_META[product.status || 'active'] ?? STATUS_META.active;
                    const ingredients = activeSize?.ingredients ?? [];
                    const visibleIngredients = ingredients.slice(0, 3);
                    const extraIngredients = Math.max(0, ingredients.length - 3);

                    return (
                        <GlassPane
                            key={product.id}
                            radius={18}
                            variant="regular"
                            tint={theme.glassSurfaceTint}
                            tintOpacity={0.76}
                            className="flex flex-col justify-between overflow-hidden border border-border/70 p-4 shadow-[0_14px_34px_-18px_rgba(15,23,42,0.22)] transition-transform duration-200 hover:-translate-y-0.5"
                        >
                            <div>
                                {/* Top Rounded Image Stage */}
                                <div className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-[12px] border border-border/50 bg-gradient-to-b from-muted/20 to-muted/40">
                                    {product.image_url ? (
                                        <img
                                            src={product.image_url}
                                            alt={product.name}
                                            className="h-full w-full object-contain p-2 drop-shadow-xs"
                                        />
                                    ) : (
                                        <div
                                            className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${getFallbackGradient(product.category)}`}
                                        >
                                            <div className="flex size-14 items-center justify-center rounded-2xl bg-white/75 shadow-sm backdrop-blur-md dark:bg-black/30">
                                                {product.category.toLowerCase().includes('pastr') ? (
                                                    <UtensilsCrossed className="size-7 text-amber-700 dark:text-amber-300" />
                                                ) : (
                                                    <Coffee className="size-7 text-primary" />
                                                )}
                                            </div>
                                            <span className="mt-2 text-[11px] font-medium text-muted-foreground">
                                                {product.category}
                                            </span>
                                        </div>
                                    )}

                                    {/* Price overlay badge on image corner */}
                                    {activeSize && (
                                        <div className="absolute bottom-2.5 left-2.5 rounded-full bg-black/65 px-3 py-1 text-xs font-bold text-white backdrop-blur-md">
                                            {fmtMoney(price, sym)}
                                        </div>
                                    )}
                                </div>

                                {/* Title + Status Pill */}
                                <div className="mt-3.5 flex items-start justify-between gap-2">
                                    <h3 className="truncate text-base font-bold text-foreground">
                                        {product.name}
                                    </h3>
                                    <span
                                        className={`shrink-0 rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
                                    >
                                        {statusBadge.label}
                                    </span>
                                </div>

                                {/* Short Description */}
                                <p className="mt-1 line-clamp-2 min-h-[2rem] text-xs leading-relaxed text-muted-foreground">
                                    {product.description ||
                                        `${product.category} menu item synced with Sales POS and inventory deduction.`}
                                </p>

                                {/* Size Selector Pills */}
                                {product.sizes.length > 0 && (
                                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {product.sizes.map((s) => {
                                            const isSelected = s.id === activeSize?.id;
                                            return (
                                                <button
                                                    key={s.id}
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedSizeByProduct((prev) => ({
                                                            ...prev,
                                                            [product.id]: s.id!,
                                                        }))
                                                    }
                                                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                                        isSelected
                                                            ? 'bg-primary text-primary-foreground shadow-xs'
                                                            : 'border border-border bg-card/70 text-muted-foreground hover:border-primary/40 hover:text-foreground'
                                                    }`}
                                                >
                                                    {s.size_name} · {fmtMoney(s.selling_price, sym)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Financial Metrics (Margin, Gross Profit, Cost of Goods Sale, Prep) */}
                                <div className="mt-3 space-y-1 text-xs">
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                        <span className="text-muted-foreground">
                                            Profit margin:{' '}
                                            <strong
                                                className={`dc-num font-bold ${
                                                    marginPct >= 50
                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                        : marginPct >= 25
                                                          ? 'text-foreground'
                                                          : 'text-destructive'
                                                }`}
                                            >
                                                {marginPct}%
                                            </strong>
                                        </span>
                                        <span className="text-muted-foreground">
                                            Gross profit:{' '}
                                            <strong className="dc-num font-bold text-foreground">
                                                {fmtMoney(netProfit, sym)}
                                            </strong>
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                        <span className="text-muted-foreground">
                                            Cost of Goods Sale:{' '}
                                            <strong className="dc-num font-semibold text-foreground">
                                                {fmtMoney(cogs, sym)}
                                            </strong>
                                        </span>
                                        {product.prep_time && (
                                            <span className="text-muted-foreground">
                                                Prep:{' '}
                                                <strong className="font-semibold text-foreground">
                                                    {product.prep_time}
                                                </strong>
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Key Ingredients Pills */}
                                <div className="mt-3">
                                    <div className="text-[11px] font-semibold text-foreground/80">
                                        Key Ingredients
                                    </div>
                                    {visibleIngredients.length > 0 ? (
                                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                                            {visibleIngredients.map((ing) => (
                                                <span
                                                    key={ing.inventory_item_id}
                                                    className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                                                >
                                                    {ing.item_name} ({ing.quantity}
                                                    {ing.recipe_unit})
                                                </span>
                                            ))}
                                            {extraIngredients > 0 && (
                                                <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                                    +{extraIngredients} More
                                                </span>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                            <AlertTriangle className="size-3" />
                                            No ingredients linked yet
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Bottom Action Row: Settings & Delete */}
                            {isOwner && (
                                <div className="mt-4 flex items-center gap-2.5 border-t border-border/50 pt-3.5">
                                    <Button
                                        variant="glass"
                                        size="small"
                                        block
                                        onClick={() => openEditDialog(product)}
                                    >
                                        <span className="inline-flex items-center gap-1.5 text-foreground">
                                            <Settings className="size-3.5 text-primary" />
                                            Settings
                                        </span>
                                    </Button>
                                    <Button
                                        variant="prominent"
                                        tint={theme.dangerHex}
                                        size="small"
                                        block
                                        onClick={() => setDeletingProduct(product)}
                                    >
                                        <span className="inline-flex items-center gap-1.5">
                                            <Trash2 className="size-3.5" />
                                            Delete
                                        </span>
                                    </Button>
                                </div>
                            )}
                        </GlassPane>
                    );
                })}
            </div>

            {filteredProducts.length === 0 && (
                <GlassPane
                    radius={16}
                    variant="regular"
                    tint={theme.glassSurfaceTint}
                    tintOpacity={0.7}
                    className="p-10 text-center"
                >
                    <p className="text-sm text-muted-foreground">
                        No products in this category yet. Click <strong>Add Product</strong> to create one.
                    </p>
                </GlassPane>
            )}

            {/* Add / Configure Product Dialog */}
            {dialogOpen && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-sm">
                    <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[18px] border border-border bg-card shadow-2xl [&_input]:text-base [&_label]:text-sm [&_select]:text-base [&_textarea]:text-base">
                        {/* Dialog Header */}
                        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
                            <div className="flex items-center gap-3">
                                <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border/70 bg-muted/40">
                                    {imagePreview && !removeImage ? (
                                        <img
                                            src={imagePreview}
                                            alt={name || 'Product'}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <Coffee className="size-5 text-primary" />
                                    )}
                                </div>
                                <div>
                                    <h3 className="dc-h text-2xl text-foreground">
                                        {editingProduct
                                            ? `Configure ${editingProduct.name}`
                                            : 'Add New Product'}
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        Configure photo, sizes, POS selling price, profit margin, and inventory-deducting ingredients.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDialogOpen(false)}
                                className="flex size-8 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground transition hover:text-foreground"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        {/* Dialog Scrollable Content */}
                        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                            {/* Section 1: Product Info + Image Upload */}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                                {/* Image Picker */}
                                <div className="sm:col-span-4">
                                    <label className="text-xs font-semibold text-foreground">
                                        Product Image
                                    </label>
                                    <div className="mt-1.5 flex flex-col gap-2">
                                        <div className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-[12px] border border-dashed border-border bg-muted/30">
                                            {imagePreview && !removeImage ? (
                                                <>
                                                    <img
                                                        src={imagePreview}
                                                        alt="Preview"
                                                        className="h-full w-full object-cover"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setImageFile(null);
                                                            setImagePreview(null);
                                                            setImageUrl('');
                                                            setRemoveImage(true);
                                                        }}
                                                        className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85"
                                                        title="Remove image"
                                                    >
                                                        <X className="size-3.5" />
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
                                                >
                                                    <ImagePlus className="size-6" />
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

                                {/* Basic Details */}
                                <div className="grid grid-cols-1 gap-3 sm:col-span-8 sm:grid-cols-2">
                                    <div className="sm:col-span-2">
                                        <label className="text-xs font-semibold text-foreground">
                                            Product Name
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Caramel Macchiato"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            className="coffee-input mt-1 w-full rounded-[8px] px-3 py-2 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <label className="text-xs font-semibold text-foreground">
                                                Category
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (customCategoryMode) {
                                                        setCustomCategoryMode(false);
                                                        if (!category.trim()) {
                                                            setCategory(availableCategoryOptions[0] ?? 'Coffee');
                                                        }
                                                    } else {
                                                        setCustomCategoryMode(true);
                                                        setCategory('');
                                                    }
                                                }}
                                                className="cursor-pointer text-[11px] font-bold text-primary hover:underline"
                                            >
                                                {customCategoryMode ? 'Choose existing' : '+ Custom category'}
                                            </button>
                                        </div>

                                        {customCategoryMode ? (
                                            <div className="mt-1 flex items-center gap-1.5">
                                                <input
                                                    type="text"
                                                    placeholder="Type new category (e.g. Milk Tea)"
                                                    value={category}
                                                    onChange={(e) => setCategory(e.target.value)}
                                                    className="coffee-input w-full rounded-[8px] px-3 py-2 text-xs"
                                                    autoFocus
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const trimmed = category.trim();
                                                        if (!trimmed) return;
                                                        setCustomCategories((prev) =>
                                                            prev.includes(trimmed) ? prev : [...prev, trimmed],
                                                        );
                                                        setCategory(trimmed);
                                                        setCustomCategoryMode(false);
                                                    }}
                                                    className="shrink-0 cursor-pointer rounded-[8px] bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition hover:bg-primary/90"
                                                >
                                                    Add
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                value={
                                                    availableCategoryOptions.includes(category)
                                                        ? category
                                                        : '__custom__'
                                                }
                                                onChange={(e) => {
                                                    if (e.target.value === '__custom__') {
                                                        setCustomCategoryMode(true);
                                                        setCategory('');
                                                    } else {
                                                        setCategory(e.target.value);
                                                    }
                                                }}
                                                className="coffee-input mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs font-medium"
                                            >
                                                {availableCategoryOptions.map((opt) => (
                                                    <option key={opt} value={opt}>
                                                        {opt}
                                                    </option>
                                                ))}
                                                <option value="__custom__">+ Add New Category...</option>
                                            </select>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="text-xs font-semibold text-foreground">
                                                Status
                                            </label>
                                            <select
                                                value={status}
                                                onChange={(e) =>
                                                    setStatus(
                                                        e.target.value as
                                                            | 'active'
                                                            | 'draft'
                                                            | 'testing',
                                                    )
                                                }
                                                className="coffee-input mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                            >
                                                <option value="active">Active</option>
                                                <option value="testing">Testing</option>
                                                <option value="draft">Draft</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-foreground">
                                                Prep Time
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="3 min"
                                                value={prepTime}
                                                onChange={(e) => setPrepTime(e.target.value)}
                                                className="coffee-input mt-1 w-full rounded-[8px] px-2.5 py-2 text-xs"
                                            />
                                        </div>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="text-xs font-semibold text-foreground">
                                            Description
                                        </label>
                                        <textarea
                                            rows={2}
                                            placeholder="Short description shown on the product card..."
                                            value={description}
                                            onChange={(e) => setDescription(e.target.value)}
                                            className="coffee-input mt-1 w-full rounded-[8px] px-3 py-2 text-xs"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 2: Sizes, POS Pricing & Margin / Profit Calculator */}
                            <div className="rounded-[14px] border border-border bg-background/60 p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                                        <TrendingUp className="size-4 text-primary" />
                                        Sizes, POS Pricing & Profit Margin
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {(['Small', 'Regular', 'Large'] as const).map((preset) => {
                                            const exists = draftSizes.some(
                                                (s) =>
                                                    s.size_name.toLowerCase() ===
                                                    preset.toLowerCase(),
                                            );
                                            if (exists) return null;
                                            return (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() => addDraftSize(preset)}
                                                    className="rounded-full border border-dashed border-primary/50 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10"
                                                >
                                                    + {preset}
                                                </button>
                                            );
                                        })}
                                        <div className="flex items-center gap-1">
                                            <input
                                                type="text"
                                                placeholder="Custom size..."
                                                value={newSizeName}
                                                onChange={(e) => setNewSizeName(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        addDraftSize();
                                                    }
                                                }}
                                                className="coffee-input w-24 rounded-[6px] px-2 py-0.5 text-[11px]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => addDraftSize()}
                                                className="rounded-[6px] bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/25"
                                            >
                                                Add
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Size Tabs */}
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {draftSizes.map((s, idx) => {
                                        const isActive = idx === activeSizeIdx;
                                        return (
                                            <div
                                                key={`${s.size_name}-${idx}`}
                                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                                                    isActive
                                                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                                                        : 'border-border bg-card text-foreground/80 hover:border-primary/40'
                                                }`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveSizeIdx(idx)}
                                                    className="cursor-pointer"
                                                >
                                                    {s.size_name} ·{' '}
                                                    {fmtMoney(Number(s.selling_price || 0), sym)}
                                                </button>
                                                {draftSizes.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeDraftSize(idx)}
                                                        className="ml-0.5 opacity-75 hover:opacity-100"
                                                        title="Remove size"
                                                    >
                                                        <X className="size-3" />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Pricing & Profit Controls for Active Size */}
                                {activeDraft && (
                                    <div className="mt-4 space-y-4">
                                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                            {/* Selling Price (Reflects in POS) */}
                                            <div className="rounded-[10px] border border-border bg-card p-3">
                                                <label className="text-[11px] font-semibold text-muted-foreground">
                                                    POS Selling Price ({sym})
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={activeDraft.selling_price}
                                                    onChange={(e) =>
                                                        updateActiveSize((s) => ({
                                                            ...s,
                                                            selling_price: e.target.value,
                                                        }))
                                                    }
                                                    className="coffee-input dc-num mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-sm font-bold text-primary"
                                                />
                                            </div>

                                            {/* Cost of Goods Sale */}
                                            <div className="rounded-[10px] border border-border bg-card p-3">
                                                <div className="text-[11px] font-semibold text-muted-foreground">
                                                    Cost of Goods Sale
                                                </div>
                                                <div className="dc-num mt-2 text-lg font-bold text-foreground">
                                                    {fmtMoney(activeCogs, sym)}
                                                </div>
                                                <div className="text-[10px] text-muted-foreground">
                                                    From {activeDraft.ingredients.length} ingredient
                                                    {activeDraft.ingredients.length === 1 ? '' : 's'}
                                                </div>
                                            </div>

                                            {/* Gross Profit (Editable -> adjusts Selling Price) */}
                                            <div className="rounded-[10px] border border-border bg-card p-3">
                                                <label className="text-[11px] font-semibold text-muted-foreground">
                                                    Gross Profit ({sym})
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    value={activeNetProfit}
                                                    onChange={(e) =>
                                                        handleNetProfitChange(e.target.value)
                                                    }
                                                    className={`coffee-input dc-num mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-sm font-bold ${
                                                        activeNetProfit >= 0
                                                            ? 'text-emerald-600 dark:text-emerald-400'
                                                            : 'text-destructive'
                                                    }`}
                                                />
                                            </div>

                                            {/* Target Profit Margin % (Editable -> auto-prices) */}
                                            <div className="rounded-[10px] border border-border bg-card p-3">
                                                <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                                                    <Percent className="size-3 text-primary" />
                                                    Profit Margin (%)
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.5"
                                                    min="0"
                                                    disabled={activeCogs <= 0}
                                                    value={activeMarginPct}
                                                    onChange={(e) =>
                                                        handleMarginChange(e.target.value)
                                                    }
                                                    title={
                                                        activeCogs <= 0
                                                            ? 'Add ingredients first to auto-calculate price from margin %'
                                                            : 'Edit target margin % to auto-adjust POS selling price'
                                                    }
                                                    className="coffee-input dc-num mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-sm font-bold text-foreground disabled:opacity-50"
                                                />
                                                <div className="mt-0.5 text-[10px] text-muted-foreground">
                                                    Markup: {activeMarkupPct}%
                                                </div>
                                            </div>
                                        </div>

                                        {/* Section 3: Ingredients for Active Size (Auto-deducts Inventory on Sale) */}
                                        <div className="rounded-[10px] border border-border bg-card p-3.5">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                                                    <Sparkles className="size-3.5 text-primary" />
                                                    Ingredients for {activeDraft.size_name} (Deducted from Inventory on Sale)
                                                </div>
                                            </div>

                                            {activeDraft.ingredients.length > 0 ? (
                                                <div className="mt-2.5 space-y-2">
                                                    {activeDraft.ingredients.map((ing) => {
                                                        const item = invMap.get(
                                                            ing.inventory_item_id,
                                                        );
                                                        const lineCost = item
                                                            ? Math.round(
                                                                  Number(ing.quantity || 0) *
                                                                      item.weighted_avg_cost *
                                                                      100,
                                                              ) / 100
                                                            : 0;
                                                        return (
                                                            <div
                                                                key={ing.inventory_item_id}
                                                                className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border/70 bg-background/60 px-3 py-2 text-xs"
                                                            >
                                                                <div className="flex items-center gap-2.5 font-semibold text-foreground">
                                                                    <IngredientThumb
                                                                        name={item?.name}
                                                                        kind={item?.kind}
                                                                        imageUrl={item?.image_url}
                                                                    />
                                                                    <div>
                                                                        <div>{item?.name ?? 'Unknown Item'}</div>
                                                                        <div className="text-[11px] font-normal text-muted-foreground">
                                                                            Stock:{' '}
                                                                            {item?.stock_qty.toLocaleString()}{' '}
                                                                            {item?.recipe_unit}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <input
                                                                        type="number"
                                                                        step="0.01"
                                                                        min="0.01"
                                                                        value={ing.quantity}
                                                                        onChange={(e) =>
                                                                            updateIngredientQty(
                                                                                ing.inventory_item_id,
                                                                                e.target.value,
                                                                            )
                                                                        }
                                                                        className="coffee-input dc-num w-20 rounded-[6px] px-2 py-1 text-right text-xs"
                                                                    />
                                                                    <span className="w-8 text-muted-foreground">
                                                                        {item?.recipe_unit}
                                                                    </span>
                                                                    <span className="dc-num w-20 text-right font-semibold text-primary">
                                                                        {fmtMoney(lineCost, sym)}
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            removeIngredientFromActiveSize(
                                                                                ing.inventory_item_id,
                                                                            )
                                                                        }
                                                                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                                        title="Remove ingredient"
                                                                    >
                                                                        <Trash2 className="size-3.5" />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <p className="mt-2 text-xs text-muted-foreground">
                                                    No ingredients configured for this size yet. Add ingredients below so stock is automatically deducted when sold.
                                                </p>
                                            )}

                                            {/* Add Ingredient Row */}
                                            {(() => {
                                                const pickedItem = invMap.get(pickInvId);
                                                return (
                                                    <div className="mt-3 flex flex-wrap items-end gap-2.5 border-t border-border/60 pt-3">
                                                        <div className="min-w-[220px] flex-1">
                                                            <label className="text-[11px] font-semibold text-muted-foreground">
                                                                Ingredient / Packaging
                                                            </label>
                                                            <div className="mt-1 flex items-center gap-2">
                                                                <IngredientThumb
                                                                    name={pickedItem?.name}
                                                                    kind={pickedItem?.kind}
                                                                    imageUrl={pickedItem?.image_url}
                                                                    size="md"
                                                                />
                                                                <select
                                                                    value={pickInvId}
                                                                    onChange={(e) =>
                                                                        setPickInvId(
                                                                            Number(e.target.value),
                                                                        )
                                                                    }
                                                                    className="coffee-input w-full rounded-[8px] px-2.5 py-2 text-xs"
                                                                >
                                                                    {inventoryItems.map((i) => (
                                                                        <option
                                                                            key={i.id}
                                                                            value={i.id}
                                                                        >
                                                                            {i.name} ({i.recipe_unit}
                                                                            ) —{' '}
                                                                            {fmtMoney(
                                                                                i.weighted_avg_cost,
                                                                                sym,
                                                                            )}
                                                                            /{i.recipe_unit}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <label className="text-[11px] font-semibold text-muted-foreground">
                                                                Quantity (
                                                                {pickedItem?.recipe_unit ?? 'unit'})
                                                            </label>
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                min="0.01"
                                                                placeholder="Qty"
                                                                value={pickQty}
                                                                onChange={(e) =>
                                                                    setPickQty(e.target.value)
                                                                }
                                                                className="coffee-input dc-num mt-1 block w-28 rounded-[8px] px-2.5 py-2 text-xs"
                                                            />
                                                        </div>
                                                        <Button
                                                            variant="glass"
                                                            size="small"
                                                            onClick={addIngredientToActiveSize}
                                                        >
                                                            <span className="inline-flex items-center gap-1 text-foreground">
                                                                <Plus className="size-3.5 text-primary" />
                                                                Add Ingredient
                                                            </span>
                                                        </Button>
                                                    </div>
                                                );
                                            })()}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Dialog Footer */}
                        <div className="flex items-center justify-end gap-2.5 border-t border-border/70 bg-background/50 px-6 py-4">
                            <Button
                                variant="glass"
                                size="regular"
                                onClick={() => setDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="regular"
                                disabled={!name.trim() || saving}
                                onClick={handleSaveProduct}
                            >
                                {saving
                                    ? 'Saving…'
                                    : editingProduct
                                      ? 'Save Changes'
                                      : 'Create Product'}
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {/* Delete Confirmation Dialog */}
            {deletingProduct && (
                <ModalPortal>
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-sm rounded-[16px] border border-border bg-card p-6 shadow-2xl">
                        <h3 className="dc-h text-xl text-foreground">Delete Product?</h3>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            Remove <strong>{deletingProduct.name}</strong> from your menu and Sales POS? (If it has past sales history, it will be safely archived so reports stay accurate.)
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                            <Button
                                variant="glass"
                                size="small"
                                onClick={() => setDeletingProduct(null)}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="prominent"
                                tint={theme.dangerHex}
                                size="small"
                                onClick={confirmDelete}
                            >
                                Delete Product
                            </Button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}
        </div>
    );
}
