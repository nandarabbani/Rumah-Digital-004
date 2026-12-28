# Penjelasan Struktur Folder dan File Proyek

Dokumen ini menjelaskan fungsi setiap folder, fungsi setiap file, serta bagaimana seluruh file saling terhubung pada aplikasi **Karang Taruna RT 004 (PHP Native + MySQL)**.

---

## 1. Peta Struktur Folder Lengkap

```text
karang-taruna-rt-004/
│
├── index.php                  # Halaman utama portal warga (merangkai header, konten, footer)
├── .htaccess                  # Mengatur keamanan Apache (menonaktifkan directory listing)
├── README.md                  # Ringkasan proyek dan langkah cepat menjalankan di XAMPP
│
├── config/
│   ├── config.php             # Pusat konfigurasi DB PDO, session, CSRF, RBAC, rate limit, upload
│   └── .htaccess              # Memblokir akses browser langsung ke folder config/
│
├── includes/
│   ├── header.php             # Komponen <head> dan header navbar navigasi halaman publik
│   ├── footer.php             # Komponen footer, modal global, injeksi CSRF, dan load site.js
│   └── functions.php          # Fungsi pembantu HTML PHP (escape XSS e(), token donasi)
│
├── css/
│   ├── style.css              # Stylesheet halaman publik warga (index.php)
│   └── admin.css              # Stylesheet halaman login, setup, dan dashboard admin
│
├── js/
│   └── site.js                # Script interaksi halaman publik warga (fetch API, modal, form)
│
├── admin/
│   ├── index.php              # Halaman Login, Setup Admin, dan Dashboard Pengelola
│   └── admin.js               # Script interaksi dashboard admin, tab RBAC, dan CRUD modal
│
├── assets/
│   └── logo-kartar.jpeg       # Logo Karang Taruna RT 004 RW 001 untuk header publik & admin
│
├── api/
│   ├── public.php             # Backend endpoint warga (bootstrap, infaq, aduan)
│   ├── auth.php               # Backend autentikasi admin (setup_status, me, setup, login, logout)
│   └── admin.php              # Backend CRUD & verifikasi admin dengan pengecekan peran (RBAC)
│
├── database/
│   ├── kartar_db.sql          # Skema tabel MySQL (14 tabel) + data awal proyek asli
│   └── .htaccess              # Memblokir unduhan file .sql secara langsung lewat browser
│
├── uploads/
│   ├── .gitkeep               # Menjaga folder uploads tetap ada pada arsip proyek
│   └── .htaccess              # Memblokir eksekusi script PHP di dalam folder uploads
│
└── docs/
    ├── PENJELASAN_STRUKTUR.md # Dokumen ini (fungsi folder, file, dan relasi antarfile)
    ├── PENJELASAN_KODE.md     # Penjelasan mendalam alur kode, PDO, session, CSRF, dan CRUD
    └── PANDUAN_INSTALASI.md   # Panduan instalasi XAMPP, import phpMyAdmin, dan buat admin
```

---

## 2. Fungsi Setiap Folder

| Folder | Fungsi Utama |
| :--- | :--- |
| `/` (Root) | Titik masuk utama pengunjung website (`index.php`), aturan keamanan root `.htaccess`, dan `README.md`. |
| `config/` | Menyimpan file konfigurasi sensitif (`config.php`) seperti kredensial MySQL dan fungsi inti keamanan/database. Dilindungi oleh `config/.htaccess`. |
| `includes/` | Menyimpan potongan antarmuka HTML/PHP yang dipakai berulang (`header.php`, `footer.php`) serta fungsi pembantu template (`functions.php`). |
| `css/` | Menyimpan seluruh aturan tampilan visual CSS3 (`style.css` untuk warga, `admin.css` untuk admin). |
| `js/` | Menyimpan script Vanilla JavaScript untuk halaman publik warga (`site.js`). |
| `assets/` | Menyimpan aset gambar statis aplikasi, termasuk logo resmi Karang Taruna (`logo-kartar.jpeg`). |
| `admin/` | Menyimpan antarmuka pengelola (`index.php`) dan script interaksinya (`admin.js`). |
| `api/` | Menyimpan seluruh pemrosesan backend PHP Native berbasis JSON (`public.php`, `auth.php`, `admin.php`). |
| `database/` | Menyimpan berkas SQL (`kartar_db.sql`) untuk membuat database `kartar_db` di MySQL/phpMyAdmin. |
| `uploads/` | Folder tempat menyimpan berkas fisik hasil upload warga/bendahara/sekretaris (bukti Infaq Masjid, gambar QRIS, dan foto dokumentasi laporan kegiatan). |
| `docs/` | Menyimpan seluruh dokumen panduan instalasi dan penjelasan teknis kode. |

---

## 3. Fungsi Setiap File

### A. File Halaman & Komponen HTML/PHP
1. **`index.php`**
   - Titik masuk warga saat mengakses `http://localhost/karang-taruna-rt-004/`.
   - Memanggil `config/config.php` dan `includes/functions.php` untuk menyiapkan session serta token CSRF.
   - Memanggil `includes/header.php`, menampilkan seluruh section konten halaman warga (`Hero`, `Tentang`, `Pengumuman`, `Jadwal`, `Laporan`, `Infaq Masjid`, `Pengaduan`), lalu memanggil `includes/footer.php`.
2. **`includes/header.php`**
   - Berisi tag `<head>` (meta viewport, judul halaman, link ke `css/style.css`) dan elemen `<header class="pub-header">` berisi logo `assets/logo-kartar.jpeg` + teks `Kartar RT 004`, link navigasi ke tiap section, dan tombol `Login` menuju `admin/`.
3. **`includes/footer.php`**
   - Berisi `<footer class="pub-footer">` dengan tautan `Masuk admin` (`admin/`) dan `Setup admin` (`admin/?setup=1`), struktur `<div class="modal" id="modal">`, injeksi `window.KARTAR_CSRF` & `window.KARTAR_DONATE_CSRF`, serta `<script src="js/site.js"></script>`.
4. **`includes/functions.php`**
   - Menyediakan fungsi `e(?string $value)` untuk escaping HTML (`htmlspecialchars`) guna mencegah XSS dan `donate_csrf_token()` untuk menghasilkan token keamanan formulir Infaq Masjid.
5. **`admin/index.php`**
   - Menyediakan halaman satu pintu untuk pengelola: Form Login (`#login-panel`), Form Setup Admin (`#setup-panel`), dan Dashboard (`#dashboard`) lengkap dengan topbar berlogo `../assets/logo-kartar.jpeg`, sidebar menu, banner sambutan, kartu statistik, area kerja tabel/form, dan modal editor (`#modal`).

### B. File CSS
1. **`css/style.css`**
   - Mengatur seluruh tampilan halaman warga (`index.php`): variabel warna hijau (`--green: #176b50`, `--soft: #f3f8f5`, dll), sticky header beserta logo (`.pub-logo-img`), grid 2 & 3 kolom, progress bar target infaq, kartu pengumuman, daftar jadwal kegiatan dengan status pill, slider foto per kartu laporan (`.lap-slider`), *pagination* laporan (`.lap-pagination`), galeri modal, *lightbox* layar penuh, form input, kotak balasan `.reply`, kotak pengumuman rekening `.notice`, dan media query `@media (max-width: 760px)`.
2. **`css/admin.css`**
   - Mengatur seluruh tampilan area pengelola (`admin/index.php`): topbar beserta logo (`.brand-logo-img`), layout sidebar 260px + workspace, kartu login/setup terpusat (`max-width: 440px`), banner sambutan hijau tua (`--green-dark`), kartu statistik responsif, tabel data, area unggah multi-foto laporan (`.lap-dropzone`, `.lap-preview-grid`), notifikasi `.msg`/`.msg.err`, modal box, dan aturan responsif mobile.

### C. File JavaScript Vanilla
1. **`js/site.js`**
   - Menjalankan `fetch('api/public.php?action=bootstrap')` saat halaman dibuka dan merender seluruh data MySQL ke DOM secara aman menggunakan helper `esc()`.
   - Mengelola interaksi **Modal Dana Sosial**, **Modal Detail Informasi/Laporan**, **Slider Foto per Kartu Laporan**, **Pagination 6 Laporan per Halaman**, **Lightbox Foto Layar Penuh**, dan **Kirim Pengaduan** (dengan nomor referensi & tindak lanjut via WhatsApp).
   - Mengubah berkas upload (gambar/PDF maks 5 MB) menjadi Data URL base64 melalui `FileReader` sebelum dikirim ke backend PHP.
2. **`admin/admin.js`**
   - Saat dibuka, mengecek status setup (`api/auth.php?action=setup_status`) dan status login (`api/auth.php?action=me`).
   - Merender menu sidebar dan kartu statistik secara dinamis sesuai peran (`sekretaris`, `bendahara`, `ketua_kartar`, `ketua_rt`).
   - Menangani seluruh interaksi 9 tab dashboard (`pembayaran`, `dana`, `pengaturan`, `pengumuman`, `kegiatan`, `laporan`, `pengaduan`, `profil`, `akun`) termasuk **upload & optimasi multi-foto laporan kegiatan (`imageFileToDataUrl`, maks 15 foto)** melalui fungsi `postAdmin(action, body)`.

### D. File Backend PHP & Konfigurasi
1. **`config/config.php`**
   - Pusat koneksi MySQL (`db()` dengan PDO), helper `json_out()`, parser input JSON/POST `input_data()`, sanitasi teks `clean_text()`, manajemen CSRF `csrf_token()` & `csrf_check()`, autentikasi & RBAC (`current_admin()`, `require_admin()`, `require_roles()`), rate limiter (`check_rate_limit()`, `record_attempt()`), serta penyimpanan file upload aman (`save_base64_upload()`).
2. **`api/public.php`**
   - Melayani seluruh permintaan data & pengiriman formulir warga tanpa login (`bootstrap`, `pengaduan`, `bayar_infaq`).
3. **`api/auth.php`**
   - Melayani proses cek apakah sudah ada admin (`setup_status`), cek sesi login (`me`), pendaftaran admin (`setup`), masuk (`login`), dan keluar (`logout`).
4. **`api/admin.php`**
   - Melayani `GET ?action=overview` untuk memuat seluruh tabel dan statistik sesuai peran, serta 15 aksi `POST` untuk proses CRUD dan verifikasi data.

### E. File Database & Keamanan Apache
1. **`database/kartar_db.sql`**
   - Berisi query `CREATE DATABASE kartar_db`, `CREATE TABLE` untuk 14 tabel beserta `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE KEY`, `INDEX`, serta `INSERT INTO` data awal proyek.
2. **`.htaccess`, `config/.htaccess`, `database/.htaccess`, `uploads/.htaccess`**
   - Mencegah listing folder, memblokir akses HTTP langsung ke file konfigurasi dan SQL, serta melarang eksekusi script PHP di dalam folder `uploads/`.

---

## 4. Hubungan Antarfile (Alur Komunikasi)

```text
[Browser Warga: index.php]
   ├── Memuat tampilan dari: includes/header.php + css/style.css + includes/footer.php
   └── Menjalankan: js/site.js
          ├── GET  api/public.php?action=bootstrap  ──▶ config/config.php ──▶ MySQL (kartar_db)
          ├── GET  api/public.php?action=pengaduan  ──▶ config/config.php ──▶ MySQL (pengaduan)
          ├── POST api/public.php?action=bayar_infaq──▶ simpan file ke uploads/ + INSERT pembayaran
          └── POST api/public.php?action=pengaduan  ──▶ INSERT pengaduan (kode ADU-XXXXXX)

[Browser Pengelola: admin/index.php]
   ├── Memuat tampilan dari: css/admin.css
   └── Menjalankan: admin/admin.js
          ├── GET/POST api/auth.php   ──▶ config/config.php (Session + password_hash/verify) ──▶ MySQL (akun_admin)
          └── GET/POST api/admin.php  ──▶ config/config.php (CSRF + RBAC) ──▶ MySQL (seluruh tabel)
```
