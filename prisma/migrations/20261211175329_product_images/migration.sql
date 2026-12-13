-- AlterTable
ALTER TABLE `products` ADD COLUMN `image_updated_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `product_images` (
    `product_id` INTEGER NOT NULL,
    `mime_type` VARCHAR(30) NOT NULL,
    `data` MEDIUMBLOB NOT NULL,

    PRIMARY KEY (`product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
