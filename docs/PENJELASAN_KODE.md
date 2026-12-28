# Penjelasan Teknis Kode Program (PHP Native + MySQL)

Dokumen ini disusun khusus untuk membantu Anda memahami cara kerja setiap alur kode secara nyata berdasarkan file yang telah dibuat di proyek **Karang Taruna RT 004**.

---

## 1. Proses Koneksi Database (PDO MySQL)

Koneksi database berada di file `config/config.php` pada fungsi `db()`:

```php
define('DB_HOST', 'localhost');
define('DB_NAME', 'kartar_db');
define('DB_USER', 'root');
define('DB_PASS', '');

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    }
    return $pdo;
}
```

**Cara kerjanya:**
1. **`static $pdo = null;`**: Menggunakan pola *Singleton* sehingga dalam satu kali eksekusi halaman/API PHP, koneksi ke MySQL cukup dibuka 1 kali saja lalu dipakai ulang.
2. **`charset=utf8mb4`**: Mendukung seluruh karakter UTF-8 termasuk karakter simbol dan emoji Indonesia.
3. **`PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION`**: Jika ada kesalahan SQL, PHP melempar `PDOException` sehingga blok `try ... catch` dapat menangkapnya dan membatalkan transaksi (`rollBack()`), tidak pernah membiarkan database setengah tersimpan.
4. **`PDO::ATTR_EMULATE_PREPARES => false`**: Memaksa MySQL mengeksekusi *Prepared Statements* asli (`?` placeholder) sehingga input pengguna dipisahkan dari sintaks query SQL dan aman dari **SQL Injection**.

---

## 2. Alur Login, Setup Admin, Cek Sesi, dan Logout

Seluruh autentikasi ditangani oleh `admin/admin.js` (frontend), `api/auth.php` (endpoint), dan `config/config.php` (session & helper).

### A. Inisialisasi Halaman Admin (`admin/admin.js` -> `init()`)
1. Saat `admin/index.php` dibuka, PHP menyuntikkan `window.KARTAR_CSRF` dari `csrf_token()` ke HTML.
2. `admin/admin.js` memanggil dua endpoint sekaligus via `fetch`:
   - `GET ../api/auth.php?action=setup_status`: menghitung `SELECT COUNT(*) FROM akun_admin`. Jika 0, `needs_setup = true` dan tombol di form login berubah menjadi *"Buat akun pertama (Setup Admin)"*.
   - `GET ../api/auth.php?action=me`: memanggil `current_admin()` di `config/config.php`. Jika `$_SESSION['admin_id']` ada dan akun di tabel `akun_admin` memiliki `aktif = 1`, data admin dikembalikan lalu dashboard langsung dimuat. Jika tidak, form login (atau form setup bila URL berakhiran `?setup=1`) ditampilkan.

### B. Proses Setup Akun Admin (`POST api/auth.php?action=setup`)
1. `csrf_check($d)` memverifikasi token CSRF pada body JSON.
2. Validasi input: `nama` tidak kosong, `email` valid (`filter_var(..., FILTER_VALIDATE_EMAIL)`), `password` minimal 6 karakter, dan `peran` dinormalkan lewat `normalize_peran()`.
3. Cek apakah email sudah ada di tabel `akun_admin`.
4. Kata sandi di-hash aman dengan fungsi bawaan PHP:
   ```php
   $hash = password_hash($password, PASSWORD_DEFAULT);
   ```
5. Data disimpan dengan `INSERT INTO akun_admin ...`.
6. Session ID diperbarui (`session_regenerate_id(true)`) untuk mencegah *Session Fixation*, lalu `$_SESSION['admin_id'] = $newId`.

### C. Proses Login (`POST api/auth.php?action=login`)
1. Mengecek token CSRF (`csrf_check($d)`).
2. Mengecek rate limit lewat `check_rate_limit('login_gagal', $clientKey, 5, 15)`. Jika sudah gagal 5 kali dalam 15 menit dari IP + email yang sama, request ditolak dengan kode HTTP `429`.
3. Mengambil data admin berdasarkan email (`LOWER(email) = ? AND aktif = 1`).
4. Memverifikasi kata sandi input terhadap hash di MySQL:
   ```php
   if (!$admin || !password_verify($password, (string)$admin['password_hash'])) {
       record_attempt('login_gagal', $clientKey);
       json_out(['ok' => false, 'message' => 'Email atau kata sandi salah.'], 401);
   }
   ```
5. Memperbarui kolom `login_terakhir = NOW()`, menjalankan `session_regenerate_id(true)`, menyimpan `$_SESSION['admin_id']`, dan mengembalikan data admin ke `admin.js`.

### D. Proses Logout (`POST api/auth.php?action=logout`)
1. Saat tombol `#logout` diklik di dashboard, `admin.js` mengirim `POST ../api/auth.php?action=logout` beserta `csrf`.
2. `api/auth.php` memverifikasi CSRF, menghapus `$_SESSION['admin_id']`, meregenerasi ID session (`session_regenerate_id(true)`), dan mengembalikan token CSRF baru.
3. `admin.js` mengosongkan variabel `state.admin` dan `state.overview`, lalu memanggil `showAuthPanels('login')`.

---

## 3. Alur Hak Akses Berbasis Peran (RBAC)

Setiap request ke `api/admin.php` melewati penjagaan peran pada `config/config.php`:
- `require_admin()` memastikan pengguna sudah login dan akun masih aktif.
- `require_roles(['bendahara'])` mengizinkan **hanya Bendahara** untuk memverifikasi pembayaran Infaq Masjid, mencatat/menghapus kas, mengubah target dana Infaq Masjid, dan mengatur QRIS pembayaran.
- `require_roles(['sekretaris'])` mengizinkan **hanya Sekretaris** untuk mengelola informasi, jadwal kegiatan, laporan, membalas pengaduan, mengubah profil, dan program kerja.
- `require_roles(['ketua_kartar', 'ketua_rt'])` mengizinkan **Ketua Karang Taruna** dan **Ketua RT** untuk menambah, mengaktifkan, menonaktifkan, serta menghapus seluruh akun admin.
- **Ketua Karang Taruna (`ketua_kartar`)** dan **Ketua RT (`ketua_rt`)** dapat mengakses `GET ?action=overview` untuk melihat seluruh data keuangan & informasi serta daftar akun admin. Untuk data keuangan dan informasi, perubahan tetap dinonaktifkan (`require_roles()` menolak dengan status HTTP `403`).

---

## 4. Alur Pengiriman Data dari Form ke Database (Form -> PHP -> MySQL)

Contoh nyata pada fitur **Konfirmasi Infaq Masjid** dan **Pengaduan Warga**:

1. **Pengambilan Input & File di Browser (`js/site.js`)**:
   - Pengguna mengisi form Infaq Masjid (nama donatur, nominal, catatan, dan memilih file bukti transfer).
   - File divalidasi maksimal 5 MB lalu dibaca oleh `fileToDataUrl(file)` menjadi string base64 Data URL.
   - `fetch('api/public.php?action=bayar_infaq', { method: 'POST', ... })` mengirim JSON berisi `csrf`, `nama_pengirim`, `nominal`, `catatan`, dan `bukti_data`.
2. **Validasi Keamanan di Backend (`api/public.php`)**:
   - `input_data()` membaca body JSON via `php://input`.
   - `csrf_check($d)` mencocokkan token yang dikirim dengan `$_SESSION['csrf']` memakai `hash_equals()`.
   - `check_rate_limit()` memastikan pengirim tidak melakukan spam.
   - `clean_text()` memangkas spasi dan membatasi panjang teks input.
3. **Verifikasi File & Penyimpanan (`config/config.php` -> `save_base64_upload()`)**:
   - Memeriksa header mime (`PNG`, `JPG`, `WEBP`, `GIF`, `PDF`), batas ukuran 5 MB, serta memverifikasi isi biner dengan `getimagesizefromstring()` (untuk gambar) atau header `%PDF-` (untuk PDF).
   - File disimpan ke `uploads/bukti_infaq_<timestamp>_<random>.ext` dan path relatifnya dikembalikan.
4. **Penyimpanan ke MySQL (Prepared Statement)**:
   - `$ins = $pdo->prepare("INSERT INTO pembayaran (...) VALUES (?, ?, ...)");`
   - `$ins->execute([...]);`
   - Backend membalas JSON `{ ok: true, message: '...' }` dan `site.js` langsung memperbarui tampilan agar status verifikasi terlihat.

---

## 5. Alur Pengambilan Data dari Database ke Halaman Website (MySQL -> PHP -> HTML)

1. **Saat halaman publik `index.php` dimuat**:
   - `js/site.js` memanggil `GET api/public.php?action=bootstrap`.
   - `api/public.php` menjalankan query PDO untuk tabel `profil`, `program_kerja`, `pengumuman`, `kegiatan`, `laporan` + `foto_laporan`, `target_dana` (`kategori = 'sedekah'`) + perhitungan akumulasi mutasi `dana`, dan `pengaturan_bayar`.
   - Seluruh hasil query dikirim sebagai JSON melalui `json_out()`.
   - `renderBootstrap(d)` di `js/site.js` merender seluruh bagian HTML. Setiap nilai teks dari database dilewatkan ke fungsi `esc(...)` terlebih dahulu sebelum disisipkan ke DOM untuk mencegah serangan **XSS**.

2. **Saat halaman admin `admin/index.php` dimuat (setelah login)**:
   - `admin/admin.js` memanggil `GET ../api/admin.php?action=overview`.
   - `api/admin.php` memeriksa peran admin (`$canSeeFinance`, `$canSeeInfo`, `$canManageAccounts`), lalu hanya mengambil tabel yang sesuai hak akses peran tersebut.
   - `renderDashboard()` mengisi kartu statistik dan memanggil fungsi render sesuai tab aktif (`renderPembayaran`, `renderDana`, `renderPengaturan`, dll), juga selalu melewati `esc(...)`.

---

## 6. Transaksi Database pada Verifikasi Pembayaran (`api/admin.php`)

Ketika Bendahara mengklik **Konfirmasi** pada tab Pembayaran (`action=proses_pembayaran`), dua tabel harus berubah secara bersamaan:
1. `pembayaran.status` berubah menjadi `'dikonfirmasi'`.
2. Satu baris pemasukan baru otomatis ditambahkan ke tabel `dana` (Buku Kas) dengan `pembayaran_id` merujuk ke ID pembayaran tersebut.

Proses ini dibungkus dalam `$pdo->beginTransaction()`, `$pdo->commit()`, dan `$pdo->rollBack()`. Jika salah satu query gagal, semua perubahan dibatalkan otomatis sehingga buku kas dan status pembayaran tidak pernah tidak sinkron.

---

## 7. Alur Upload Multi-Foto Laporan, Slider & Pagination (`admin.js`, `api/admin.php`, `js/site.js`)

1. **Optimasi & Pratinjau Foto di Panel Sekretaris (`admin/admin.js`)**:
   - Sekretaris dapat memilih atau menyeret (*drag & drop*) hingga **15 foto** (PNG, JPG, WEBP, GIF) pada tab **Laporan**.
   - Fungsi `imageFileToDataUrl()` otomatis mengecilkan dimensi gambar besar (`> 1800px` atau `> 1.5 MB`) di browser menggunakan `<canvas>` agar payload JSON tetap ringan dan aman dikirim ke PHP.
   - Saat mengedit laporan (**Edit / Foto**), foto lama yang dipertahankan dikirim lewat array `keep_foto_ids`, sedangkan foto baru dikirim lewat `foto_data_list`.
2. **Transaksi Simpan & Pembersihan File (`api/admin.php?action=laporan_save`)**:
   - Backend memvalidasi seluruh gambar memakai `save_base64_upload(..., 'laporan', true)` (khusus gambar), menyimpannya ke `uploads/laporan_*.ext`, lalu menyimpan baris `laporan` dan `foto_laporan` di dalam `$pdo->beginTransaction()`.
   - Foto lama yang dihapus saat edit atau saat laporan dihapus (`laporan_delete`) ikut dibersihkan dari folder `uploads/` lewat `remove_uploaded_file()`.
3. **Slider Kartu, Pagination 6 Item, & Lightbox (`js/site.js`)**:
   - Halaman publik menampilkan maksimal **6 laporan per halaman** (`LAPORAN_PER_PAGE = 6`) lengkap dengan navigasi halaman `#laporan-pagination`.
   - Setiap kartu laporan yang memiliki foto menampilkan *image slider / carousel* (`.lap-slider`) beserta tombol panah kiri/kanan, indikator titik (*dots*), serta modal galeri dan *lightbox* layar penuh.
