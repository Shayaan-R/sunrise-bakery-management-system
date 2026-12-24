-- Stock can never be stored below zero. The services already refuse it; these checks are the database's own
-- guarantee, so no code path (or a bug in one) can save a negative balance. Enforced by MySQL 8.0.16+ and MariaDB 10.2+.
ALTER TABLE `products` ADD CONSTRAINT `products_stock_qty_not_negative` CHECK (`stock_qty` >= 0);
ALTER TABLE `ingredients` ADD CONSTRAINT `ingredients_current_qty_not_negative` CHECK (`current_qty` >= 0);
ALTER TABLE `ingredient_batches` ADD CONSTRAINT `ingredient_batches_quantity_remaining_not_negative` CHECK (`quantity_remaining` >= 0);
