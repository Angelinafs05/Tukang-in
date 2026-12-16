# Tukang-In — Platform Jasa Pasang & Bongkar Anak Kos (Malang Raya)

Aplikasi web *mobile-first* dengan 3 aktor (**Admin / Dispatcher**, **Tukang**, dan **Customer**) dilengkapi peta interaktif **OpenStreetMap (Leaflet + OSRM)** serta database **MySQL/MariaDB**.

## Fitur Utama

### 1. Portal Login & Registrasi ([`index.html`](index.html))
- Login terpadu untuk 3 aktor (**Admin**, **Tukang**, **Customer**) dengan pengisian otomatis kredensial akun sesuai peran yang dipilih.
- Registrasi **Customer** & registrasi detail **Tukang** (keahlian, area layanan, tarif dasar, peralatan, kendaraan).

### 2. Dashboard Admin / Dispatcher ([`admin/dashboard.html`](admin/dashboard.html), [`admin/order-detail.html`](admin/order-detail.html))
- Live Radar OpenStreetMap Malang Raya & monitoring status tukang.
- Halaman rincian pesanan khusus untuk menugaskan tukang sesuai kecocokan keahlian (*skill-matching*).
- Riwayat Order & Audit lengkap dengan verifikasi foto dokumentasi hasil kerja.
- Kelola daftar Tukang & verifikasi pendaftaran tukang baru.

### 3. Dashboard Tukang ([`tukang/dashboard.html`](tukang/dashboard.html))
- Mode Online/Offline & **Bursa Order** (*Hybrid Dispatch* sesuai keahlian).
- **Navigasi First-Person 3D OpenStreetMap (OSRM)** di dalam aplikasi: rute jalan raya asli, petunjuk belok, peta otomatis berputar mengikuti arah gerak tukang (*auto heading-up*), kontrol putar bebas 360° & kompas, serta sinkronisasi GPS real-time ke Customer.
- Unggah wajib foto bukti **Sebelum & Sesudah Pasang** + pelunasan QRIS/COD.
- Riwayat pekerjaan, dompet pendapatan (bagi hasil 90%), dan profil tukang.

### 4. Dashboard Customer ([`customer/dashboard.html`](customer/dashboard.html), [`customer/layanan.html`](customer/layanan.html), [`customer/pesan.html`](customer/pesan.html))
- Katalog layanan Pasang, Bongkar, & Bongkar+Pindah dengan formulir pemesanan 3 langkah (foto panduan barang, jadwal & pin peta OpenStreetMap, opsi akses/titip aman & proteksi asuransi).
- Pop-up notifikasi real-time saat tukang ditugaskan (nama, nomor telepon, kendaraan, live tracking peta) dan saat pekerjaan selesai beserta **dokumentasi foto Sebelum & Sesudah** yang bisa diperbesar.
- Tab Pesanan (Berlangsung & Riwayat + Rating), Pusat Bantuan & Klaim Garansi 48 Jam, serta Profil.

## Struktur Folder
- `index.html` — Halaman Login & Registrasi
- `admin/` — Halaman Admin Control Center & Detail Penugasan Order
- `tukang/` — Halaman Tugas Aktif, Bursa, Navigasi, Riwayat & Pendapatan Tukang
- `customer/` — Halaman Beranda, Katalog Layanan, Pemesanan 3 Langkah, Pesanan, Bantuan & Profil Customer
- `assets/` — CSS (`mobile-app.css`) & JS (`auth.js`, `admin-data.js`, `osm-map.js`, `admin-app.js`, `tukang-app.js`, `customer-app.js`, dll.)
- `api/` — Konfigurasi koneksi PDO MySQL (`config.php`)
- `database/` — Skema SQL (`tukang_in.sql`) & skrip instalasi (`install.php`)

## Cara Menjalankan di Lokal (Laragon)
1. Letakkan proyek di folder `www` Laragon (contoh: `c:\laragon\www\TungkangIn`).
2. Jalankan Apache & MySQL di Laragon.
3. Pasang database `tukang_in`:
   ```bash
   php database/install.php
   ```
4. Buka di browser: `http://localhost/TungkangIn/`
