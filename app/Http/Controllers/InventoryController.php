<?php

namespace App\Http\Controllers;

use App\Models\Addon;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\InventoryPriceHistory;
use App\Models\PaymentAccount;
use App\Models\Product;
use App\Models\ProductSize;
use App\Models\RecipeIngredient;
use App\Models\Shift;
use App\Models\ShopSetting;
use App\Models\StockMovement;
use App\Models\StockReceipt;
use App\Services\InventoryService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function __construct(private InventoryService $inventoryService) {}

    public function index(Request $request): Response|RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user || ! $user->hasPermission('can_access_inventory')) {
            return redirect()->route('sales.index')->with('error', 'You do not have permission to access Inventory.');
        }

        $activeTab = $request->string('tab')->toString() ?: 'receive';
        $items = InventoryItem::where('is_active', true)
            ->orderBy('kind')
            ->orderBy('name')
            ->with([
                'batches' => fn ($q) => $q->where('status', 'active')->where('remaining_qty', '>', 0)->orderBy('received_date')->orderBy('id'),
                'movements' => fn ($q) => $q->orderByDesc('business_date')->orderByDesc('id'),
                'priceHistories' => fn ($q) => $q->with('recorder')->orderByDesc('id'),
            ])
            ->get()
            ->map(function (InventoryItem $i) {
                $conv = max(0.0001, (float) $i->conversion_factor);
                $stockQty = max(0.0, (float) $i->stock_qty);
                $fullPacks = (int) floor($stockQty / $conv);
                $openPackQty = round($stockQty - ($fullPacks * $conv), 2);

                return [
                    'id' => $i->id,
                    'name' => $i->name,
                    'sku' => $i->sku,
                    'image_url' => $i->image_url,
                    'kind' => $i->kind,
                    'purchase_unit' => $i->purchase_unit,
                    'recipe_unit' => $i->recipe_unit,
                    'conversion_factor' => (float) $i->conversion_factor,
                    'stock_qty' => (float) $i->stock_qty,
                    'stock_in_purchase_units' => round($stockQty / $conv, 2),
                    'full_packs' => $fullPacks,
                    'open_pack_qty' => $openPackQty,
                    'weighted_avg_cost' => (float) $i->weighted_avg_cost,
                    'cost_per_pack' => round((float) $i->weighted_avg_cost * $conv, 2),
                    'low_stock_threshold' => (float) $i->low_stock_threshold,
                    'reorder_qty' => (float) $i->reorder_qty,
                    'is_low_stock' => (float) $i->stock_qty <= (float) $i->low_stock_threshold,
                    'has_missing_cost' => (float) $i->weighted_avg_cost <= 0,
                    'batches' => $i->batches->map(fn (InventoryBatch $b) => [
                        'id' => $b->id,
                        'batch_code' => $b->batch_code,
                        'packs_initial' => (float) $b->packs_initial,
                        'pack_size' => (float) $b->pack_size,
                        'initial_qty' => (float) $b->initial_qty,
                        'remaining_qty' => (float) $b->remaining_qty,
                        'remaining_packs' => $b->pack_size > 0 ? round((float) $b->remaining_qty / (float) $b->pack_size, 2) : 0,
                        'cost_per_pack' => (float) $b->cost_per_pack,
                        'unit_cost' => (float) $b->unit_cost,
                        'received_date' => $b->received_date?->toDateString(),
                        'expiry_date' => $b->expiry_date?->toDateString(),
                        'status' => $b->status,
                    ])->values(),
                    'movements' => $i->movements->take(100)->map(fn (StockMovement $m) => [
                        'id' => $m->id,
                        'movement_type' => $m->movement_type,
                        'quantity_change' => (float) $m->quantity_change,
                        'unit_cost' => (float) $m->unit_cost,
                        'total_cost' => (float) $m->total_cost,
                        'business_date' => $m->business_date?->toDateString(),
                        'source_type' => $m->source_type,
                        'notes' => $m->notes,
                        'created_at' => $m->created_at?->format('M d, Y h:i A'),
                    ])->values(),
                    'price_histories' => $i->priceHistories->take(50)->map(fn (InventoryPriceHistory $ph) => [
                        'id' => $ph->id,
                        'old_unit_cost' => (float) $ph->old_unit_cost,
                        'new_unit_cost' => (float) $ph->new_unit_cost,
                        'old_pack_cost' => (float) $ph->old_pack_cost,
                        'new_pack_cost' => (float) $ph->new_pack_cost,
                        'source' => $ph->source,
                        'notes' => $ph->notes,
                        'recorded_by_name' => $ph->recorder?->name,
                        'created_at' => $ph->created_at?->format('M d, Y h:i A'),
                    ])->values(),
                ];
            });

        $products = Product::where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->with(['sizes' => fn ($q) => $q->where('is_active', true)->with(['recipeIngredients.inventoryItem', 'finishedGood'])])
            ->get()
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'category' => $p->category,
                'image_url' => $p->image_url,
                'description' => $p->description,
                'prep_time' => $p->prep_time,
                'status' => $p->status ?: 'active',
                'is_active' => (bool) $p->is_active,
                'sizes' => $p->sizes
                    ->sortBy(fn (ProductSize $s) => match (strtolower($s->size_name)) {
                        'small' => 1,
                        'regular' => 2,
                        'large' => 3,
                        default => 4,
                    })
                    ->map(function (ProductSize $s) {
                        $cost = $s->computeRecipeCost();

                        return [
                            'id' => $s->id,
                            'size_name' => $s->size_name,
                            'selling_price' => (float) $s->selling_price,
                            'recipe_cost' => round($cost['cost'], 2),
                            'has_missing_cost' => $cost['has_missing_cost'],
                            'ingredients' => $s->recipeIngredients->map(fn (RecipeIngredient $ri) => [
                                'id' => $ri->id,
                                'inventory_item_id' => $ri->inventory_item_id,
                                'item_name' => $ri->inventoryItem?->name,
                                'recipe_unit' => $ri->inventoryItem?->recipe_unit,
                                'quantity' => (float) $ri->quantity,
                                'line_cost' => round((float) $ri->quantity * (float) ($ri->inventoryItem?->weighted_avg_cost ?? 0), 2),
                            ])->values(),
                        ];
                    })->values(),
            ]);

        $addons = Addon::with('inventoryItem')->orderBy('id')->get();
        $unpaidReceipts = StockReceipt::where('payment_status', 'unpaid')->latest('business_date')->get();
        $recentReceipts = StockReceipt::with('paymentAccount')->latest('business_date')->latest('id')->limit(20)->get();
        $recentMovements = StockMovement::with('inventoryItem')
            ->latest('business_date')
            ->latest('id')
            ->limit(200)
            ->get()
            ->map(fn (StockMovement $m) => [
                'id' => $m->id,
                'inventory_item_id' => $m->inventory_item_id,
                'item_name' => $m->inventoryItem?->name ?? 'Unknown Item',
                'item_kind' => $m->inventoryItem?->kind ?? 'ingredient',
                'item_image_url' => $m->inventoryItem?->image_url,
                'recipe_unit' => $m->inventoryItem?->recipe_unit ?? '',
                'movement_type' => $m->movement_type,
                'quantity_change' => (float) $m->quantity_change,
                'unit_cost' => (float) $m->unit_cost,
                'total_cost' => (float) $m->total_cost,
                'business_date' => $m->business_date?->toDateString(),
                'source_type' => $m->source_type,
                'notes' => $m->notes,
                'created_at' => $m->created_at?->format('M d, Y h:i A'),
            ]);
        $accounts = PaymentAccount::where('is_active', true)->orderBy('sort_order')->get(['id', 'name', 'type']);

        return Inertia::render('Inventory/Index', [
            'activeTab' => $activeTab,
            'inventoryItems' => $items,
            'products' => $products,
            'addons' => $addons,
            'unpaidReceipts' => $unpaidReceipts,
            'recentReceipts' => $recentReceipts,
            'recentMovements' => $recentMovements,
            'paymentAccounts' => $accounts,
            'today' => now()->toDateString(),
        ]);
    }

    public function storeItem(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can add or edit inventory items and costs.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'sku' => ['nullable', 'string', 'max:40'],
            'kind' => ['required', 'in:ingredient,packaging,finished_good'],
            'purchase_unit' => ['required', 'string', 'max:30'],
            'recipe_unit' => ['required', 'string', 'max:30'],
            'conversion_factor' => ['required', 'numeric', 'min:0.0001'],
            'cost_per_pack' => ['nullable', 'numeric', 'min:0'],
            'weighted_avg_cost' => ['nullable', 'numeric', 'min:0'],
            'initial_packs' => ['nullable', 'numeric', 'min:0'],
            'low_stock_threshold' => ['required', 'numeric', 'min:0'],
            'reorder_qty' => ['nullable', 'numeric', 'min:0.01'],
            'expiry_date' => ['nullable', 'date'],
            'image' => ['nullable', 'image', 'max:4096'],
        ]);

        $conv = (float) $validated['conversion_factor'];
        $costPerPack = isset($validated['cost_per_pack']) && $validated['cost_per_pack'] !== null
            ? (float) $validated['cost_per_pack']
            : ((float) ($validated['weighted_avg_cost'] ?? 0) * $conv);
        $unitCost = $conv > 0 ? round($costPerPack / $conv, 6) : 0;
        $initialPacks = max(0.0, (float) ($validated['initial_packs'] ?? 0));
        $initialRecipeQty = round($initialPacks * $conv, 4);

        $imageUrl = null;
        if ($request->hasFile('image')) {
            $imageUrl = $this->storeInventoryImage($request->file('image'));
        }

        DB::transaction(function () use ($validated, $imageUrl, $conv, $costPerPack, $unitCost, $initialPacks, $initialRecipeQty, $user) {
            $item = InventoryItem::create([
                'name' => $validated['name'],
                'sku' => $validated['sku'] ?? null,
                'image_url' => $imageUrl,
                'kind' => $validated['kind'],
                'purchase_unit' => $validated['purchase_unit'],
                'recipe_unit' => $validated['recipe_unit'],
                'conversion_factor' => $conv,
                'weighted_avg_cost' => $unitCost,
                'stock_qty' => $initialRecipeQty,
                'low_stock_threshold' => (float) $validated['low_stock_threshold'],
                'reorder_qty' => (float) ($validated['reorder_qty'] ?? 2),
                'is_active' => true,
            ]);

            if ($unitCost > 0) {
                InventoryPriceHistory::create([
                    'inventory_item_id' => $item->id,
                    'old_unit_cost' => 0,
                    'new_unit_cost' => $unitCost,
                    'old_pack_cost' => 0,
                    'new_pack_cost' => round($costPerPack, 2),
                    'source' => 'Initial Cost',
                    'notes' => "Set initial cost ({$item->purchase_unit} = {$conv} {$item->recipe_unit})",
                    'recorded_by' => $user->id,
                ]);
            }

            if ($initialRecipeQty > 0) {
                InventoryBatch::create([
                    'inventory_item_id' => $item->id,
                    'batch_code' => 'LOT-'.now()->format('Ymd-His'),
                    'packs_initial' => $initialPacks,
                    'pack_size' => $conv,
                    'initial_qty' => $initialRecipeQty,
                    'remaining_qty' => $initialRecipeQty,
                    'cost_per_pack' => round($costPerPack, 2),
                    'unit_cost' => $unitCost,
                    'received_date' => now()->toDateString(),
                    'expiry_date' => $validated['expiry_date'] ?? null,
                    'status' => 'active',
                ]);

                StockMovement::create([
                    'inventory_item_id' => $item->id,
                    'movement_type' => 'receipt',
                    'quantity_change' => $initialRecipeQty,
                    'unit_cost' => $unitCost,
                    'total_cost' => round($initialPacks * $costPerPack, 2),
                    'business_date' => now()->toDateString(),
                    'source_type' => 'opening_stock',
                    'source_id' => $item->id,
                    'notes' => "Opening stock: {$initialPacks} {$item->purchase_unit} ({$initialRecipeQty} {$item->recipe_unit})",
                    'recorded_by' => $user->id,
                ]);
            }
        });

        return back()->with('success', "Added {$validated['name']} to inventory.");
    }

    public function updateItem(Request $request, InventoryItem $inventoryItem): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can edit inventory items.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'sku' => ['nullable', 'string', 'max:40'],
            'kind' => ['required', 'in:ingredient,packaging,finished_good'],
            'purchase_unit' => ['required', 'string', 'max:30'],
            'recipe_unit' => ['required', 'string', 'max:30'],
            'conversion_factor' => ['required', 'numeric', 'min:0.0001'],
            'cost_per_pack' => ['nullable', 'numeric', 'min:0'],
            'low_stock_threshold' => ['required', 'numeric', 'min:0'],
            'add_packs' => ['nullable', 'numeric', 'min:0'],
            'expiry_date' => ['nullable', 'date'],
            'image' => ['nullable', 'image', 'max:4096'],
            'remove_image' => ['nullable', 'boolean'],
        ]);

        $conv = (float) $validated['conversion_factor'];
        $costPerPack = isset($validated['cost_per_pack']) && $validated['cost_per_pack'] !== null
            ? (float) $validated['cost_per_pack']
            : round((float) $inventoryItem->weighted_avg_cost * $conv, 2);
        $unitCost = $conv > 0 ? round($costPerPack / $conv, 6) : 0;
        $addPacks = max(0.0, (float) ($validated['add_packs'] ?? 0));

        $imageUrl = $inventoryItem->image_url;
        if ($request->boolean('remove_image')) {
            $imageUrl = null;
        } elseif ($request->hasFile('image')) {
            $imageUrl = $this->storeInventoryImage($request->file('image'));
        }

        DB::transaction(function () use ($inventoryItem, $validated, $imageUrl, $conv, $costPerPack, $unitCost, $addPacks, $user) {
            $oldUnitCost = (float) $inventoryItem->weighted_avg_cost;
            $oldPackCost = round($oldUnitCost * max(0.0001, (float) $inventoryItem->conversion_factor), 2);

            $inventoryItem->update([
                'name' => $validated['name'],
                'sku' => $validated['sku'] ?? null,
                'image_url' => $imageUrl,
                'kind' => $validated['kind'],
                'purchase_unit' => $validated['purchase_unit'],
                'recipe_unit' => $validated['recipe_unit'],
                'conversion_factor' => $conv,
                'weighted_avg_cost' => $unitCost,
                'low_stock_threshold' => (float) $validated['low_stock_threshold'],
            ]);

            if (abs($oldUnitCost - $unitCost) > 0.00001 || abs($oldPackCost - round($costPerPack, 2)) > 0.001) {
                InventoryPriceHistory::create([
                    'inventory_item_id' => $inventoryItem->id,
                    'old_unit_cost' => $oldUnitCost,
                    'new_unit_cost' => $unitCost,
                    'old_pack_cost' => $oldPackCost,
                    'new_pack_cost' => round($costPerPack, 2),
                    'source' => 'Manual Price Update',
                    'notes' => "Updated cost per {$inventoryItem->purchase_unit}",
                    'recorded_by' => $user->id,
                ]);
            }

            if ($addPacks > 0) {
                $addedQty = round($addPacks * $conv, 4);
                $inventoryItem->stock_qty = round((float) $inventoryItem->stock_qty + $addedQty, 4);
                $inventoryItem->save();

                InventoryBatch::create([
                    'inventory_item_id' => $inventoryItem->id,
                    'batch_code' => 'LOT-'.now()->format('Ymd-His'),
                    'packs_initial' => $addPacks,
                    'pack_size' => $conv,
                    'initial_qty' => $addedQty,
                    'remaining_qty' => $addedQty,
                    'cost_per_pack' => round($costPerPack, 2),
                    'unit_cost' => $unitCost,
                    'received_date' => now()->toDateString(),
                    'expiry_date' => $validated['expiry_date'] ?? null,
                    'status' => 'active',
                ]);

                StockMovement::create([
                    'inventory_item_id' => $inventoryItem->id,
                    'movement_type' => 'receipt',
                    'quantity_change' => $addedQty,
                    'unit_cost' => $unitCost,
                    'total_cost' => round($addPacks * $costPerPack, 2),
                    'business_date' => now()->toDateString(),
                    'source_type' => 'quick_restock',
                    'source_id' => $inventoryItem->id,
                    'notes' => "Added stock: {$addPacks} {$inventoryItem->purchase_unit} ({$addedQty} {$inventoryItem->recipe_unit})",
                    'recorded_by' => $user->id,
                ]);
            }
        });

        return back()->with('success', "Updated {$inventoryItem->name}.");
    }

    public function destroyItem(Request $request, InventoryItem $inventoryItem): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can delete inventory items.');
        }

        $name = $inventoryItem->name;
        $inUse = $inventoryItem->recipeIngredients()->exists()
            || ProductSize::where('finished_good_id', $inventoryItem->id)->exists()
            || $inventoryItem->movements()->exists();

        if ($inUse) {
            $inventoryItem->update(['is_active' => false]);

            return back()->with('success', "Archived {$name} from active inventory (history preserved).");
        }

        $inventoryItem->batches()->delete();
        $inventoryItem->delete();

        return back()->with('success', "Deleted {$name} from inventory.");
    }

    private function storeInventoryImage($file): string
    {
        $dir = public_path('uploads/inventory');
        if (! is_dir($dir)) {
            mkdir($dir, 0755, true);
        }
        $ext = $file->getClientOriginalExtension() ?: 'jpg';
        $filename = Str::uuid()->toString().'.'.strtolower($ext);
        $file->move($dir, $filename);

        return '/uploads/inventory/'.$filename;
    }

    public function storeProduct(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can add products and set prices.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'category' => ['required', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:500'],
            'prep_time' => ['nullable', 'string', 'max:40'],
            'status' => ['nullable', 'in:active,draft,testing'],
            'image' => ['nullable', 'image', 'max:4096'],
            'image_url' => ['nullable', 'string', 'max:500'],
            'sizes_json' => ['nullable', 'string'],
            'size_name' => ['nullable', 'string', 'max:40'],
            'selling_price' => ['nullable', 'numeric', 'min:0'],
        ]);

        $imageUrl = $validated['image_url'] ?? null;
        if ($request->hasFile('image')) {
            $imageUrl = $this->storeProductImage($request->file('image'));
        }

        $sizesPayload = $this->parseSizesPayload($validated);

        DB::transaction(function () use ($validated, $imageUrl, $sizesPayload) {
            $product = Product::create([
                'name' => $validated['name'],
                'category' => $validated['category'],
                'color_tag' => 'amber',
                'image_url' => $imageUrl,
                'description' => $validated['description'] ?? null,
                'prep_time' => $validated['prep_time'] ?? null,
                'status' => $validated['status'] ?? 'active',
                'is_active' => true,
            ]);

            $this->syncProductSizes($product, $sizesPayload);
        });

        return back()->with('success', "Product {$validated['name']} created and synced to Sales POS.");
    }

    public function updateProduct(Request $request, Product $product): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can configure products and recipes.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'category' => ['required', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:500'],
            'prep_time' => ['nullable', 'string', 'max:40'],
            'status' => ['nullable', 'in:active,draft,testing'],
            'image' => ['nullable', 'image', 'max:4096'],
            'image_url' => ['nullable', 'string', 'max:500'],
            'remove_image' => ['nullable', 'boolean'],
            'sizes_json' => ['required', 'string'],
        ]);

        $imageUrl = $product->image_url;
        if ($request->boolean('remove_image')) {
            $imageUrl = null;
        } elseif ($request->hasFile('image')) {
            $imageUrl = $this->storeProductImage($request->file('image'));
        } elseif (array_key_exists('image_url', $validated) && $validated['image_url'] !== null) {
            $imageUrl = $validated['image_url'] ?: null;
        }

        $sizesPayload = $this->parseSizesPayload($validated);

        DB::transaction(function () use ($product, $validated, $imageUrl, $sizesPayload) {
            $product->update([
                'name' => $validated['name'],
                'category' => $validated['category'],
                'image_url' => $imageUrl,
                'description' => $validated['description'] ?? null,
                'prep_time' => $validated['prep_time'] ?? null,
                'status' => $validated['status'] ?? 'active',
            ]);

            $this->syncProductSizes($product, $sizesPayload);
        });

        return back()->with('success', "Updated {$product->name}. Pricing and recipes are now live in Sales POS.");
    }

    public function destroyProduct(Request $request, Product $product): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can delete products.');
        }

        $name = $product->name;
        $sizeIds = $product->sizes()->pluck('id');
        $hasSales = $sizeIds->isNotEmpty()
            && DB::table('sale_items')->whereIn('product_size_id', $sizeIds)->exists();

        if ($hasSales) {
            $product->update(['is_active' => false]);
            $product->sizes()->update(['is_active' => false]);

            return back()->with('success', "Removed {$name} from active menu (sales history preserved).");
        }

        DB::transaction(function () use ($product, $sizeIds) {
            if ($sizeIds->isNotEmpty()) {
                RecipeIngredient::whereIn('product_size_id', $sizeIds)->delete();
                ProductSize::whereIn('id', $sizeIds)->delete();
            }
            $product->delete();
        });

        return back()->with('success', "Deleted {$name} from products.");
    }

    private function storeProductImage($file): string
    {
        $dir = public_path('uploads/products');
        if (! is_dir($dir)) {
            mkdir($dir, 0755, true);
        }
        $ext = $file->getClientOriginalExtension() ?: 'jpg';
        $filename = Str::uuid()->toString().'.'.strtolower($ext);
        $file->move($dir, $filename);

        return '/uploads/products/'.$filename;
    }

    private function parseSizesPayload(array $validated): array
    {
        if (! empty($validated['sizes_json'])) {
            $decoded = json_decode($validated['sizes_json'], true);
            if (is_array($decoded) && count($decoded) > 0) {
                return $decoded;
            }
        }

        return [[
            'size_name' => $validated['size_name'] ?? 'Regular',
            'selling_price' => (float) ($validated['selling_price'] ?? 100),
            'ingredients' => [],
        ]];
    }

    private function syncProductSizes(Product $product, array $sizesPayload): void
    {
        $keptSizeIds = [];

        foreach ($sizesPayload as $sizeData) {
            $sizeName = trim((string) ($sizeData['size_name'] ?? 'Regular'));
            if ($sizeName === '') {
                continue;
            }
            $sellingPrice = round(max(0, (float) ($sizeData['selling_price'] ?? 0)), 2);

            $size = null;
            if (! empty($sizeData['id'])) {
                $size = ProductSize::where('product_id', $product->id)
                    ->where('id', (int) $sizeData['id'])
                    ->first();
            }

            if ($size) {
                $size->update([
                    'size_name' => $sizeName,
                    'selling_price' => $sellingPrice,
                    'is_active' => true,
                ]);
            } else {
                $size = ProductSize::create([
                    'product_id' => $product->id,
                    'size_name' => $sizeName,
                    'selling_price' => $sellingPrice,
                    'is_active' => true,
                ]);
            }

            $keptSizeIds[] = $size->id;

            if ($size->finished_good_id !== null) {
                continue;
            }

            // Sync recipe ingredients for this size
            $ingredients = is_array($sizeData['ingredients'] ?? null) ? $sizeData['ingredients'] : [];
            $keptItemIds = [];

            foreach ($ingredients as $ing) {
                $invId = (int) ($ing['inventory_item_id'] ?? 0);
                $qty = (float) ($ing['quantity'] ?? 0);
                if ($invId <= 0 || $qty <= 0) {
                    continue;
                }
                RecipeIngredient::updateOrCreate(
                    [
                        'product_size_id' => $size->id,
                        'inventory_item_id' => $invId,
                    ],
                    ['quantity' => $qty]
                );
                $keptItemIds[] = $invId;
            }

            RecipeIngredient::where('product_size_id', $size->id)
                ->when(count($keptItemIds) > 0, fn ($q) => $q->whereNotIn('inventory_item_id', $keptItemIds))
                ->delete();
        }

        // Deactivate or delete sizes removed in the dialog
        $removedSizes = $product->sizes()->whereNotIn('id', $keptSizeIds)->get();
        foreach ($removedSizes as $removed) {
            $hasSales = DB::table('sale_items')->where('product_size_id', $removed->id)->exists();
            if ($hasSales) {
                $removed->update(['is_active' => false]);
            } else {
                $removed->recipeIngredients()->delete();
                $removed->delete();
            }
        }
    }

    public function saveRecipeIngredient(Request $request, ProductSize $productSize): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can edit recipes.');
        }
        if ($productSize->finished_good_id !== null) {
            return back()->with('error', 'Box sales deduct finished goods directly.');
        }

        $validated = $request->validate([
            'inventory_item_id' => ['required', 'exists:inventory_items,id'],
            'quantity' => ['required', 'numeric', 'min:0.0001'],
        ]);

        RecipeIngredient::updateOrCreate(
            [
                'product_size_id' => $productSize->id,
                'inventory_item_id' => $validated['inventory_item_id'],
            ],
            ['quantity' => (float) $validated['quantity']]
        );

        return back()->with('success', 'Recipe ingredient saved. Future sales will use the updated cost.');
    }

    public function receiveStock(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can receive stock.');
        }

        $validated = $request->validate([
            'inventory_item_id' => ['required', 'exists:inventory_items,id'],
            'purchase_qty' => ['required', 'numeric', 'min:0.0001'],
            'total_cost' => ['required', 'numeric', 'min:0'],
            'business_date' => ['required', 'date'],
            'payment_status' => ['required', 'in:paid,unpaid'],
            'payment_account_id' => ['nullable', 'required_if:payment_status,paid', 'exists:payment_accounts,id'],
            'shift_id' => ['nullable', 'exists:shifts,id'],
            'supplier_name' => ['nullable', 'string', 'max:120'],
            'reference_no' => ['nullable', 'string', 'max:60'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        // Auto-attach active shift if paid from drawer and no shift_id provided
        if ($validated['payment_status'] === 'paid' && empty($validated['shift_id'])) {
            $acc = PaymentAccount::find($validated['payment_account_id']);
            if ($acc && $acc->type === 'drawer') {
                $validated['shift_id'] = Shift::where('status', 'open')->latest('opened_at')->value('id');
            }
        }

        $receipt = $this->inventoryService->receiveStock($validated, $user);

        return back()->with('success', "Stock received ({$receipt->reference_no}). Inventory & weighted average cost updated.");
    }

    public function payReceipt(Request $request, StockReceipt $stockReceipt): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can pay stock payables.');
        }

        $validated = $request->validate([
            'payment_account_id' => ['required', 'exists:payment_accounts,id'],
            'date_paid' => ['required', 'date'],
        ]);

        $account = PaymentAccount::findOrFail($validated['payment_account_id']);
        $shiftId = $account->type === 'drawer' ? Shift::where('status', 'open')->latest('opened_at')->value('id') : null;

        $this->inventoryService->payStockReceipt($stockReceipt, $account, $validated['date_paid'], $shiftId, $user);

        return back()->with('success', "Paid stock receipt {$stockReceipt->reference_no}. Cash outflow recorded.");
    }

    public function recordWaste(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        $settings = ShopSetting::current();
        if (! $user->isOwner() && ! $settings->cashier_can_record_waste) {
            return back()->with('error', 'Only the Owner can record waste.');
        }

        $validated = $request->validate([
            'inventory_item_id' => ['required', 'exists:inventory_items,id'],
            'recipe_qty' => ['required', 'numeric', 'min:0.0001'],
            'business_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $item = InventoryItem::findOrFail($validated['inventory_item_id']);
        $this->inventoryService->recordWaste($item, (float) $validated['recipe_qty'], $validated['business_date'], $validated['notes'] ?? '', $user);

        return back()->with('success', "Recorded waste for {$item->name}.");
    }

    public function recordStockCount(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can record physical stock counts.');
        }

        $validated = $request->validate([
            'inventory_item_id' => ['required', 'exists:inventory_items,id'],
            'counted_qty' => ['required', 'numeric', 'min:0'],
            'business_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $item = InventoryItem::findOrFail($validated['inventory_item_id']);
        $this->inventoryService->recordStockCount($item, (float) $validated['counted_qty'], $validated['business_date'], $validated['notes'] ?? '', $user);

        return back()->with('success', "Updated stock count for {$item->name}.");
    }
}
