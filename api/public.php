<?php
/**
 * ============================================================================
 * FILE: api/public.php
 * FUNGSI: Endpoint API publik warga (tanpa login admin).
 *
 * Endpoint yang dilayani berdasarkan metode HTTP & parameter ?action=:
 * - GET  ?action=bootstrap      -> Mengambil seluruh data beranda warga dari MySQL
 * - POST ?action=bayar_infaq    -> Mengirim konfirmasi Dana Sosial (status: menunggu)
 * - POST ?action=pengaduan      -> Mengirim pengaduan warga baru (tindak lanjut via WhatsApp)
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/config.php';
enable_api_json_errors();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['action'] ?? '');

// ============================================================================
// 1. GET BOOTSTRAP: Mengambil semua data awal halaman depan warga
// ============================================================================
if ($method === 'GET' && $action === 'bootstrap') {
    $profil = $pdo->query('SELECT * FROM profil WHERE id = 1 LIMIT 1')->fetch() ?: [];
    $programKerja = $pdo->query('SELECT * FROM program_kerja ORDER BY id ASC')->fetchAll();
    $pengumuman = $pdo->query('SELECT * FROM pengumuman ORDER BY tanggal DESC, id DESC')->fetchAll();
    $kegiatan = $pdo->query('SELECT * FROM kegiatan ORDER BY tanggal DESC, id DESC')->fetchAll();

    // Mengambil daftar laporan kegiatan beserta foto dokumentasinya
    $laporanRows = $pdo->query('SELECT * FROM laporan ORDER BY tanggal DESC, id DESC')->fetchAll();
    $fotoStmt = $pdo->prepare('SELECT * FROM foto_laporan WHERE laporan_id = ? ORDER BY urutan ASC, id ASC');
    foreach ($laporanRows as &$lap) {
        $fotoStmt->execute([(int)$lap['id']]);
        $fotos = $fotoStmt->fetchAll();
        foreach ($fotos as &$ft) {
            if (!empty($ft['foto_path'])) {
                $ft['foto_path'] = normalize_upload_path((string)$ft['foto_path']);
            }
        }
        unset($ft);
        if (!empty($lap['berkas_path'])) {
            $lap['berkas_path'] = normalize_upload_path((string)$lap['berkas_path']);
            if (count($fotos) === 0 && preg_match('/\.(png|jpe?g|webp|gif)$/i', (string)$lap['berkas_path'])) {
                $fotos[] = [
                    'id' => 0,
                    'laporan_id' => (int)$lap['id'],
                    'foto_path' => $lap['berkas_path'],
                    'urutan' => 1,
                ];
            }
        }
        $lap['fotos'] = $fotos;
    }
    unset($lap);

    // Pastikan semua baris pembayaran dan buku kas terhubung ke target dana sosial aktif
    $primaryTargetRow = $pdo->query("SELECT id FROM target_dana WHERE aktif = 1 AND kategori = 'sedekah' ORDER BY urutan ASC, id ASC LIMIT 1")->fetch();
    if (!$primaryTargetRow) {
        $primaryTargetRow = $pdo->query('SELECT id FROM target_dana ORDER BY urutan ASC, id ASC LIMIT 1')->fetch();
    }
    if ($primaryTargetRow) {
        $primaryTargetId = (int)$primaryTargetRow['id'];
        $pdo->prepare('UPDATE pembayaran SET target_id = ? WHERE target_id IS NULL')->execute([$primaryTargetId]);
        $pdo->prepare(
            'UPDATE dana d
             LEFT JOIN pembayaran p ON p.id = d.pembayaran_id
             SET d.target_id = COALESCE(p.target_id, ?)
             WHERE d.target_id IS NULL'
        )->execute([$primaryTargetId]);
    }

    // Menghitung progres target dana dari saldo awal + mutasi di tabel dana
    $targets = $pdo->query("SELECT * FROM target_dana WHERE aktif = 1 AND kategori = 'sedekah' ORDER BY urutan ASC, id ASC")->fetchAll();
    $danaSumStmt = $pdo->prepare(
        "SELECT COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE -nominal END), 0) AS delta
         FROM dana WHERE target_id = ?"
    );
    $targetSedekah = [];
    foreach ($targets as $t) {
        $danaSumStmt->execute([(int)$t['id']]);
        $delta = (int)$danaSumStmt->fetchColumn();
        $t['terkumpul'] = max(0, (int)$t['terkumpul_awal'] + $delta);
        $targetSedekah[] = $t;
    }

    // Mengambil maksimal 6 dana sosial terbaru yang sudah dikonfirmasi bendahara
    $sedekahTerbaru = $pdo->query(
        "SELECT p.*, COALESCE(td.tujuan, 'Dana Sosial') AS target_tujuan
         FROM pembayaran p
         LEFT JOIN target_dana td ON td.id = p.target_id
         WHERE p.jenis = 'sedekah' AND p.status = 'dikonfirmasi'
         ORDER BY p.dibuat_pada DESC, p.id DESC
         LIMIT 6"
    )->fetchAll();

    $pengaturanBayar = $pdo->query('SELECT * FROM pengaturan_bayar WHERE id = 1 LIMIT 1')->fetch() ?: [];
    if (!empty($pengaturanBayar['qris_path'])) {
        $pengaturanBayar['qris_path'] = normalize_upload_path((string)$pengaturanBayar['qris_path']);
    }

    // Ringkasan kas keseluruhan
    $kasRow = $pdo->query(
        "SELECT
            COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE 0 END), 0) AS total_pemasukan,
            COALESCE(SUM(CASE WHEN jenis = 'Pengeluaran' THEN nominal ELSE 0 END), 0) AS total_pengeluaran
         FROM dana"
    )->fetch();
    $totalPemasukan = (int)($kasRow['total_pemasukan'] ?? 0);
    $totalPengeluaran = (int)($kasRow['total_pengeluaran'] ?? 0);

    json_out([
        'ok' => true,
        'data' => [
            'profil' => $profil,
            'program_kerja' => $programKerja,
            'pengumuman' => $pengumuman,
            'kegiatan' => $kegiatan,
            'laporan' => $laporanRows,
            'target_sedekah' => $targetSedekah,
            'sedekah_terbaru' => $sedekahTerbaru,
            'pengaturan_bayar' => $pengaturanBayar,
            'ringkasan_kas' => [
                'total_pemasukan' => $totalPemasukan,
                'total_pengeluaran' => $totalPengeluaran,
                'saldo' => $totalPemasukan - $totalPengeluaran,
            ],
        ],
    ]);
}

// ============================================================================
// 2. POST BAYAR DANA SOSIAL: Mengirim konfirmasi Dana Sosial beserta bukti transfer
// ============================================================================
if ($method === 'POST' && $action === 'bayar_infaq') {
    $d = input_data();
    $donateToken = (string)($d['donate_csrf'] ?? '');
    if (
        empty($_SESSION['donate_csrf']) ||
        $donateToken === '' ||
        !hash_equals($_SESSION['donate_csrf'], $donateToken)
    ) {
        csrf_check($d);
    }

    $clientKey = client_ip_key();
    if (!check_rate_limit('kirim_sedekah', $clientKey, 10, 10)) {
        json_out(['ok' => false, 'message' => 'Terlalu banyak pengiriman. Coba beberapa menit lagi.'], 429);
    }

    $targetId = (int)($d['target_id'] ?? 0);
    $namaPengirim = clean_text($d['nama_pengirim'] ?? '', 100);
    if ($namaPengirim === '') {
        $namaPengirim = 'Hamba Allah';
    }
    $nominal = (int)round((float)($d['nominal'] ?? 0));
    $doa = clean_text($d['doa'] ?? '', 500);
    $buktiData = (string)($d['bukti_data'] ?? '');

    $target = null;
    if ($targetId > 0) {
        $tStmt = $pdo->prepare("SELECT * FROM target_dana WHERE id = ? AND kategori = 'sedekah' AND aktif = 1 LIMIT 1");
        $tStmt->execute([$targetId]);
        $target = $tStmt->fetch();
    }
    if (!$target) {
        $target = $pdo->query("SELECT * FROM target_dana WHERE kategori = 'sedekah' AND aktif = 1 ORDER BY urutan ASC, id ASC LIMIT 1")->fetch();
    }
    if (!$target) {
        json_out(['ok' => false, 'message' => 'Tujuan dana sosial tidak tersedia.'], 400);
    }
    if ($nominal < 1000) {
        json_out(['ok' => false, 'message' => 'Nominal dana sosial minimal Rp 1.000.'], 400);
    }

    $buktiPath = save_base64_upload($buktiData, 'bukti_infaq');
    if (!$buktiPath) {
        json_out(['ok' => false, 'message' => 'Unggah bukti transfer sedekah terlebih dahulu.'], 400);
    }

    $hasPayMetode = $pdo->query("SHOW COLUMNS FROM pembayaran LIKE 'metode'")->fetch();
    if (!$hasPayMetode) {
        $pdo->exec("ALTER TABLE pembayaran ADD COLUMN metode ENUM('Cash', 'QRIS') NOT NULL DEFAULT 'QRIS' AFTER bukti_path");
    }

    $ins = $pdo->prepare(
        "INSERT INTO pembayaran (jenis, target_id, nama_pengirim, nominal, doa, bukti_path, metode, status)
         VALUES ('sedekah', ?, ?, ?, ?, ?, 'QRIS', 'menunggu')"
    );
    $ins->execute([
        (int)$target['id'],
        $namaPengirim,
        $nominal,
        $doa !== '' ? $doa : null,
        $buktiPath,
    ]);

    record_attempt('kirim_sedekah', $clientKey);
    json_out([
        'ok' => true,
        'message' => 'Terima kasih, konfirmasi ' . $target['tujuan'] . ' telah diterima dan menunggu verifikasi bendahara.',
    ]);
}

// ============================================================================
// 4. POST PENGADUAN: Mengirim pengaduan warga tanpa login & membuat nomor referensi
// ============================================================================
if ($method === 'POST' && $action === 'pengaduan') {
    $d = input_data();
    csrf_check($d);

    $clientKey = client_ip_key();
    if (!check_rate_limit('kirim_aduan', $clientKey, 8, 10)) {
        json_out(['ok' => false, 'message' => 'Terlalu banyak pengiriman pengaduan. Coba beberapa menit lagi.'], 429);
    }

    $jenis = clean_text($d['jenis'] ?? '', 60);
    $lokasi = clean_text($d['lokasi'] ?? '', 200);
    $isi = clean_text($d['isi'] ?? '', 5000);
    $kontak = clean_text($d['kontak'] ?? '', 30);

    if ($jenis === '' || $lokasi === '' || $isi === '') {
        json_out(['ok' => false, 'message' => 'Jenis masalah, lokasi, dan penjelasan wajib diisi.'], 400);
    }
    if ($kontak === '' || !preg_match('/^\+?[0-9\s-]{8,18}$/', $kontak)) {
        json_out([
            'ok' => false,
            'message' => 'Nomor WhatsApp wajib diisi dengan format yang benar (minimal 8 digit, contoh: 08123456789).',
        ], 400);
    }

    // Generate kode referensi unik format ADU-XXXXXX
    $chkStmt = $pdo->prepare('SELECT id FROM pengaduan WHERE kode_tiket = ? LIMIT 1');
    do {
        $kodeTiket = 'ADU-' . strtoupper(bin2hex(random_bytes(3)));
        $chkStmt->execute([$kodeTiket]);
    } while ($chkStmt->fetch());

    $ins = $pdo->prepare(
        "INSERT INTO pengaduan (kode_tiket, jenis, lokasi, isi, kontak, status)
         VALUES (?, ?, ?, ?, ?, 'Baru')"
    );
    $ins->execute([$kodeTiket, $jenis, $lokasi, $isi, $kontak]);

    record_attempt('kirim_aduan', $clientKey);
    json_out([
        'ok' => true,
        'message' => 'Pengaduan berhasil dikirim. Hasil dan tindak lanjut akan disampaikan melalui WhatsApp.',
        'kode_tiket' => $kodeTiket,
        'data' => [
            'status' => 'Baru',
        ],
    ]);
}

json_out(['ok' => false, 'message' => 'Endpoint publik tidak ditemukan.'], 404);
