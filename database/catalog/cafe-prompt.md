# Café inventory and POS catalog prompt

## Project context

This Laravel POS stores menu names in `products`, sale prices in `product_sizes`, and inventory SKUs, balances, reorder thresholds and weighted-average costs in `inventory_items`. Recipe rows join a product size to an inventory item. Checkout multiplies each recipe quantity by the order count and passes the deduction through FIFO batches. Box sizes reference inventory through `product_sizes.finished_good_id`. Checkout costs and deducts one finished-good box per unit sold.

The companion `database/catalog/cafe-reference.sql` is a standalone SQLite reference catalog. Run it once in a fresh database with foreign keys enabled. Run `php artisan db:seed --class=CafeCatalogSeeder` after migrations to import the catalog into the configured Laravel database. Existing SKUs retain their stock balances and costs. The stock and prices are illustrative opening values in Philippine pesos.

## Reusable prompt

Act as a café inventory and POS database architect. Produce a complete SQLite script containing table definitions and INSERT statements for a takeaway café. Use Philippine pesos (PHP), numeric prices, and unit costs with enough decimal places for grams and millilitres. Use stable text IDs and enforce foreign keys. Omit image fields and assets. The operator will add photos manually.

Generate exactly 12 saleable items, with one serving size and price per item.

| Category | Menu | Sale unit |
| --- | --- | --- |
| Coffee | Cappuccino, Mocha Latte, Americano, Caramel Macchiato, Spanish Latte, Matcha Espresso | One hot drink in a 12 oz cup |
| Soda Mix | Green Apple Soda, Strawberry Lemon Soda | One iced drink in a 16 oz cup |
| Snack | French Fries, Nachos | One tray |
| Cake | Chocolate Cake | One unopened supplier box |
| Bread | Milk Bread Rolls | One unopened supplier box |

Return four related tables in dependency order.

1. **Raw ingredients and packaging** — `ingredient_id, name, category, unit, stock_qty, reorder_level, unit_cost`. Use one row per distinct input. Measure solids and ice in g, liquids in ml, and disposable packaging in pcs. Express opening stock, reorder level, unit cost and deductions in the same unit. Include brewing water, fry oil consumed per portion, seasonings and packaging used in service.
2. **Finished goods** — `product_id, name, category, unit, stock_qty, reorder_level, cost_per_box, selling_price`. Use whole boxes for purchases, opening stock and sales. Both prices refer to one box.
3. **Menu** — `menu_id, name, category, type, selling_price, product_id`. Use `Made-to-Order` for the ten prepared items. Use `Buy-and-Sell` for cake and bread, with a unique foreign key to the matching finished good. The menu price must match the finished-good sale price. Leave this foreign key null for prepared items.
4. **Bill of materials** — `menu_id, ingredient_id, qty_deducted_per_order`. Use a unique pair of menu and ingredient IDs and a positive quantity per single order. Include one matching cup and lid per drink, one straw per soda, and one tray per snack. Record the ingredients consumed for a shot of espresso, including water. Keep finished goods out of this table. Selling one box consumes exactly one matching finished-good box and uses its per-box cost.

Use realistic sample prices and opening stock. Validate that every reference resolves, every prepared item has a complete BOM, both finished goods have zero BOM rows, and a two-serving order doubles all deductions. Keep the script independent of existing operational tables and historical sales.
