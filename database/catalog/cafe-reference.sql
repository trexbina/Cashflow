-- PHP sample prices. Run once in an empty reference schema.

PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;

CREATE TABLE ref_cafe_ingredients (
    ingredient_id VARCHAR(24) PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    category VARCHAR(32) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    stock_qty DECIMAL(12,4) NOT NULL,
    reorder_level DECIMAL(12,4) NOT NULL,
    unit_cost DECIMAL(12,4) NOT NULL
);

CREATE TABLE ref_cafe_finished_goods (
    product_id VARCHAR(24) PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    category VARCHAR(32) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    stock_qty DECIMAL(12,4) NOT NULL,
    reorder_level DECIMAL(12,4) NOT NULL,
    cost_per_box DECIMAL(12,4) NOT NULL,
    selling_price DECIMAL(12,4) NOT NULL
);

CREATE TABLE ref_cafe_menu (
    menu_id VARCHAR(24) PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    category VARCHAR(32) NOT NULL,
    type VARCHAR(20) NOT NULL,
    selling_price DECIMAL(12,4) NOT NULL,
    product_id VARCHAR(24) UNIQUE,
    FOREIGN KEY (product_id) REFERENCES ref_cafe_finished_goods(product_id)
);

CREATE TABLE ref_cafe_bom (
    menu_id VARCHAR(24) NOT NULL,
    ingredient_id VARCHAR(24) NOT NULL,
    qty_deducted_per_order DECIMAL(12,4) NOT NULL,
    PRIMARY KEY (menu_id, ingredient_id),
    FOREIGN KEY (menu_id) REFERENCES ref_cafe_menu(menu_id),
    FOREIGN KEY (ingredient_id) REFERENCES ref_cafe_ingredients(ingredient_id)
);

INSERT INTO ref_cafe_ingredients (ingredient_id, name, category, unit, stock_qty, reorder_level, unit_cost) VALUES
    ('BEANS', 'Espresso beans', 'Coffee', 'g', 5000, 1000, 0.85),
    ('WATER', 'Filtered water', 'Beverage', 'ml', 30000, 5000, 0.002),
    ('MILK', 'Fresh milk', 'Dairy', 'ml', 20000, 4000, 0.09),
    ('CHOCO', 'Chocolate sauce', 'Sauce', 'ml', 1500, 300, 0.24),
    ('CARAMEL', 'Caramel sauce', 'Sauce', 'ml', 1500, 300, 0.24),
    ('VANILLA', 'Vanilla syrup', 'Syrup', 'ml', 1000, 200, 0.22),
    ('COND', 'Sweetened condensed milk', 'Dairy', 'g', 2000, 400, 0.12),
    ('MATCHA', 'Matcha powder', 'Tea', 'g', 500, 100, 3),
    ('SODA', 'Soda water', 'Beverage', 'ml', 12000, 2400, 0.04),
    ('APPLE', 'Green apple syrup', 'Syrup', 'ml', 1000, 200, 0.25),
    ('BERRY', 'Strawberry syrup', 'Syrup', 'ml', 1000, 200, 0.25),
    ('LEMON', 'Lemon juice', 'Juice', 'ml', 500, 100, 0.18),
    ('ICE', 'Ice', 'Beverage', 'g', 10000, 2000, 0.004),
    ('FRIES', 'Frozen fries', 'Snack', 'g', 5000, 1000, 0.14),
    ('OIL', 'Frying oil', 'Cooking', 'ml', 3000, 600, 0.12),
    ('SALT', 'Fine salt', 'Seasoning', 'g', 500, 100, 0.03),
    ('CHIPS', 'Tortilla chips', 'Snack', 'g', 3000, 600, 0.24),
    ('CHEESE', 'Cheese sauce', 'Sauce', 'g', 2000, 400, 0.2),
    ('HCUP', 'Hot cup 12 oz', 'Packaging', 'pcs', 300, 60, 2.5),
    ('HLID', 'Hot lid 12 oz', 'Packaging', 'pcs', 300, 60, 1.25),
    ('CCUP', 'Cold cup 16 oz', 'Packaging', 'pcs', 200, 40, 3),
    ('CLID', 'Cold lid 16 oz', 'Packaging', 'pcs', 200, 40, 1.5),
    ('STRAW', 'Drinking straw', 'Packaging', 'pcs', 200, 40, 0.65),
    ('TRAY', 'Snack tray', 'Packaging', 'pcs', 200, 40, 2.5);

INSERT INTO ref_cafe_finished_goods (product_id, name, category, unit, stock_qty, reorder_level, cost_per_box, selling_price) VALUES
    ('CAKE', 'Chocolate Cake', 'Cake', 'box', 6, 2, 480, 720),
    ('BREAD', 'Milk Bread Rolls', 'Bread', 'box', 10, 3, 120, 180);

INSERT INTO ref_cafe_menu (menu_id, name, category, type, selling_price, product_id) VALUES
    ('CAP', 'Cappuccino', 'Coffee', 'Made-to-Order', 105, NULL),
    ('MOCHA', 'Mocha Latte', 'Coffee', 'Made-to-Order', 125, NULL),
    ('AMER', 'Americano', 'Coffee', 'Made-to-Order', 85, NULL),
    ('MAC', 'Caramel Macchiato', 'Coffee', 'Made-to-Order', 135, NULL),
    ('SPAN', 'Spanish Latte', 'Coffee', 'Made-to-Order', 130, NULL),
    ('MAT', 'Matcha Espresso', 'Coffee', 'Made-to-Order', 145, NULL),
    ('GAS', 'Green Apple Soda', 'Soda Mix', 'Made-to-Order', 95, NULL),
    ('SLS', 'Strawberry Lemon Soda', 'Soda Mix', 'Made-to-Order', 105, NULL),
    ('FR', 'French Fries', 'Snack', 'Made-to-Order', 80, NULL),
    ('NA', 'Nachos', 'Snack', 'Made-to-Order', 95, NULL),
    ('BOX-CAKE', 'Chocolate Cake', 'Cake', 'Buy-and-Sell', 720, 'CAKE'),
    ('BOX-BREAD', 'Milk Bread Rolls', 'Bread', 'Buy-and-Sell', 180, 'BREAD');

INSERT INTO ref_cafe_bom (menu_id, ingredient_id, qty_deducted_per_order) VALUES
    ('CAP', 'BEANS', 18),
    ('CAP', 'WATER', 45),
    ('CAP', 'MILK', 160),
    ('CAP', 'HCUP', 1),
    ('CAP', 'HLID', 1),
    ('MOCHA', 'BEANS', 18),
    ('MOCHA', 'WATER', 45),
    ('MOCHA', 'MILK', 200),
    ('MOCHA', 'CHOCO', 25),
    ('MOCHA', 'HCUP', 1),
    ('MOCHA', 'HLID', 1),
    ('AMER', 'BEANS', 18),
    ('AMER', 'WATER', 245),
    ('AMER', 'HCUP', 1),
    ('AMER', 'HLID', 1),
    ('MAC', 'BEANS', 18),
    ('MAC', 'WATER', 45),
    ('MAC', 'MILK', 190),
    ('MAC', 'VANILLA', 12),
    ('MAC', 'CARAMEL', 15),
    ('MAC', 'HCUP', 1),
    ('MAC', 'HLID', 1),
    ('SPAN', 'BEANS', 18),
    ('SPAN', 'WATER', 45),
    ('SPAN', 'MILK', 180),
    ('SPAN', 'COND', 28),
    ('SPAN', 'HCUP', 1),
    ('SPAN', 'HLID', 1),
    ('MAT', 'BEANS', 18),
    ('MAT', 'WATER', 85),
    ('MAT', 'MILK', 160),
    ('MAT', 'MATCHA', 4),
    ('MAT', 'HCUP', 1),
    ('MAT', 'HLID', 1),
    ('GAS', 'SODA', 240),
    ('GAS', 'APPLE', 30),
    ('GAS', 'ICE', 120),
    ('GAS', 'CCUP', 1),
    ('GAS', 'CLID', 1),
    ('GAS', 'STRAW', 1),
    ('SLS', 'SODA', 230),
    ('SLS', 'BERRY', 25),
    ('SLS', 'LEMON', 15),
    ('SLS', 'ICE', 120),
    ('SLS', 'CCUP', 1),
    ('SLS', 'CLID', 1),
    ('SLS', 'STRAW', 1),
    ('FR', 'FRIES', 150),
    ('FR', 'OIL', 12),
    ('FR', 'SALT', 1),
    ('FR', 'TRAY', 1),
    ('NA', 'CHIPS', 85),
    ('NA', 'CHEESE', 45),
    ('NA', 'TRAY', 1);

COMMIT;
