-- ============================================================================
-- TUKANG-IN MOBILE SERVICE ECOSYSTEM DATABASE SCHEMA
-- DBMS       : MySQL 8.0+ / MariaDB 10.4+ (Laragon Compatible)
-- Encoding   : utf8mb4_unicode_ci
-- Actors     : Admin (Dispatcher), Tukang (Mitra), Customer (Mahasiswa/Kos)
-- Note       : Master data seeded only; all transaction tables start CLEAN (0 rows)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `tukang_in`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `tukang_in`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `notifications`;
DROP TABLE IF EXISTS `warranty_claims`;
DROP TABLE IF EXISTS `reviews`;
DROP TABLE IF EXISTS `withdrawals`;
DROP TABLE IF EXISTS `wallet_mutations`;
DROP TABLE IF EXISTS `order_photos`;
DROP TABLE IF EXISTS `orders`;
DROP TABLE IF EXISTS `vouchers`;
DROP TABLE IF EXISTS `services`;
DROP TABLE IF EXISTS `tukang_profiles`;
DROP TABLE IF EXISTS `customer_profiles`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 1. USERS (Multi-Actor: admin, tukang, customer)
-- ----------------------------------------------------------------------------
CREATE TABLE `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_code` VARCHAR(20) NOT NULL,
  `role` ENUM('admin', 'tukang', 'customer') NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `title` VARCHAR(120) DEFAULT NULL,
  `email` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(30) DEFAULT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `area` VARCHAR(150) DEFAULT 'Malang Raya',
  `avatar_initials` VARCHAR(5) DEFAULT 'TI',
  `avatar_url` VARCHAR(255) DEFAULT NULL,
  `is_verified` TINYINT(1) NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_code` (`user_code`),
  UNIQUE KEY `uk_users_email` (`email`),
  KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. CUSTOMER PROFILES
-- ----------------------------------------------------------------------------
CREATE TABLE `customer_profiles` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `kos_address` VARCHAR(255) DEFAULT NULL,
  `room_number` VARCHAR(40) DEFAULT NULL,
  `address_landmark` VARCHAR(255) DEFAULT NULL,
  `default_payment_method` ENUM('qris', 'gopay', 'cod') NOT NULL DEFAULT 'qris',
  `whatsapp_notify` TINYINT(1) NOT NULL DEFAULT 1,
  `kos_coins` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_customer_profiles_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. TUKANG PROFILES
-- ----------------------------------------------------------------------------
CREATE TABLE `tukang_profiles` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `partner_code` VARCHAR(25) NOT NULL,
  `badge` ENUM('PRO', 'Teknisi', 'Mitra') NOT NULL DEFAULT 'PRO',
  `status` ENUM('standby', 'busy', 'offline') NOT NULL DEFAULT 'standby',
  `vehicle_info` VARCHAR(120) DEFAULT NULL,
  `specialty` VARCHAR(255) DEFAULT NULL,
  `skills_json` JSON DEFAULT NULL,
  `service_areas` VARCHAR(255) DEFAULT NULL,
  `base_rate` DECIMAL(12,2) NOT NULL DEFAULT 35000.00,
  `supports_moving` TINYINT(1) NOT NULL DEFAULT 0,
  `equipment` TEXT DEFAULT NULL,
  `tools_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `ktp_verified` TINYINT(1) NOT NULL DEFAULT 1,
  `skck_valid_until` DATE DEFAULT NULL,
  `rating_avg` DECIMAL(3,2) NOT NULL DEFAULT 5.00,
  `completed_tasks` INT UNSIGNED NOT NULL DEFAULT 0,
  `wallet_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `bank_code` VARCHAR(20) DEFAULT 'BCA',
  `bank_account_number` VARCHAR(50) DEFAULT NULL,
  `bank_account_holder` VARCHAR(120) DEFAULT NULL,
  `latitude` DECIMAL(10,7) DEFAULT NULL,
  `longitude` DECIMAL(10,7) DEFAULT NULL,
  `offline_reason` VARCHAR(255) DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uk_tukang_partner_code` (`partner_code`),
  KEY `idx_tukang_status` (`status`),
  KEY `idx_tukang_moving` (`supports_moving`),
  CONSTRAINT `fk_tukang_profiles_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. SERVICES CATALOG
-- ----------------------------------------------------------------------------
CREATE TABLE `services` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(50) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `category_tag` VARCHAR(50) NOT NULL,
  `description` VARCHAR(255) DEFAULT NULL,
  `base_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `icon` VARCHAR(50) DEFAULT 'handyman',
  `is_popular` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_services_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. VOUCHERS / PROMO
-- ----------------------------------------------------------------------------
CREATE TABLE `vouchers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(40) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `discount_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `max_discount_percent` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `min_order_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `valid_until` DATE DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_vouchers_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. ORDERS (TRANSAKSI UTAMA — EMPTY / 0 ROWS)
-- ----------------------------------------------------------------------------
CREATE TABLE `orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_code` VARCHAR(25) NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `tukang_id` BIGINT UNSIGNED DEFAULT NULL,
  `assigned_by_admin_id` BIGINT UNSIGNED DEFAULT NULL,
  `service_id` BIGINT UNSIGNED DEFAULT NULL,
  `service_title` VARCHAR(180) NOT NULL,
  `service_detail` VARCHAR(255) DEFAULT NULL,
  `service_mode` ENUM('pasang', 'bongkar', 'bongkar_pindah') NOT NULL DEFAULT 'pasang',
  `required_skills_json` JSON DEFAULT NULL,
  `dispatch_mode` ENUM('admin_assigned', 'tukang_claimed') NOT NULL DEFAULT 'admin_assigned',
  `scheduled_date` DATE DEFAULT NULL,
  `scheduled_slot` VARCHAR(60) DEFAULT NULL,
  `address` VARCHAR(255) NOT NULL,
  `room_number` VARCHAR(60) DEFAULT NULL,
  `room_position` VARCHAR(255) DEFAULT NULL,
  `latitude` DECIMAL(10,7) DEFAULT NULL,
  `longitude` DECIMAL(10,7) DEFAULT NULL,
  `guide_photo_url` VARCHAR(255) DEFAULT NULL,
  `before_photo_url` VARCHAR(255) DEFAULT NULL,
  `after_photo_url` VARCHAR(255) DEFAULT NULL,
  `proof_uploaded_at` TIMESTAMP NULL DEFAULT NULL,
  `tukang_live_lat` DECIMAL(10,7) DEFAULT NULL,
  `tukang_live_lng` DECIMAL(10,7) DEFAULT NULL,
  `tukang_dist_km` DECIMAL(6,2) DEFAULT NULL,
  `tukang_eta_min` SMALLINT UNSIGNED DEFAULT NULL,
  `tukang_arrived` TINYINT(1) NOT NULL DEFAULT 0,
  `tukang_nav_status` VARCHAR(180) DEFAULT NULL,
  `tukang_last_gps_at` TIMESTAMP NULL DEFAULT NULL,
  `dropoff_mode` ENUM('temu_langsung', 'titip_aman', 'jemput_simpan') NOT NULL DEFAULT 'temu_langsung',
  `moving_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `dropoff_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `insurance_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `insurance_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `notes` TEXT DEFAULT NULL,
  `status` ENUM('waiting', 'on_duty', 'arrived', 'completed', 'warranty', 'cancelled') NOT NULL DEFAULT 'waiting',
  `is_urgent` TINYINT(1) NOT NULL DEFAULT 0,
  `voucher_code` VARCHAR(40) DEFAULT NULL,
  `gross_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `discount_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `final_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `platform_fee_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '10% komisi platform Tukang-In',
  `tukang_net_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT '90% hak bersih tukang',
  `payment_method` ENUM('qris', 'gopay', 'cod') NOT NULL DEFAULT 'qris',
  `payment_status` ENUM('unpaid', 'paid', 'refunded') NOT NULL DEFAULT 'unpaid',
  `cancel_reason` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `assigned_at` TIMESTAMP NULL DEFAULT NULL,
  `arrived_at` TIMESTAMP NULL DEFAULT NULL,
  `completed_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_orders_code` (`order_code`),
  KEY `idx_orders_status` (`status`),
  KEY `idx_orders_service_mode` (`service_mode`),
  KEY `idx_orders_scheduled_date` (`scheduled_date`),
  KEY `idx_orders_customer` (`customer_id`),
  KEY `idx_orders_tukang` (`tukang_id`),
  CONSTRAINT `fk_orders_customer` FOREIGN KEY (`customer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_orders_tukang` FOREIGN KEY (`tukang_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_orders_admin` FOREIGN KEY (`assigned_by_admin_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_orders_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. ORDER PHOTOS (DOKUMENTASI CHECK-IN, HASIL, KLAIM — EMPTY)
-- ----------------------------------------------------------------------------
CREATE TABLE `order_photos` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `photo_type` ENUM('guide', 'checkin', 'before', 'after', 'claim') NOT NULL DEFAULT 'after',
  `file_url` VARCHAR(255) NOT NULL,
  `uploaded_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order_photos_order` (`order_id`),
  CONSTRAINT `fk_order_photos_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. WALLET MUTATIONS (MUTASI DOMPET TUKANG — EMPTY)
-- ----------------------------------------------------------------------------
CREATE TABLE `wallet_mutations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mutation_code` VARCHAR(30) NOT NULL,
  `tukang_id` BIGINT UNSIGNED NOT NULL,
  `order_id` BIGINT UNSIGNED DEFAULT NULL,
  `type` ENUM('income', 'withdraw', 'bonus', 'compensation') NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `subtitle` VARCHAR(255) DEFAULT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `tag` VARCHAR(50) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_mutations_code` (`mutation_code`),
  KEY `idx_mutations_tukang` (`tukang_id`),
  CONSTRAINT `fk_mutations_tukang` FOREIGN KEY (`tukang_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mutations_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. WITHDRAWALS (PENARIKAN SALDO TUKANG — EMPTY)
-- ----------------------------------------------------------------------------
CREATE TABLE `withdrawals` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `withdraw_code` VARCHAR(30) NOT NULL,
  `tukang_id` BIGINT UNSIGNED NOT NULL,
  `bank_code` VARCHAR(20) NOT NULL,
  `bank_account_number` VARCHAR(50) NOT NULL,
  `bank_account_holder` VARCHAR(120) NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `status` ENUM('pending', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  `requested_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `processed_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_withdrawals_code` (`withdraw_code`),
  KEY `idx_withdrawals_tukang` (`tukang_id`),
  CONSTRAINT `fk_withdrawals_tukang` FOREIGN KEY (`tukang_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. REVIEWS (ULASAN CUSTOMER — EMPTY)
-- ----------------------------------------------------------------------------
CREATE TABLE `reviews` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `tukang_id` BIGINT UNSIGNED NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL,
  `comment` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_reviews_order` (`order_id`),
  KEY `idx_reviews_tukang` (`tukang_id`),
  CONSTRAINT `fk_reviews_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reviews_customer` FOREIGN KEY (`customer_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reviews_tukang` FOREIGN KEY (`tukang_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. WARRANTY CLAIMS (KLAIM GARANSI 48 JAM — EMPTY)
-- ----------------------------------------------------------------------------
CREATE TABLE `warranty_claims` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `issue_type` VARCHAR(120) NOT NULL,
  `notes` TEXT NOT NULL,
  `status` ENUM('open', 'in_progress', 'resolved', 'rejected') NOT NULL DEFAULT 'open',
  `revisit_schedule` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resolved_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_claims_order` (`order_id`),
  CONSTRAINT `fk_claims_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_claims_customer` FOREIGN KEY (`customer_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. NOTIFICATIONS (EMPTY)
-- ----------------------------------------------------------------------------
CREATE TABLE `notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED DEFAULT NULL,
  `order_id` BIGINT UNSIGNED DEFAULT NULL,
  `target_role` ENUM('admin', 'tukang', 'customer') NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `body` TEXT NOT NULL,
  `type` ENUM('urgent', 'info', 'success', 'assigned', 'completed') NOT NULL DEFAULT 'info',
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `popup_shown` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notif_role_read` (`target_role`, `is_read`),
  KEY `idx_notif_order` (`order_id`),
  CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_notif_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- MASTER DATA SEEDING (AKUN 3 AKTOR, LAYANAN & VOUCHER — TANPA TRANSAKSI)
-- ============================================================================

INSERT INTO `users` (`user_code`, `role`, `name`, `title`, `email`, `phone`, `password_hash`, `area`, `avatar_initials`) VALUES
  ('ADM-001', 'admin', 'Raka Pratama', 'Admin / Dispatcher Lead', 'admin@tukangin.id', '081234567890', 'admin123', 'Malang Raya', 'RP'),
  ('TKG-001', 'tukang', 'Pak Joko Santoso', 'Pro Tukang', 'joko@tukangin.id', '082144556677', 'tukang123', 'Lowokwaru', 'PJ'),
  ('TKG-002', 'tukang', 'Mas Dimas Ardi', 'Teknisi Tukang', 'dimas@tukangin.id', '082233445566', 'tukang123', 'Sigura-gura', 'MD'),
  ('TKG-003', 'tukang', 'Pak Slamet Raharjo', 'Pro Tukang', 'slamet@tukangin.id', '081299887766', 'tukang123', 'Dinoyo / ITN', 'SR'),
  ('TKG-004', 'tukang', 'Mas Bayu Pratama', 'Pro Tukang', 'bayu@tukangin.id', '081355667788', 'tukang123', 'Lowokwaru', 'BP'),
  ('TKG-005', 'tukang', 'Mas Rian Hidayat', 'Mitra Tukang', 'rian@tukangin.id', '085612349876', 'tukang123', 'Suhat', 'RH'),
  ('CST-001', 'customer', 'Nadia Safitri', 'Pelanggan Terverifikasi', 'nadia@tukangin.id', '085711223344', 'customer123', 'Kos Melati Indah, Jl. Gajayana No. 15B', 'NS');

INSERT INTO `customer_profiles` (`user_id`, `kos_address`, `room_number`, `address_landmark`, `default_payment_method`, `whatsapp_notify`, `kos_coins`)
SELECT `id`, 'Kos Melati Indah, Jl. Gajayana No. 15B, Malang', 'Kamar 204', 'Bel dekat tangga samping parkir motor', 'qris', 1, 0
FROM `users` WHERE `user_code` = 'CST-001';

INSERT INTO `tukang_profiles` (`user_id`, `partner_code`, `badge`, `status`, `vehicle_info`, `specialty`, `skills_json`, `service_areas`, `base_rate`, `supports_moving`, `equipment`, `tools_count`, `ktp_verified`, `skck_valid_until`, `rating_avg`, `completed_tasks`, `wallet_balance`, `bank_code`, `bank_account_number`, `bank_account_holder`, `latitude`, `longitude`)
SELECT `id`, '#TK-0842', 'PRO', 'standby', 'Honda Supra X • N 4521 AB', 'Pasang & Rakit, Bongkar Barang, Ngebor Dinding', JSON_ARRAY('Pasang & Rakit', 'Bongkar Barang', 'Paku & Gantung', 'Ngebor Dinding'), 'Lowokwaru (UB/UM), Sigura-gura, Dinoyo / ITN', 35000.00, 1, 'Obeng Cordless 18V, Bor Bosch, Palu Karet, Tangga Lipat 2m', 9, 1, '2026-11-30', 5.00, 0, 0.00, 'BCA', '812-004-9812', 'Joko Santoso', -7.9522000, 112.6135000
FROM `users` WHERE `user_code` = 'TKG-001';

INSERT INTO `tukang_profiles` (`user_id`, `partner_code`, `badge`, `status`, `vehicle_info`, `specialty`, `skills_json`, `service_areas`, `base_rate`, `supports_moving`, `equipment`, `tools_count`, `ktp_verified`, `skck_valid_until`, `rating_avg`, `completed_tasks`, `wallet_balance`, `bank_code`, `bank_account_number`, `bank_account_holder`, `latitude`, `longitude`)
SELECT `id`, '#TK-0843', 'Teknisi', 'standby', 'Yamaha Jupiter • N 2988 CD', 'Listrik Ringan, Perpipaan & Keran, Genteng & Talang', JSON_ARRAY('Listrik Ringan', 'Perpipaan & Keran', 'Genteng & Talang'), 'Sigura-gura, Lowokwaru (UB/UM), Sukun', 30000.00, 0, 'Tespen Digital, Tang Kombinasi, Kunci Inggris, Isolasi', 8, 1, '2026-10-31', 5.00, 0, 0.00, 'BRI', '0041-01-029881', 'Dimas Ardi', -7.9585000, 112.6078000
FROM `users` WHERE `user_code` = 'TKG-002';

INSERT INTO `tukang_profiles` (`user_id`, `partner_code`, `badge`, `status`, `vehicle_info`, `specialty`, `skills_json`, `service_areas`, `base_rate`, `supports_moving`, `equipment`, `tools_count`, `ktp_verified`, `skck_valid_until`, `rating_avg`, `completed_tasks`, `wallet_balance`, `bank_code`, `bank_account_number`, `bank_account_holder`, `latitude`, `longitude`)
SELECT `id`, '#TK-0844', 'PRO', 'standby', 'Honda Beat • N 3110 XY', 'Angkut & Pindahan, Bongkar Barang, Pasang & Rakit', JSON_ARRAY('Angkut & Pindahan', 'Bongkar Barang', 'Pasang & Rakit'), 'Dinoyo / ITN, Lowokwaru (UB/UM), Suhat', 45000.00, 1, 'Siap Tali Tambang, Troli Lipat, Bubble Wrap', 10, 1, '2026-12-31', 5.00, 0, 0.00, 'BCA', '812-009-3110', 'Slamet Raharjo', -7.9430000, 112.6090000
FROM `users` WHERE `user_code` = 'TKG-003';

INSERT INTO `tukang_profiles` (`user_id`, `partner_code`, `badge`, `status`, `vehicle_info`, `specialty`, `skills_json`, `service_areas`, `base_rate`, `supports_moving`, `equipment`, `tools_count`, `ktp_verified`, `skck_valid_until`, `rating_avg`, `completed_tasks`, `wallet_balance`, `bank_code`, `bank_account_number`, `bank_account_holder`, `latitude`, `longitude`)
SELECT `id`, '#TK-0845', 'PRO', 'standby', 'Honda Vario 125 • N 5120 EF', 'Ngebor Dinding, Perpipaan & Keran, Genteng & Talang', JSON_ARRAY('Ngebor Dinding', 'Paku & Gantung', 'Perpipaan & Keran', 'Genteng & Talang', 'Pasang & Rakit'), 'Lowokwaru (UB/UM), Suhat, Blimbing', 35000.00, 0, 'Bor Impact 13mm, Kunci Pipa, Obeng Set Lengkap', 11, 1, '2026-12-15', 5.00, 0, 0.00, 'MDR', '144-00-512099', 'Bayu Pratama', -7.9498000, 112.6164000
FROM `users` WHERE `user_code` = 'TKG-004';

INSERT INTO `tukang_profiles` (`user_id`, `partner_code`, `badge`, `status`, `vehicle_info`, `specialty`, `skills_json`, `service_areas`, `base_rate`, `supports_moving`, `equipment`, `tools_count`, `ktp_verified`, `skck_valid_until`, `rating_avg`, `completed_tasks`, `wallet_balance`, `bank_code`, `bank_account_number`, `bank_account_holder`, `latitude`, `longitude`, `offline_reason`)
SELECT `id`, '#TK-0846', 'Mitra', 'offline', 'Suzuki Nex • N 6640 PP', 'Cat & Dinding, Paku & Gantung', JSON_ARRAY('Cat & Dinding', 'Paku & Gantung', 'Genteng & Talang'), 'Suhat, Blimbing, Klojen', 40000.00, 0, 'Roll Cat, Kuas Set, Terpal Pelindung Lantai', 6, 1, '2026-09-30', 5.00, 0, 0.00, 'DANA', '085612349876', 'Rian Hidayat', -7.9465000, 112.6220000, 'Izin shift malam • Kembali online besok 08:00 WIB'
FROM `users` WHERE `user_code` = 'TKG-005';

INSERT INTO `services` (`slug`, `name`, `category_tag`, `description`, `base_price`, `icon`, `is_popular`) VALUES
  ('rakit', 'Rakit Meja & Lemari', 'DIY Setup', 'Pasang & bongkar meja belajar, lemari, rak furnitur knock-down', 35000.00, 'table_restaurant', 1),
  ('angkut', 'Angkut & Pindahan', 'Angkut', 'Angkat kasur springbed, kardus & koper kos', 45000.00, 'local_shipping', 0),
  ('bor', 'Bor Dinding & Rak', 'Instalasi', 'Pasang ambalan, cermin, colokan kabel rapi', 25000.00, 'carpenter', 0),
  ('custom', 'Bantuan Lainnya', 'Custom', 'Ganti lampu plafon, keran bocor, kuras bak', 30000.00, 'tune', 0);

INSERT INTO `vouchers` (`code`, `title`, `discount_amount`, `max_discount_percent`, `min_order_amount`, `valid_until`) VALUES
  ('MAHASISWABARU', 'Diskon Mahasiswa Baru Malang s/d 40%', 12000.00, 40, 25000.00, '2026-12-31'),
  ('KOSHEMAT10', 'Potongan Rp10.000 Area Malang Raya', 10000.00, 30, 30000.00, '2026-12-31');
