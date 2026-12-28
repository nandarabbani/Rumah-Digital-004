# Panduan Instalasi XAMPP, Import Database, dan Menjalankan Website

Ikuti langkah-langkah berikut secara berurutan untuk menjalankan website **Karang Taruna RT 004 (PHP Native + MySQL)** di komputer Windows menggunakan XAMPP.

---

## 1. Persiapan Folder di XAMPP

1. Pastikan Anda sudah menginstal **XAMPP** (disarankan PHP versi 8.0 atau lebih baru).
2. Salin atau ekstrak folder proyek ini sehingga lokasi akhirnya tepat berada di:
   ```text
   C:\xampp\htdocs\karang-taruna-rt-004
   ```
3. Pastikan di dalam `C:\xampp\htdocs\karang-taruna-rt-004\` langsung terdapat file `index.php`, folder `admin/`, `api/`, `assets/`, `config/`, `css/`, `database/`, `docs/`, `includes/`, `js/`, dan `uploads/`.
   *(Jangan sampai bersarang ganda seperti `C:\xampp\htdocs\karang-taruna-rt-004\karang-taruna-rt-004\index.php`).*

---

## 2. Menjalankan Apache dan MySQL di XAMPP

1. Buka aplikasi **XAMPP Control Panel**.
2. Pada baris **Apache**, klik tombol **Start** hingga indikator berubah menjadi hijau.
3. Pada baris **MySQL**, klik tombol **Start** hingga indikator berubah menjadi hijau.

---

## 3. Import Database `kartar_db` di phpMyAdmin

1. Buka browser (Chrome/Edge/Firefox) dan kunjungi:
   ```text
   http://localhost/phpmyadmin
   ```
2. Klik tab **Import** di menu bagian atas phpMyAdmin. *(Anda tidak perlu membuat database manual karena baris pertama di `kartar_db.sql` sudah memiliki perintah `CREATE DATABASE IF NOT EXISTS kartar_db` dan `USE kartar_db`).*
3. Pada bagian **File to import**, klik **Choose File**, lalu pilih file:
   ```text
   C:\xampp\htdocs\karang-taruna-rt-004\database\kartar_db.sql
   ```
4. Gulir ke bawah dan klik tombol **Import** (atau **Go**).
5. Tunggu hingga muncul pesan sukses berwarna hijau. Pastikan database bernama **`kartar_db`** muncul di panel kiri phpMyAdmin beserta 14 tabel dan data awalnya. *(Jika sebelumnya Anda pernah mengimpor versi lama, hapus terlebih dahulu database `kartar_db` di phpMyAdmin sebelum mengimpor ulang file terbaru).*

---

## 4. Verifikasi Konfigurasi Koneksi Database

Buka file `config/config.php` menggunakan text editor (misal VS Code):
```php
define('DB_HOST', 'localhost');
define('DB_NAME', 'kartar_db');
define('DB_USER', 'root');
define('DB_PASS', '');
```
- Jika Anda menggunakan **XAMPP standar** (user `root` tanpa password), **tidak perlu mengubah apa pun**.
- Jika MySQL Anda menggunakan password atau port selain `3306` (misal `localhost:3307`), sesuaikan nilai konstanta di atas lalu simpan file.

---

## 5. Membuat Akun Admin Pertama (Setup Admin)

Secara bawaan, tabel `akun_admin` sengaja dikosongkan demi keamanan. Untuk membuat akun pengelola pertama:

1. Buka halaman Setup Admin di browser:
   ```text
   http://localhost/karang-taruna-rt-004/admin/?setup=1
   ```
   *(Atau buka `http://localhost/karang-taruna-rt-004/admin/` lalu klik tombol **Buat akun pertama (Setup Admin)**).*
2. Isi formulir:
   - **Nama lengkap**: contoh `Budi Santoso`
   - **Email admin**: contoh `bendahara@kartar.local` atau `sekretaris@kartar.local`
   - **Jenis akun**: pilih sesuai tugas (`Sekretaris`, `Bendahara`, `Ketua Karang Taruna`, atau `Ketua RT`)
   - **Kata sandi**: minimal 6 karakter
3. Klik **Buat akun admin & masuk →**. Akun langsung tersimpan di tabel `akun_admin` dengan hash aman (`password_hash`) dan Anda otomatis masuk ke Dashboard.
4. Setelah masuk sebagai **Ketua Karang Taruna** atau **Ketua RT**, Anda dapat membuka tab **Akun Admin** untuk mendaftarkan atau mengelola akun pengelola lainnya (Sekretaris, Bendahara, maupun Ketua).

---

## 6. Mengakses Website

- **Halaman Warga (Publik)**:
  `http://localhost/karang-taruna-rt-004/`
- **Halaman Login Admin**:
  `http://localhost/karang-taruna-rt-004/admin/`
- **Halaman Setup Akun Admin**:
  `http://localhost/karang-taruna-rt-004/admin/?setup=1`

---

## 7. Data Contoh Awal untuk Menguji Fitur

Saat database `kartar_db.sql` diimpor, tersedia data awal berikut untuk langsung diuji:
- **Program Infaq Masjid**: tersedia dan dapat langsung diuji lewat tombol **Infaq Masjid sekarang**.
- **Pengaduan Warga**: kirim pengaduan pada bagian paling bawah halaman beserta nomor WhatsApp aktif; tindak lanjut dapat dikirimkan admin melalui WhatsApp dari Panel Admin.
- **Pengumuman, Jadwal & Laporan**: tersedia contoh pengumuman, kegiatan, dan laporan kegiatan yang dapat dilihat atau dikelola lewat Panel Admin.

---

## 8. Pemecahan Masalah Umum (Troubleshooting)

1. **Muncul pesan *"Koneksi database MySQL gagal..."***
   - Pastikan modul **MySQL** di XAMPP sudah berstatus *Running* (hijau).
   - Pastikan file `database/kartar_db.sql` sudah berhasil diimpor dan nama databasenya tepat `kartar_db`.
2. **Halaman 404 Not Found**
   - Pastikan nama folder di dalam `C:\xampp\htdocs\` adalah tepat `karang-taruna-rt-004` (tanpa spasi atau huruf besar).
3. **Upload bukti transfer atau QRIS gagal**
   - Pastikan ukuran file maksimal **5 MB** dan berformat **PNG, JPG, WEBP, GIF, atau PDF**.
   - Pastikan folder `uploads/` memiliki izin tulis (pada Windows/XAMPP secara default sudah diizinkan).
4. **Sudah login tapi diminta login ulang / Token keamanan tidak valid**
   - Pastikan cookie browser aktif untuk `localhost` dan akses selalu lewat `http://localhost/karang-taruna-rt-004/` (jangan campur antara `localhost` dan `127.0.0.1` dalam satu sesi).
5. **Foto laporan tidak muncul setelah memindahkan proyek ke XAMPP**
   - Tekan **`Ctrl + F5`** (hard refresh) pada browser agar CSS dan JS terbaru langsung dimuat.
   - Jika memindahkan data dari instalasi lama, pastikan file gambar di dalam folder `uploads/` ikut disalin sesuai nama file pada tabel `foto_laporan` di `kartar_db`.
   - Jika mengunggah banyak foto sekaligus dan gagal karena batas `post_max_size`, unggah bertahap (misalnya 4–6 foto per kali simpan) atau naikkan `post_max_size` di `php.ini` XAMPP.

