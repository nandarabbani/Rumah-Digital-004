<?php
/**
 * ============================================================================
 * FILE: config/config.php
 * FUNGSI: Pusat konfigurasi aplikasi PHP Native + MySQL Karang Taruna RT 004.
 *
 * File ini menangani:
 * 1. Pengaturan zona waktu dan konstanta koneksi database MySQL (kartar_db).
 * 2. Inisialisasi PHP Session yang aman (HttpOnly & SameSite=Lax).
 * 3. Fungsi koneksi database menggunakan PDO (Prepared Statements).
 * 4. Helper output JSON standar untuk komunikasi frontend-backend.
 * 5. Validasi CSRF Token untuk melindungi semua form & request POST.
 * 6. Pembantu autentikasi admin & pengecekan hak akses berbasis peran (RBAC).
 * 7. Pembatasan laju request (rate limiting) agar terhindar dari spam/brute force.
 * 8. Validasi dan penyimpanan file upload base64 (bukti transfer & QRIS).
 * ============================================================================
 */

declare(strict_types=1);

// Mengatur zona waktu default ke Waktu Indonesia Barat (WIB)
date_default_timezone_set('Asia/Jakarta');

// ============================================================================
// KONFIGURASI DATABASE MYSQL (DEFAULT XAMPP)
// Jika MySQL Anda menggunakan password atau port khusus, ubah konstanta di bawah.
// ============================================================================
define('DB_HOST', 'sql304.infinityfree.com');
define('DB_NAME', 'if0_43750977_kartar_db');
define('DB_USER', 'if0_43750977');
define('DB_PASS', 'WPFyDCGkYKAu');

// Nama aplikasi dan batas maksimal ukuran upload (5 MB)
define('APP_NAME', 'Rumah Digital 004');
define('MAX_UPLOAD_BYTES', 5 * 1024 * 1024);

// Memulai session PHP jika belum aktif (digunakan untuk login admin & token CSRF)
if (session_status() === PHP_SESSION_NONE) {
    if (PHP_VERSION_ID >= 70300) {
        session_set_cookie_params([
            'httponly' => true,  // Cookie session tidak dapat dibaca JavaScript (cegah XSS)
            'samesite' => 'Lax', // Perlindungan dasar terhadap serangan CSRF lintas situs
            'path'     => '/',
        ]);
    } else {
        session_set_cookie_params(0, '/; samesite=Lax', '', false, true);
    }
    session_start();
}

/**
 * Mengaktifkan penanganan error/exception khusus endpoint JSON API agar PHP
 * tidak mencetak HTML warning/fatal error yang merusak format JSON.
 */
function enable_api_json_errors(): void
{
    @ini_set('display_errors', '0');
    @ini_set('html_errors', '0');

    set_exception_handler(function (Throwable $e): void {
        $msg = 'Terjadi kesalahan pada server PHP.';
        if ($e instanceof PDOException) {
            $errMsg = $e->getMessage();
            if (strpos($errMsg, '1146') !== false || strpos($errMsg, '42S02') !== false) {
                $msg = 'Tabel database belum ditemukan. Pastikan Anda sudah mengimpor file database/kartar_db.sql di phpMyAdmin.';
            } elseif (strpos($errMsg, '1049') !== false) {
                $msg = 'Database "kartar_db" belum ada. Silakan impor database/kartar_db.sql di phpMyAdmin.';
            } elseif (strpos($errMsg, '1045') !== false) {
                $msg = 'Username/password database MySQL di config/config.php tidak sesuai.';
            } elseif (strpos($errMsg, '2002') !== false) {
                $msg = 'Tidak dapat terhubung ke service MySQL. Pastikan MySQL sudah di-Start di XAMPP Control Panel.';
            } else {
                $msg = 'Kesalahan query database MySQL. Periksa struktur tabel kartar_db.';
            }
        }
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(['ok' => false, 'message' => $msg], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    });

    register_shutdown_function(function (): void {
        $err = error_get_last();
        if ($err && in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR], true)) {
            if (!headers_sent()) {
                http_response_code(500);
                header('Content-Type: application/json; charset=utf-8');
            }
            echo json_encode([
                'ok'      => false,
                'message' => 'Fatal error PHP pada baris ' . $err['line'] . ': ' . $err['message'],
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
    });
}

/**
 * Mengembalikan instance koneksi PDO ke database MySQL (pola Singleton).
 * Menggunakan prepared statements asli MySQL untuk mencegah SQL Injection.
 */
function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        if (!extension_loaded('pdo_mysql')) {
            json_out([
                'ok'      => false,
                'message' => 'Ekstensi PHP pdo_mysql belum aktif. Aktifkan extension=pdo_mysql di php.ini XAMPP.',
            ], 500);
        }
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION, // Lempar exception jika query gagal
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,       // Hasil query berupa array asosiatif
                PDO::ATTR_EMULATE_PREPARES   => false,                  // Gunakan native prepared statements MySQL
            ]);
        } catch (PDOException $e) {
            // Berikan petunjuk jelas tanpa membocorkan password database
            $errMsg = $e->getMessage();
            $hint = 'Koneksi database MySQL gagal. Pastikan service MySQL di XAMPP aktif dan database "kartar_db" sudah diimpor melalui phpMyAdmin.';
            if (strpos($errMsg, '1049') !== false) {
                $hint = 'Database "kartar_db" belum ditemukan di MySQL. Silakan buka phpMyAdmin lalu impor file database/kartar_db.sql.';
            } elseif (strpos($errMsg, '1045') !== false) {
                $hint = 'Login MySQL ditolak (user/password di config/config.php tidak cocok dengan MySQL XAMPP Anda).';
            } elseif (strpos($errMsg, '2002') !== false) {
                $hint = 'Service MySQL belum berjalan atau host/port salah. Pastikan MySQL berstatus Running (hijau) di XAMPP Control Panel.';
            }
            json_out([
                'ok'      => false,
                'message' => $hint,
            ], 500);
        }
    }
    return $pdo;
}

/**
 * Mengirim respons HTTP dalam format JSON dan menghentikan eksekusi script.
 */
function json_out(array $data, int $status = 200): void
{
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Membaca data input dari body request JSON (fetch API) atau $_POST form biasa.
 */
function input_data(): array
{
    $type = $_SERVER['CONTENT_TYPE'] ?? '';
    if (stripos($type, 'application/json') !== false) {
        $raw = file_get_contents('php://input');
        if (($raw === '' || $raw === false) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
            json_out([
                'ok'      => false,
                'message' => 'Ukuran total foto/berkas melebihi batas post_max_size server PHP. Kurangi jumlah atau ukuran foto lalu coba lagi.',
            ], 413);
        }
        $decoded = json_decode($raw ?: '[]', true);
        return is_array($decoded) ? $decoded : [];
    }
    return $_POST;
}

/**
 * Membersihkan teks input dari spasi berlebih dan membatasi panjang karakternya.
 */
function clean_text($value, int $max = 5000): string
{
    return mb_substr(trim((string)($value ?? '')), 0, $max, 'UTF-8');
}

/**
 * Menghasilkan atau mengambil token CSRF yang tersimpan di dalam session pengguna.
 */
function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/**
 * Memvalidasi token CSRF pada request POST untuk mencegah Cross-Site Request Forgery.
 */
function csrf_check(array $data): void
{
    $token = (string)($data['csrf'] ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''));
    if (empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $token)) {
        json_out([
            'ok'      => false,
            'message' => 'Token keamanan tidak valid. Muat ulang halaman dan coba lagi.',
        ], 403);
    }
}

function ensure_akun_peran_schema(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;
    $col = $pdo->query("SHOW COLUMNS FROM akun_admin LIKE 'peran'")->fetch();
    if ($col && strpos((string)($col['Type'] ?? ''), "'ketua'") === false) {
        $pdo->exec("ALTER TABLE akun_admin MODIFY COLUMN peran ENUM('sekretaris', 'bendahara', 'ketua_kartar', 'ketua_rt', 'ketua') NOT NULL DEFAULT 'sekretaris'");
        $pdo->exec("UPDATE akun_admin SET peran = 'ketua' WHERE peran IN ('ketua_kartar', 'ketua_rt')");
        $pdo->exec("ALTER TABLE akun_admin MODIFY COLUMN peran ENUM('sekretaris', 'bendahara', 'ketua') NOT NULL DEFAULT 'sekretaris'");
    }
}

/**
 * Menormalkan nilai peran admin agar selalu valid sesuai daftar ENUM di database.
 */
function normalize_peran(?string $raw): string
{
    $v = trim((string)$raw);
    if ($v === 'bendahara') {
        return 'bendahara';
    }
    if ($v === 'ketua' || $v === 'ketua_kartar' || $v === 'ketua_rt') {
        return 'ketua';
    }
    return 'sekretaris';
}

/**
 * Mengambil data akun admin yang sedang login dari session, atau null jika belum login.
 * Memastikan status akun masih aktif (aktif = 1).
 */
function current_admin(): ?array
{
    if (empty($_SESSION['admin_id'])) {
        return null;
    }
    $stmt = db()->prepare(
        'SELECT id, nama, email, peran, aktif FROM akun_admin WHERE id = ? AND aktif = 1 LIMIT 1'
    );
    $stmt->execute([(int)$_SESSION['admin_id']]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $row['peran'] = normalize_peran($row['peran']);
    return $row;
}

/**
 * Mewajibkan pengguna sudah login sebagai admin aktif sebelum melanjutkan eksekusi API.
 */
function require_admin(): array
{
    $admin = current_admin();
    if (!$admin) {
        json_out(['ok' => false, 'message' => 'Silakan login sebagai admin.'], 401);
    }
    return $admin;
}

/**
 * Mewajibkan admin yang login memiliki salah satu peran yang diizinkan (RBAC).
 */
function require_roles(array $allowed): array
{
    $admin = require_admin();
    $peran = normalize_peran($admin['peran']);
    if (!in_array($peran, $allowed, true)) {
        $msg = ($peran === 'ketua')
            ? 'Akun Ketua hanya dapat memantau laporan serta mengelola akun admin (tidak dapat mengubah data keuangan atau informasi).'
            : 'Peran akun Anda tidak memiliki izin untuk mengakses fitur ini.';
        json_out(['ok' => false, 'message' => $msg], 403);
    }
    return $admin;
}

/**
 * Membuat kunci identifikasi klien (IP + opsional email) untuk pencatatan rate limit.
 */
function client_ip_key(string $suffix = ''): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'local';
    return substr($ip . ($suffix !== '' ? ':' . $suffix : ''), 0, 64);
}

/**
 * Memeriksa apakah jumlah percobaan suatu aksi masih di bawah batas dalam jendela waktu tertentu.
 */
function check_rate_limit(string $aksi, string $kunci, int $maxAttempts, int $windowMinutes): bool
{
    $pdo = db();
    $cutoff = date('Y-m-d H:i:s', time() - (max(1, $windowMinutes) * 60));

    // Hapus catatan percobaan yang sudah kedaluwarsa
    $del = $pdo->prepare('DELETE FROM percobaan_akses WHERE waktu < ?');
    $del->execute([$cutoff]);

    // Hitung jumlah percobaan aktif dalam jendela waktu
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM percobaan_akses WHERE aksi = ? AND kunci = ? AND waktu >= ?'
    );
    $stmt->execute([$aksi, substr($kunci, 0, 64), $cutoff]);
    return (int)$stmt->fetchColumn() < $maxAttempts;
}

/**
 * Mencatat percobaan aksi (misalnya login gagal atau pengiriman form publik) ke database.
 */
function record_attempt(string $aksi, string $kunci): void
{
    $stmt = db()->prepare('INSERT INTO percobaan_akses (aksi, kunci) VALUES (?, ?)');
    $stmt->execute([$aksi, substr($kunci, 0, 64)]);
}

/**
 * Memvalidasi dan menyimpan file gambar/PDF dari Data URL base64 ke folder uploads/.
 * Mengembalikan path relatif ('uploads/nama_file.ext') atau null jika kosong.
 */
function save_base64_upload(?string $dataUrl, string $prefix, bool $imagesOnly = false): ?string
{
    if (!$dataUrl || trim($dataUrl) === '') {
        return null;
    }

    $trimmed = trim($dataUrl);
    $pattern = $imagesOnly
        ? '/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+\/=]+)$/i'
        : '/^data:(image\/(?:png|jpeg|jpg|webp|gif)|application\/pdf);base64,([A-Za-z0-9+\/=]+)$/i';

    if (!preg_match($pattern, $trimmed, $m)) {
        json_out([
            'ok'      => false,
            'message' => $imagesOnly
                ? 'Format foto harus PNG, JPG, WEBP, atau GIF.'
                : 'Format file harus PNG, JPG, WEBP, GIF, atau PDF.',
        ], 400);
    }

    $mime = strtolower($m[1]);
    $raw = base64_decode($m[2], true);
    if ($raw === false) {
        json_out(['ok' => false, 'message' => 'File tidak valid atau rusak.'], 400);
    }
    if (strlen($raw) > MAX_UPLOAD_BYTES) {
        json_out(['ok' => false, 'message' => 'Ukuran file melebihi batas maksimal 5 MB.'], 400);
    }

    // Verifikasi isi biner file agar ekstensi tidak dipalsukan
    if ($mime === 'application/pdf') {
        if (strncmp($raw, '%PDF-', 5) !== 0) {
            json_out(['ok' => false, 'message' => 'Berkas PDF tidak valid.'], 400);
        }
    } else {
        if (@getimagesizefromstring($raw) === false) {
            json_out(['ok' => false, 'message' => 'Berkas gambar tidak valid atau rusak.'], 400);
        }
    }

    $extMap = [
        'image/png'       => 'png',
        'image/jpeg'      => 'jpg',
        'image/jpg'       => 'jpg',
        'image/webp'      => 'webp',
        'image/gif'       => 'gif',
        'application/pdf' => 'pdf',
    ];
    $ext = $extMap[$mime] ?? 'bin';

    $uploadsDir = dirname(__DIR__) . '/uploads';
    if (!is_dir($uploadsDir)) {
        mkdir($uploadsDir, 0755, true);
    }

    // Nama file acak berbasis timestamp + random bytes untuk mencegah penimpaan file
    $filename = $prefix . '_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    if (file_put_contents($uploadsDir . '/' . $filename, $raw) === false) {
        json_out(['ok' => false, 'message' => 'Gagal menyimpan berkas ke folder uploads/.'], 500);
    }

    return 'uploads/' . $filename;
}

function normalize_upload_path(?string $relPath): ?string
{
    if ($relPath === null) {
        return null;
    }
    $clean = trim(str_replace('\\', '/', $relPath));
    if ($clean === '') {
        return null;
    }
    if (preg_match('/^(https?:\/\/|data:)/i', $clean)) {
        return $clean;
    }
    $clean = preg_replace('#^(?:\.\./|\./|/)+#', '', $clean);
    return $clean !== '' ? $clean : null;
}

/**
 * Menghapus berkas unggahan di dalam folder uploads/ secara aman.
 */
function remove_uploaded_file(?string $relPath): void
{
    $norm = normalize_upload_path($relPath);
    if (!$norm || strpos($norm, 'uploads/') !== 0) {
        return;
    }
    $uploadsBase = realpath(dirname(__DIR__) . '/uploads');
    if (!$uploadsBase) {
        return;
    }
    $target = $uploadsBase . DIRECTORY_SEPARATOR . basename($norm);
    if (is_file($target)) {
        @unlink($target);
    }
}
