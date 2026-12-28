<?php
/**
 * ============================================================================
 * FILE: api/auth.php
 * FUNGSI: Endpoint autentikasi admin (Setup Akun, Login, Cek Sesi, Logout).
 *
 * Keamanan yang diterapkan:
 * - Password di-hash menggunakan password_hash(..., PASSWORD_DEFAULT) (bcrypt/argon2).
 * - Verifikasi kata sandi menggunakan password_verify().
 * - Rate limiting login gagal maksimal 5 kali per 15 menit per IP + email.
 * - Proteksi CSRF pada semua aksi POST.
 * - Regenerasi ID session (session_regenerate_id(true)) saat login/setup/logout
 *   untuk mencegah serangan Session Fixation.
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/config.php';
enable_api_json_errors();

$pdo = db();
ensure_akun_peran_schema($pdo);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['action'] ?? '');

// Cek apakah database belum memiliki akun admin sama sekali
if ($method === 'GET' && $action === 'setup_status') {
    $count = (int)$pdo->query('SELECT COUNT(*) FROM akun_admin')->fetchColumn();
    json_out(['ok' => true, 'needs_setup' => $count === 0, 'csrf' => csrf_token()]);
}

// Memeriksa sesi admin yang sedang aktif
if ($method === 'GET' && $action === 'me') {
    $admin = current_admin();
    if (!$admin) {
        json_out(['ok' => false, 'csrf' => csrf_token()], 401);
    }
    json_out([
        'ok' => true,
        'csrf' => csrf_token(),
        'admin' => [
            'id' => (int)$admin['id'],
            'nama' => $admin['nama'],
            'email' => $admin['email'],
            'peran' => normalize_peran($admin['peran']),
        ],
    ]);
}

// Mendaftarkan akun admin baru lewat halaman Setup Admin
if ($method === 'POST' && $action === 'setup') {
    $d = input_data();
    csrf_check($d);

    $nama = clean_text($d['nama'] ?? '', 100);
    $email = strtolower(clean_text($d['email'] ?? '', 150));
    $password = (string)($d['password'] ?? '');
    $peran = normalize_peran($d['peran'] ?? 'sekretaris');

    if ($nama === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        json_out(['ok' => false, 'message' => 'Nama, email valid, dan kata sandi minimal 6 karakter wajib diisi.'], 400);
    }

    $exists = $pdo->prepare('SELECT id FROM akun_admin WHERE LOWER(email) = ? LIMIT 1');
    $exists->execute([$email]);
    if ($exists->fetch()) {
        json_out(['ok' => false, 'message' => 'Email ini sudah terdaftar. Gunakan email lain atau masuk lewat halaman login.'], 400);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $ins = $pdo->prepare(
        'INSERT INTO akun_admin (nama, email, password_hash, peran, aktif, login_terakhir) VALUES (?, ?, ?, ?, 1, NOW())'
    );
    $ins->execute([$nama, $email, $hash, $peran]);
    $newId = (int)$pdo->lastInsertId();

    // Buat session baru untuk akun yang baru didaftarkan
    session_regenerate_id(true);
    $_SESSION['admin_id'] = $newId;

    json_out([
        'ok' => true,
        'message' => 'Akun admin berhasil dibuat.',
        'csrf' => csrf_token(),
        'admin' => [
            'id' => $newId,
            'nama' => $nama,
            'email' => $email,
            'peran' => $peran,
        ],
    ]);
}

// Proses login admin
if ($method === 'POST' && $action === 'login') {
    $d = input_data();
    csrf_check($d);

    $email = strtolower(clean_text($d['email'] ?? '', 150));
    $password = (string)($d['password'] ?? '');
    $clientKey = client_ip_key($email);

    if (!check_rate_limit('login_gagal', $clientKey, 5, 15)) {
        json_out(['ok' => false, 'message' => 'Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.'], 429);
    }

    $stmt = $pdo->prepare('SELECT * FROM akun_admin WHERE LOWER(email) = ? AND aktif = 1 LIMIT 1');
    $stmt->execute([$email]);
    $admin = $stmt->fetch();

    if (!$admin || !password_verify($password, (string)$admin['password_hash'])) {
        record_attempt('login_gagal', $clientKey);
        json_out(['ok' => false, 'message' => 'Email atau kata sandi salah.'], 401);
    }

    $upd = $pdo->prepare('UPDATE akun_admin SET login_terakhir = NOW() WHERE id = ?');
    $upd->execute([(int)$admin['id']]);

    session_regenerate_id(true);
    $_SESSION['admin_id'] = (int)$admin['id'];

    json_out([
        'ok' => true,
        'csrf' => csrf_token(),
        'admin' => [
            'id' => (int)$admin['id'],
            'nama' => $admin['nama'],
            'email' => $admin['email'],
            'peran' => normalize_peran($admin['peran']),
        ],
    ]);
}

// Proses logout admin
if ($method === 'POST' && $action === 'logout') {
    $d = input_data();
    csrf_check($d);

    unset($_SESSION['admin_id']);
    session_regenerate_id(true);
    json_out(['ok' => true, 'csrf' => csrf_token()]);
}

json_out(['ok' => false, 'message' => 'Endpoint autentikasi tidak ditemukan.'], 404);
