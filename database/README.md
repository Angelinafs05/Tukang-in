# Database Tukang-In (`tukang_in`)

Folder ini berisi skema database MySQL/MariaDB lengkap beserta skrip instalasi otomatis untuk sistem **Tukang-In**.

## Isi Folder
- [`tukang_in.sql`](tukang_in.sql) — Skema lengkap 12 tabel (termasuk profil 3 aktor, katalog layanan, voucher, pesanan 3-langkah, pelacakan GPS live OpenStreetMap, foto dokumentasi Sebelum/Sesudah, dompet tukang, ulasan, garansi 48 jam, dan notifikasi) + *seeding* data master (7 akun user, 4 layanan utama, 2 voucher; 0 data transaksi dummy).
- [`install.php`](install.php) — Skrip PHP PDO untuk langsung membuat & mengisi database `tukang_in` di Laragon.

## Cara Import Database

### Opsi 1 — Otomatis via Terminal / Laragon
Pastikan MySQL di Laragon sudah menyala, lalu jalankan:
```bash
php database/install.php
```
Atau buka di browser: `http://localhost/TungkangIn/database/install.php`

### Opsi 2 — Manual via phpMyAdmin / HeidiSQL
1. Buka **phpMyAdmin** (`http://localhost/phpmyadmin`) atau **HeidiSQL**.
2. Klik tab **Import**.
3. Pilih file `database/tukang_in.sql` lalu klik **Go / Execute**.
4. Database `tukang_in` beserta 12 tabel dan data master akan otomatis terbuat.

## Konfigurasi Koneksi
Koneksi database diatur di [`../api/config.php`](../api/config.php) dengan default Laragon (`host: 127.0.0.1`, `port: 3306`, `db: tukang_in`, `user: root`, `pass: ""`).
