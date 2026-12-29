<?php
/**
 * ============================================================================
 * FILE: api/admin.php
 * FUNGSI: Endpoint backend terproteksi untuk seluruh fitur Dashboard Admin.
 *
 * Pembagian Hak Akses (Role-Based Access Control / RBAC):
 * - GET  ?action=overview -> Mengambil data ringkasan & tabel sesuai peran:
 *     * Bendahara             -> Data keuangan
 *     * Sekretaris            -> Data informasi, profil, pengaduan
 *     * Ketua                 -> Data keuangan & informasi (read-only) + daftar akun admin
 * - POST (Wajib CSRF token + pengecekan peran):
 *     * Khusus Bendahara      -> proses_pembayaran, pembayaran_cash, dana_save, dana_delete, target_save
 *     * Khusus Sekretaris     -> pengaduan_reply, pengumuman_save/delete, kegiatan_save/delete,
 *                                laporan_save/delete, profil_save, program_save/delete
 *     * Ketua                 -> akun_save, akun_toggle, akun_delete
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/config.php';
enable_api_json_errors();

$pdo = db();
ensure_akun_peran_schema($pdo);
if (!$pdo->query("SHOW COLUMNS FROM pembayaran LIKE 'metode'")->fetch()) {
    $pdo->exec("ALTER TABLE pembayaran ADD COLUMN metode ENUM('Cash', 'QRIS') NOT NULL DEFAULT 'QRIS' AFTER bukti_path");
}
if (!$pdo->query("SHOW COLUMNS FROM dana LIKE 'metode'")->fetch()) {
    $pdo->exec("ALTER TABLE dana ADD COLUMN metode ENUM('Cash', 'QRIS') NOT NULL DEFAULT 'Cash' AFTER jenis");
}
if (!$pdo->query("SHOW COLUMNS FROM dana LIKE 'bukti_path'")->fetch()) {
    $pdo->exec("ALTER TABLE dana ADD COLUMN bukti_path VARCHAR(255) NULL AFTER nominal");
}
if (!$pdo->query("SHOW COLUMNS FROM pengumuman LIKE 'status'")->fetch()) {
    $pdo->exec("ALTER TABLE pengumuman ADD COLUMN status ENUM('Aktif', 'Ditunda', 'Selesai') NOT NULL DEFAULT 'Aktif' AFTER isi");
}
if (!$pdo->query("SHOW COLUMNS FROM pembayaran LIKE 'nominal_awal'")->fetch()) {
    $pdo->exec("ALTER TABLE pembayaran ADD COLUMN nominal_awal BIGINT UNSIGNED NULL, ADD COLUMN catatan_sesuai VARCHAR(255) NULL");
}
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['action'] ?? '');

// ============================================================================
// GET OVERVIEW: Mengambil statistik & data tabel sesuai hak akses peran
// ============================================================================
if ($method === 'GET' && $action === 'overview') {
    $admin = require_admin();
    $peran = normalize_peran($admin['peran']);
    $canSeeFinance = in_array($peran, ['bendahara', 'ketua'], true);
    $canSeeInfo = in_array($peran, ['sekretaris', 'ketua'], true);
    $canManageAccounts = ($peran === 'ketua');

    $totalPemasukan = 0;
    $totalPengeluaran = 0;
    $pembayaranMenunggu = 0;
    $pembayaran = [];
    $dana = [];
    $targetDana = [];
    $pengaturanBayar = null;

    if ($canSeeFinance) {
        // Sinkronisasi baris lama yang belum memiliki target_id ke target Dana Sosial aktif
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

        $kasRow = $pdo->query(
            "SELECT
                COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE 0 END), 0) AS total_pemasukan,
                COALESCE(SUM(CASE WHEN jenis = 'Pengeluaran' THEN nominal ELSE 0 END), 0) AS total_pengeluaran
             FROM dana"
        )->fetch();
        $totalPemasukan = (int)($kasRow['total_pemasukan'] ?? 0);
        $totalPengeluaran = (int)($kasRow['total_pengeluaran'] ?? 0);

        $pembayaranMenunggu = (int)$pdo->query("SELECT COUNT(*) FROM pembayaran WHERE status = 'menunggu'")->fetchColumn();

        $pembayaran = $pdo->query(
            'SELECT p.*, td.tujuan AS target_tujuan, a.nama AS diproses_oleh_nama
             FROM pembayaran p
             LEFT JOIN target_dana td ON td.id = p.target_id
             LEFT JOIN akun_admin a ON a.id = p.diproses_oleh
             ORDER BY p.dibuat_pada DESC, p.id DESC'
        )->fetchAll();
        foreach ($pembayaran as &$payRow) {
            if (!empty($payRow['bukti_path'])) {
                $payRow['bukti_path'] = normalize_upload_path((string)$payRow['bukti_path']);
            }
        }
        unset($payRow);

        $dana = $pdo->query(
            'SELECT d.*, td.tujuan AS target_tujuan, COALESCE(d.bukti_path, p.bukti_path) AS bukti_path
             FROM dana d
             LEFT JOIN target_dana td ON td.id = d.target_id
             LEFT JOIN pembayaran p ON p.id = d.pembayaran_id
             ORDER BY d.tanggal DESC, d.id DESC'
        )->fetchAll();
        foreach ($dana as &$danaRow) {
            if (!empty($danaRow['bukti_path'])) {
                $danaRow['bukti_path'] = normalize_upload_path((string)$danaRow['bukti_path']);
            }
        }
        unset($danaRow);

        $targetDana = $pdo->query('SELECT * FROM target_dana ORDER BY urutan ASC, id ASC')->fetchAll();
        $sumStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE -nominal END), 0)
             FROM dana WHERE target_id = ?"
        );
        foreach ($targetDana as &$td) {
            $sumStmt->execute([(int)$td['id']]);
            $td['terkumpul'] = max(0, (int)$td['terkumpul_awal'] + (int)$sumStmt->fetchColumn());
        }
        unset($td);

        $pengaturanBayar = $pdo->query('SELECT * FROM pengaturan_bayar WHERE id = 1 LIMIT 1')->fetch() ?: null;
        if ($pengaturanBayar && !empty($pengaturanBayar['qris_path'])) {
            $pengaturanBayar['qris_path'] = normalize_upload_path((string)$pengaturanBayar['qris_path']);
        }
    }

    $pengaduanBaru = 0;
    $totalPengumuman = 0;
    $totalKegiatan = 0;
    $totalLaporan = 0;
    $pengaduan = [];
    $pengumuman = [];
    $kegiatan = [];
    $laporan = [];
    $profil = null;
    $programKerja = [];

    if ($canSeeInfo) {
        $pengaduanBaru = (int)$pdo->query("SELECT COUNT(*) FROM pengaduan WHERE status = 'Baru'")->fetchColumn();
        $totalPengumuman = (int)$pdo->query('SELECT COUNT(*) FROM pengumuman')->fetchColumn();
        $totalKegiatan = (int)$pdo->query('SELECT COUNT(*) FROM kegiatan')->fetchColumn();
        $totalLaporan = (int)$pdo->query('SELECT COUNT(*) FROM laporan')->fetchColumn();

        $pengaduan = $pdo->query(
            'SELECT p.*, a.nama AS dibalas_oleh_nama
             FROM pengaduan p
             LEFT JOIN akun_admin a ON a.id = p.dibalas_oleh
             ORDER BY p.dibuat_pada DESC, p.id DESC'
        )->fetchAll();
        $pengumuman = $pdo->query('SELECT * FROM pengumuman ORDER BY tanggal DESC, id DESC')->fetchAll();
        $kegiatan = $pdo->query('SELECT * FROM kegiatan ORDER BY tanggal DESC, id DESC')->fetchAll();
        $laporan = $pdo->query('SELECT * FROM laporan ORDER BY tanggal DESC, id DESC')->fetchAll();
        $fotoStmt = $pdo->prepare('SELECT * FROM foto_laporan WHERE laporan_id = ? ORDER BY urutan ASC, id ASC');
        foreach ($laporan as &$lap) {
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

        $profil = $pdo->query('SELECT * FROM profil WHERE id = 1 LIMIT 1')->fetch() ?: null;
        $programKerja = $pdo->query('SELECT * FROM program_kerja ORDER BY id ASC')->fetchAll();
    }

    $akunAdmin = $canManageAccounts
        ? $pdo->query('SELECT id, nama, email, peran, aktif, login_terakhir, dibuat_pada FROM akun_admin ORDER BY id ASC')->fetchAll()
        : [];

    json_out([
        'ok' => true,
        'stats' => [
            'total_pemasukan' => $totalPemasukan,
            'total_pengeluaran' => $totalPengeluaran,
            'saldo_kas' => $totalPemasukan - $totalPengeluaran,
            'pembayaran_menunggu' => $pembayaranMenunggu,
            'pengaduan_baru' => $pengaduanBaru,
            'total_pengumuman' => $totalPengumuman,
            'total_kegiatan' => $totalKegiatan,
            'total_laporan' => $totalLaporan,
        ],
        'data' => [
            'pembayaran' => $pembayaran,
            'dana' => $dana,
            'target_dana' => $targetDana,
            'pengaduan' => $pengaduan,
            'pengumuman' => $pengumuman,
            'kegiatan' => $kegiatan,
            'laporan' => $laporan,
            'profil' => $profil,
            'program_kerja' => $programKerja,
            'pengaturan_bayar' => $pengaturanBayar,
            'akun_admin' => $akunAdmin,
        ],
    ]);
}

// Semua aksi perubahan data wajib menggunakan HTTP POST dan token CSRF valid
if ($method !== 'POST') {
    json_out(['ok' => false, 'message' => 'Metode tidak diizinkan.'], 405);
}

$d = input_data();
csrf_check($d);

// ============================================================================
// FITUR KEUANGAN (KHUSUS PERAN BENDAHARA)
// ============================================================================

// Verifikasi (Konfirmasi) atau Tolak pembayaran Infaq Masjid
if ($action === 'proses_pembayaran') {
    $admin = require_roles(['bendahara']);
    $id = (int)($d['id'] ?? 0);
    $aksi = (string)($d['aksi'] ?? '');
    $alasanTolak = clean_text($d['alasan_tolak'] ?? '', 255);

    $stmt = $pdo->prepare('SELECT * FROM pembayaran WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $pay = $stmt->fetch();
    if (!$pay) {
        json_out(['ok' => false, 'message' => 'Pembayaran tidak ditemukan.'], 404);
    }
    if ($pay['status'] !== 'menunggu') {
        json_out(['ok' => false, 'message' => 'Pembayaran ini sudah diproses sebelumnya.'], 400);
    }

    if ($aksi === 'tolak') {
        $upd = $pdo->prepare(
            "UPDATE pembayaran SET status = 'ditolak', alasan_tolak = ?, diproses_oleh = ?, diproses_pada = NOW() WHERE id = ?"
        );
        $upd->execute([
            $alasanTolak !== '' ? $alasanTolak : 'Bukti transfer tidak sesuai atau tidak terbaca.',
            (int)$admin['id'],
            $id,
        ]);
        json_out(['ok' => true, 'message' => 'Pembayaran ditolak.']);
    }

    $nominalBaru = 0;
    $catatan = '';
    if ($aksi === 'sesuaikan') {
        $nominalBaru = (int)($d['nominal'] ?? 0);
        $catatan = clean_text($d['catatan'] ?? '', 255);
        if ($nominalBaru <= 0 || $catatan === '') {
            json_out(['ok' => false, 'message' => 'Isi nominal yang masuk dan alasannya.'], 422);
        }
    } elseif ($aksi !== 'konfirmasi') {
        json_out(['ok' => false, 'message' => 'Aksi tidak dikenal.'], 422);
    }

    // Gunakan transaksi database agar update pembayaran dan buku kas selalu konsisten
    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare(
            "UPDATE pembayaran SET status = 'dikonfirmasi', alasan_tolak = NULL, diproses_oleh = ?, diproses_pada = NOW() WHERE id = ?"
        );
        $upd->execute([(int)$admin['id'], $id]);

        // Nominal dikoreksi sesuai mutasi rekening, angka awal tetap disimpan
        if ($aksi === 'sesuaikan') {
            $pdo->prepare('UPDATE pembayaran SET nominal_awal = nominal, nominal = ?, catatan_sesuai = ? WHERE id = ?')
                ->execute([$nominalBaru, $catatan, $id]);
            $pay['nominal'] = $nominalBaru;
        }

        $targetId = null;
        $tujuan = 'Dana Sosial';
        $tRow = null;
        if (!empty($pay['target_id'])) {
            $tStmt = $pdo->prepare('SELECT id, tujuan FROM target_dana WHERE id = ? LIMIT 1');
            $tStmt->execute([(int)$pay['target_id']]);
            $tRow = $tStmt->fetch();
        }
        if (!$tRow) {
            $tRow = $pdo->query("SELECT id, tujuan FROM target_dana WHERE aktif = 1 AND kategori = 'sedekah' ORDER BY urutan ASC, id ASC LIMIT 1")->fetch();
            if (!$tRow) {
                $tRow = $pdo->query('SELECT id, tujuan FROM target_dana ORDER BY urutan ASC, id ASC LIMIT 1')->fetch();
            }
        }
        if ($tRow) {
            $targetId = (int)$tRow['id'];
            $tujuan = (string)$tRow['tujuan'];
            if (empty($pay['target_id']) || (int)$pay['target_id'] !== $targetId) {
                $pdo->prepare('UPDATE pembayaran SET target_id = ? WHERE id = ?')->execute([$targetId, $id]);
            }
        }
        $ket = $tujuan . ' - ' . (string)$pay['nama_pengirim'];

        // Catat otomatis ke tabel dana (buku kas) jika belum pernah tercatat
        $chkDana = $pdo->prepare('SELECT id FROM dana WHERE pembayaran_id = ? LIMIT 1');
        $chkDana->execute([$id]);
        if (!$chkDana->fetch()) {
            $payMetode = (($pay['metode'] ?? 'QRIS') === 'Cash') ? 'Cash' : 'QRIS';
            $insDana = $pdo->prepare(
                "INSERT INTO dana (tanggal, keterangan, jenis, metode, nominal, bukti_path, target_id, pembayaran_id)
                 VALUES (CURDATE(), ?, 'Pemasukan', ?, ?, ?, ?, ?)"
            );
            $insDana->execute([
                clean_text($ket, 200),
                $payMetode,
                (int)$pay['nominal'],
                !empty($pay['bukti_path']) ? (string)$pay['bukti_path'] : null,
                $targetId,
                $id,
            ]);
        }

        $pdo->commit();
        json_out(['ok' => true, 'message' => 'Pembayaran dikonfirmasi dan masuk ke buku kas.']);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_out(['ok' => false, 'message' => 'Gagal memproses pembayaran.'], 500);
    }
}

// Catat pembayaran cash (Dana Sosial) langsung oleh Bendahara
if ($action === 'pembayaran_cash') {
    $admin = require_roles(['bendahara']);
    $tanggal = clean_text($d['tanggal'] ?? '', 20);
    if ($tanggal === '') {
        $tanggal = date('Y-m-d');
    }
    $namaPengirim = clean_text($d['nama_pengirim'] ?? '', 100);
    $nominal = (int)round((float)($d['nominal'] ?? 0));
    $targetId = !empty($d['target_id']) ? (int)$d['target_id'] : null;
    $doa = clean_text($d['doa'] ?? '', 500);
    $buktiData = (string)($d['bukti_data'] ?? '');

    if ($namaPengirim === '') {
        json_out(['ok' => false, 'message' => 'Nama pengirim / warga wajib diisi.'], 400);
    }
    if ($nominal <= 0) {
        json_out(['ok' => false, 'message' => 'Nominal pembayaran cash harus lebih dari 0.'], 400);
    }
    if ($buktiData === '') {
        json_out(['ok' => false, 'message' => 'Foto bukti pembayaran cash wajib diunggah.'], 400);
    }
    $buktiPath = save_base64_upload($buktiData, 'bukti_cash', true);
    if (!$buktiPath) {
        json_out(['ok' => false, 'message' => 'Foto bukti pembayaran cash wajib berformat JPG, PNG, WEBP, atau GIF.'], 400);
    }

    $tujuan = 'Dana Sosial';
    $tRow = null;
    if ($targetId) {
        $tStmt = $pdo->prepare('SELECT id, tujuan FROM target_dana WHERE id = ? LIMIT 1');
        $tStmt->execute([$targetId]);
        $tRow = $tStmt->fetch();
    }
    if (!$tRow) {
        $tRow = $pdo->query("SELECT id, tujuan FROM target_dana WHERE aktif = 1 AND kategori = 'sedekah' ORDER BY urutan ASC, id ASC LIMIT 1")->fetch();
        if (!$tRow) {
            $tRow = $pdo->query('SELECT id, tujuan FROM target_dana ORDER BY urutan ASC, id ASC LIMIT 1')->fetch();
        }
    }
    if ($tRow) {
        $targetId = (int)$tRow['id'];
        $tujuan = (string)$tRow['tujuan'];
    } else {
        $targetId = null;
    }

    $pdo->beginTransaction();
    try {
        $insPay = $pdo->prepare(
            "INSERT INTO pembayaran (jenis, target_id, nama_pengirim, nominal, doa, bukti_path, metode, status, diproses_oleh, diproses_pada, dibuat_pada)
             VALUES ('sedekah', ?, ?, ?, ?, ?, 'Cash', 'dikonfirmasi', ?, NOW(), CONCAT(?, ' ', TIME(NOW())))"
        );
        $insPay->execute([
            $targetId,
            $namaPengirim,
            $nominal,
            $doa !== '' ? $doa : null,
            $buktiPath,
            (int)$admin['id'],
            $tanggal,
        ]);
        $payId = (int)$pdo->lastInsertId();

        $ket = clean_text($tujuan . ' - ' . $namaPengirim . ' (Cash)', 200);
        $insDana = $pdo->prepare(
            "INSERT INTO dana (tanggal, keterangan, jenis, metode, nominal, bukti_path, target_id, pembayaran_id)
             VALUES (?, ?, 'Pemasukan', 'Cash', ?, ?, ?, ?)"
        );
        $insDana->execute([$tanggal, $ket, $nominal, $buktiPath, $targetId, $payId]);

        $pdo->commit();
        json_out(['ok' => true, 'message' => 'Pembayaran cash dicatat dan masuk ke buku kas serta jumlah terkumpul.']);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_out(['ok' => false, 'message' => 'Gagal mencatat pembayaran cash.'], 500);
    }
}

// Tambah transaksi kas manual (Pemasukan / Pengeluaran)
if ($action === 'dana_save') {
    require_roles(['bendahara']);
    $tanggal = clean_text($d['tanggal'] ?? '', 20);
    if ($tanggal === '') {
        $tanggal = date('Y-m-d');
    }
    $keterangan = clean_text($d['keterangan'] ?? '', 200);
    $jenis = ($d['jenis'] ?? '') === 'Pengeluaran' ? 'Pengeluaran' : 'Pemasukan';
    $metode = ($d['metode'] ?? '') === 'QRIS' ? 'QRIS' : 'Cash';
    $nominal = (int)round((float)($d['nominal'] ?? 0));
    $targetId = !empty($d['target_id']) ? (int)$d['target_id'] : null;
    $buktiData = (string)($d['bukti_data'] ?? '');

    if ($keterangan === '' || $nominal <= 0) {
        json_out(['ok' => false, 'message' => 'Keterangan dan nominal positif wajib diisi.'], 400);
    }
    if ($buktiData === '') {
        json_out(['ok' => false, 'message' => 'Foto bukti pembayaran/transaksi wajib diunggah.'], 400);
    }
    $buktiPath = save_base64_upload($buktiData, 'bukti_kas', true);
    if (!$buktiPath) {
        json_out(['ok' => false, 'message' => 'Foto bukti transaksi wajib berformat JPG, PNG, WEBP, atau GIF.'], 400);
    }

    $tRow = null;
    if ($targetId) {
        $tStmt = $pdo->prepare('SELECT id, tujuan, terkumpul_awal FROM target_dana WHERE id = ? LIMIT 1');
        $tStmt->execute([$targetId]);
        $tRow = $tStmt->fetch();
    }
    if (!$tRow) {
        $tRow = $pdo->query("SELECT id, tujuan, terkumpul_awal FROM target_dana WHERE aktif = 1 AND kategori = 'sedekah' ORDER BY urutan ASC, id ASC LIMIT 1")->fetch();
        if (!$tRow) {
            $tRow = $pdo->query('SELECT id, tujuan, terkumpul_awal FROM target_dana ORDER BY urutan ASC, id ASC LIMIT 1')->fetch();
        }
    }
    $targetId = $tRow ? (int)$tRow['id'] : null;

    $pdo->beginTransaction();
    try {
        if ($jenis === 'Pengeluaran') {
            $saldoStmt = $pdo->query(
                "SELECT COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE -nominal END), 0) FROM dana FOR UPDATE"
            );
            $saldoKas = (int)$saldoStmt->fetchColumn();
            if ($nominal > $saldoKas) {
                $pdo->rollBack();
                $saldoTersedia = max(0, $saldoKas);
                json_out([
                    'ok' => false,
                    'message' => 'Pengeluaran melebihi saldo kas tersedia (Rp ' . number_format($saldoTersedia, 0, ',', '.') . '). Saldo kas tidak boleh minus.',
                ], 400);
            }
            if ($tRow) {
                $tDeltaStmt = $pdo->prepare(
                    "SELECT COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE -nominal END), 0) FROM dana WHERE target_id = ? FOR UPDATE"
                );
                $tDeltaStmt->execute([$targetId]);
                $targetSaldo = (int)$tRow['terkumpul_awal'] + (int)$tDeltaStmt->fetchColumn();
                if ($nominal > $targetSaldo) {
                    $pdo->rollBack();
                    $targetTersedia = max(0, $targetSaldo);
                    json_out([
                        'ok' => false,
                        'message' => 'Pengeluaran melebihi saldo target ' . (string)$tRow['tujuan'] . ' tersedia (Rp ' . number_format($targetTersedia, 0, ',', '.') . ').',
                    ], 400);
                }
            }
        }

        $ins = $pdo->prepare(
            'INSERT INTO dana (tanggal, keterangan, jenis, metode, nominal, bukti_path, target_id, pembayaran_id) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)'
        );
        $ins->execute([$tanggal, $keterangan, $jenis, $metode, $nominal, $buktiPath, $targetId]);
        $pdo->commit();
        json_out([
            'ok' => true,
            'message' => $tRow
                ? 'Transaksi kas berhasil dicatat dan terhubung ke ' . (string)$tRow['tujuan'] . '.'
                : 'Transaksi kas berhasil dicatat.',
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_out(['ok' => false, 'message' => 'Gagal mencatat transaksi kas.'], 500);
    }
}

// Hapus transaksi kas manual (transaksi otomatis dari pembayaran tidak dapat dihapus)
if ($action === 'dana_delete') {
    require_roles(['bendahara']);
    $id = (int)($d['id'] ?? 0);

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT pembayaran_id, jenis, nominal, target_id FROM dana WHERE id = ? LIMIT 1 FOR UPDATE');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            $pdo->rollBack();
            json_out(['ok' => false, 'message' => 'Data kas tidak ditemukan.'], 404);
        }
        if (!empty($row['pembayaran_id'])) {
            $pdo->rollBack();
            json_out(['ok' => false, 'message' => 'Transaksi otomatis dari pembayaran terverifikasi tidak dapat dihapus langsung.'], 400);
        }
        if (($row['jenis'] ?? '') === 'Pemasukan') {
            $saldoStmt = $pdo->query(
                "SELECT COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE -nominal END), 0) FROM dana FOR UPDATE"
            );
            $saldoKas = (int)$saldoStmt->fetchColumn();
            if ($saldoKas - (int)$row['nominal'] < 0) {
                $pdo->rollBack();
                json_out([
                    'ok' => false,
                    'message' => 'Transaksi pemasukan ini tidak dapat dihapus karena akan membuat saldo kas menjadi minus.',
                ], 400);
            }
            if (!empty($row['target_id'])) {
                $tStmt = $pdo->prepare('SELECT id, tujuan, terkumpul_awal FROM target_dana WHERE id = ? LIMIT 1');
                $tStmt->execute([(int)$row['target_id']]);
                $tRow = $tStmt->fetch();
                if ($tRow) {
                    $tDeltaStmt = $pdo->prepare(
                        "SELECT COALESCE(SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE -nominal END), 0) FROM dana WHERE target_id = ? FOR UPDATE"
                    );
                    $tDeltaStmt->execute([(int)$row['target_id']]);
                    $targetSaldo = (int)$tRow['terkumpul_awal'] + (int)$tDeltaStmt->fetchColumn();
                    if ($targetSaldo - (int)$row['nominal'] < 0) {
                        $pdo->rollBack();
                        json_out([
                            'ok' => false,
                            'message' => 'Transaksi pemasukan ini tidak dapat dihapus karena akan membuat saldo target ' . (string)$tRow['tujuan'] . ' menjadi minus.',
                        ], 400);
                    }
                }
            }
        }
        $pdo->prepare('DELETE FROM dana WHERE id = ?')->execute([$id]);
        $pdo->commit();
        json_out(['ok' => true, 'message' => 'Transaksi kas dihapus.']);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_out(['ok' => false, 'message' => 'Gagal menghapus transaksi kas.'], 500);
    }
}

// Simpan / ubah target dana (Dana Sosial)
if ($action === 'target_save') {
    require_roles(['bendahara']);
    $id = !empty($d['id']) ? (int)$d['id'] : null;
    $tujuan = clean_text($d['tujuan'] ?? '', 100);
    $kategori = 'sedekah';
    $label = clean_text($d['label'] ?? '', 40);
    if ($label === '') {
        $label = 'Dana Sosial';
    }
    $deskripsi = clean_text($d['deskripsi'] ?? '', 255);
    $nominalTarget = max(0, (int)round((float)($d['nominal_target'] ?? 0)));
    $terkumpulAwal = max(0, (int)round((float)($d['terkumpul_awal'] ?? 0)));
    $aktif = (isset($d['aktif']) && ((int)$d['aktif'] === 0 || $d['aktif'] === false)) ? 0 : 1;
    $urutan = max(1, (int)($d['urutan'] ?? 1));

    if ($tujuan === '') {
        json_out(['ok' => false, 'message' => 'Nama tujuan dana wajib diisi.'], 400);
    }

    $dup = $pdo->prepare('SELECT id FROM target_dana WHERE tujuan = ? AND id <> ? LIMIT 1');
    $dup->execute([$tujuan, $id ?: 0]);
    if ($dup->fetch()) {
        json_out(['ok' => false, 'message' => "Nama target dana \"$tujuan\" sudah terdaftar."], 400);
    }

    if ($id) {
        $upd = $pdo->prepare(
            'UPDATE target_dana SET tujuan = ?, kategori = ?, label = ?, deskripsi = ?, nominal_target = ?, terkumpul_awal = ?, aktif = ?, urutan = ? WHERE id = ?'
        );
        $upd->execute([$tujuan, $kategori, $label, $deskripsi, $nominalTarget, $terkumpulAwal, $aktif, $urutan, $id]);
    } else {
        $ins = $pdo->prepare(
            'INSERT INTO target_dana (tujuan, kategori, label, deskripsi, nominal_target, terkumpul_awal, aktif, urutan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([$tujuan, $kategori, $label, $deskripsi, $nominalTarget, $terkumpulAwal, $aktif, $urutan]);
    }
    json_out(['ok' => true, 'message' => 'Target dana disimpan.']);
}

// Perbarui informasi & gambar QRIS pembayaran
if ($action === 'pengaturan_bayar') {
    require_roles(['bendahara']);
    $hapusQris = !empty($d['hapus_qris']);
    if ($hapusQris) {
        $pdo->prepare('UPDATE pengaturan_bayar SET qris_path = NULL WHERE id = 1')->execute();
        json_out(['ok' => true, 'message' => 'Gambar QRIS dihapus.']);
    }

    $atasNama = clean_text($d['atas_nama'] ?? '', 100);
    $catatan = clean_text($d['catatan'] ?? '', 500);
    if ($atasNama === '') {
        json_out(['ok' => false, 'message' => 'Nama pemilik QRIS (Atas Nama) wajib diisi.'], 400);
    }

    $qrisPath = !empty($d['qris_data']) ? save_base64_upload((string)$d['qris_data'], 'qris', true) : null;

    if ($qrisPath) {
        $stmt = $pdo->prepare(
            'INSERT INTO pengaturan_bayar (id, atas_nama, qris_path, catatan)
             VALUES (1, ?, ?, ?)
             ON DUPLICATE KEY UPDATE atas_nama = VALUES(atas_nama), qris_path = VALUES(qris_path), catatan = VALUES(catatan)'
        );
        $stmt->execute([$atasNama, $qrisPath, $catatan]);
    } else {
        $stmt = $pdo->prepare(
            'INSERT INTO pengaturan_bayar (id, atas_nama, catatan)
             VALUES (1, ?, ?)
             ON DUPLICATE KEY UPDATE atas_nama = VALUES(atas_nama), catatan = VALUES(catatan)'
        );
        $stmt->execute([$atasNama, $catatan]);
    }
    json_out([
        'ok' => true,
        'message' => $qrisPath ? 'Gambar & pengaturan QRIS berhasil disimpan.' : 'Pengaturan QRIS diperbarui.',
    ]);
}

// ============================================================================
// FITUR INFORMASI & PENGADUAN (KHUSUS PERAN SEKRETARIS)
// ============================================================================

// Balas pengaduan warga & ubah status nomor referensi
if ($action === 'pengaduan_reply') {
    $admin = require_roles(['sekretaris']);
    $id = (int)($d['id'] ?? 0);
    $status = in_array(($d['status'] ?? ''), ['Baru', 'Diproses', 'Selesai'], true) ? (string)$d['status'] : 'Diproses';
    $balasan = clean_text($d['balasan'] ?? '', 5000);

    $chk = $pdo->prepare('SELECT id FROM pengaduan WHERE id = ? LIMIT 1');
    $chk->execute([$id]);
    if (!$chk->fetch()) {
        json_out(['ok' => false, 'message' => 'Pengaduan tidak ditemukan.'], 404);
    }

    if ($balasan !== '') {
        $pdo->prepare('UPDATE pengaduan SET status = ?, balasan = ?, dibalas_oleh = ?, dibalas_pada = NOW() WHERE id = ?')
            ->execute([$status, $balasan, (int)$admin['id'], $id]);
    } else {
        $pdo->prepare('UPDATE pengaduan SET status = ? WHERE id = ?')->execute([$status, $id]);
    }
    json_out(['ok' => true, 'message' => 'Pengaduan berhasil diperbarui.']);
}

// Simpan pengumuman baru / edit pengumuman
if ($action === 'pengumuman_save') {
    require_roles(['sekretaris']);
    $id = !empty($d['id']) ? (int)$d['id'] : null;
    $judul = clean_text($d['judul'] ?? '', 150);
    $tanggal = clean_text($d['tanggal'] ?? '', 20);
    if ($tanggal === '') {
        $tanggal = date('Y-m-d');
    }
    $isi = clean_text($d['isi'] ?? '', 5000);
    $status = in_array(($d['status'] ?? ''), ['Aktif', 'Ditunda', 'Selesai'], true)
        ? (string)$d['status']
        : 'Aktif';

    if ($judul === '' || $isi === '') {
        json_out(['ok' => false, 'message' => 'Judul dan isi informasi wajib diisi.'], 400);
    }

    if ($id) {
        $pdo->prepare('UPDATE pengumuman SET judul = ?, tanggal = ?, isi = ?, status = ? WHERE id = ?')
            ->execute([$judul, $tanggal, $isi, $status, $id]);
    } else {
        $pdo->prepare('INSERT INTO pengumuman (judul, tanggal, isi, status) VALUES (?, ?, ?, ?)')
            ->execute([$judul, $tanggal, $isi, $status]);
    }
    json_out(['ok' => true, 'message' => $id ? 'Informasi berhasil diperbarui.' : 'Informasi disimpan.']);
}

// Ubah status informasi (Aktif / Ditunda / Selesai)
if ($action === 'pengumuman_status') {
    require_roles(['sekretaris']);
    $id = (int)($d['id'] ?? 0);
    $status = (string)($d['status'] ?? '');
    if (!in_array($status, ['Aktif', 'Ditunda', 'Selesai'], true)) {
        json_out(['ok' => false, 'message' => 'Status informasi tidak valid.'], 400);
    }
    $upd = $pdo->prepare('UPDATE pengumuman SET status = ? WHERE id = ?');
    $upd->execute([$status, $id]);
    if ($upd->rowCount() === 0) {
        $chk = $pdo->prepare('SELECT id FROM pengumuman WHERE id = ? LIMIT 1');
        $chk->execute([$id]);
        if (!$chk->fetch()) {
            json_out(['ok' => false, 'message' => 'Informasi tidak ditemukan.'], 404);
        }
    }
    json_out(['ok' => true, 'message' => 'Status informasi diubah menjadi ' . $status . '.']);
}

// Hapus informasi
if ($action === 'pengumuman_delete') {
    require_roles(['sekretaris']);
    $pdo->prepare('DELETE FROM pengumuman WHERE id = ?')->execute([(int)($d['id'] ?? 0)]);
    json_out(['ok' => true, 'message' => 'Informasi dihapus.']);
}

// Simpan / edit jadwal kegiatan
if ($action === 'kegiatan_save') {
    require_roles(['sekretaris']);
    $id = !empty($d['id']) ? (int)$d['id'] : null;
    $judul = clean_text($d['judul'] ?? '', 150);
    $tanggal = clean_text($d['tanggal'] ?? '', 20);
    if ($tanggal === '') {
        $tanggal = date('Y-m-d');
    }
    $jam = clean_text($d['jam'] ?? '', 20);
    $tempat = clean_text($d['tempat'] ?? '', 150);
    $deskripsi = clean_text($d['deskripsi'] ?? '', 5000);
    $pj = clean_text($d['penanggung_jawab'] ?? '', 100);
    $status = in_array(($d['status'] ?? ''), ['Terjadwal', 'Ditunda', 'Selesai'], true)
        ? (string)$d['status']
        : 'Terjadwal';

    if ($judul === '') {
        json_out(['ok' => false, 'message' => 'Judul kegiatan wajib diisi.'], 400);
    }

    if ($id) {
        $pdo->prepare('UPDATE kegiatan SET judul = ?, tanggal = ?, jam = ?, tempat = ?, deskripsi = ?, penanggung_jawab = ?, status = ? WHERE id = ?')
            ->execute([$judul, $tanggal, $jam, $tempat, $deskripsi, $pj, $status, $id]);
    } else {
        $pdo->prepare('INSERT INTO kegiatan (judul, tanggal, jam, tempat, deskripsi, penanggung_jawab, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$judul, $tanggal, $jam, $tempat, $deskripsi, $pj, $status]);
    }
    json_out(['ok' => true, 'message' => $id ? 'Jadwal kegiatan berhasil diperbarui.' : 'Jadwal kegiatan disimpan.']);
}

// Ubah status kegiatan (Terjadwal / Ditunda / Selesai)
if ($action === 'kegiatan_status') {
    require_roles(['sekretaris']);
    $id = (int)($d['id'] ?? 0);
    $status = (string)($d['status'] ?? '');
    if (!in_array($status, ['Terjadwal', 'Ditunda', 'Selesai'], true)) {
        json_out(['ok' => false, 'message' => 'Status kegiatan tidak valid.'], 400);
    }
    $upd = $pdo->prepare('UPDATE kegiatan SET status = ? WHERE id = ?');
    $upd->execute([$status, $id]);
    if ($upd->rowCount() === 0) {
        $chk = $pdo->prepare('SELECT id FROM kegiatan WHERE id = ? LIMIT 1');
        $chk->execute([$id]);
        if (!$chk->fetch()) {
            json_out(['ok' => false, 'message' => 'Kegiatan tidak ditemukan.'], 404);
        }
    }
    json_out(['ok' => true, 'message' => 'Status kegiatan diubah menjadi ' . $status . '.']);
}

// Hapus jadwal kegiatan
if ($action === 'kegiatan_delete') {
    require_roles(['sekretaris']);
    $pdo->prepare('DELETE FROM kegiatan WHERE id = ?')->execute([(int)($d['id'] ?? 0)]);
    json_out(['ok' => true, 'message' => 'Kegiatan dihapus.']);
}

// Simpan / edit laporan kegiatan beserta multi-foto dokumentasi
if ($action === 'laporan_save') {
    require_roles(['sekretaris']);
    $id = !empty($d['id']) ? (int)$d['id'] : null;
    $kegiatanId = !empty($d['kegiatan_id']) ? (int)$d['kegiatan_id'] : null;
    $judul = clean_text($d['judul'] ?? '', 150);
    $tanggal = clean_text($d['tanggal'] ?? '', 20);
    if ($tanggal === '') {
        $tanggal = date('Y-m-d');
    }
    $ringkasan = clean_text($d['ringkasan'] ?? '', 5000);
    $rincian = clean_text($d['rincian_dana'] ?? '', 500);
    $rawFotoList = is_array($d['foto_data_list'] ?? null) ? $d['foto_data_list'] : [];
    $hasKeepIds = array_key_exists('keep_foto_ids', $d) && is_array($d['keep_foto_ids']);
    $keepIds = $hasKeepIds ? array_map('intval', $d['keep_foto_ids']) : [];

    if ($judul === '' || $ringkasan === '') {
        json_out(['ok' => false, 'message' => 'Judul dan ringkasan laporan wajib diisi.'], 400);
    }

    if ($kegiatanId !== null) {
        $dupLap = $pdo->prepare('SELECT id FROM laporan WHERE kegiatan_id = ? AND id <> ? LIMIT 1');
        $dupLap->execute([$kegiatanId, $id ?: 0]);
        if ($dupLap->fetch()) {
            json_out(['ok' => false, 'message' => 'Kegiatan ini sudah memiliki laporan.'], 400);
        }
    }

    $existingFotos = [];
    $keptCount = 0;
    if ($id) {
        $chkLap = $pdo->prepare('SELECT id FROM laporan WHERE id = ? LIMIT 1');
        $chkLap->execute([$id]);
        if (!$chkLap->fetch()) {
            json_out(['ok' => false, 'message' => 'Laporan tidak ditemukan.'], 404);
        }
        $existingStmt = $pdo->prepare('SELECT id, foto_path FROM foto_laporan WHERE laporan_id = ? ORDER BY urutan ASC, id ASC');
        $existingStmt->execute([$id]);
        $existingFotos = $existingStmt->fetchAll();
        if ($hasKeepIds) {
            foreach ($existingFotos as $ef) {
                if (in_array((int)$ef['id'], $keepIds, true)) {
                    $keptCount++;
                }
            }
        } else {
            $keptCount = count($existingFotos);
        }
    }

    $remainingSlots = max(0, 15 - $keptCount);
    $fotoDataList = array_slice($rawFotoList, 0, $remainingSlots);

    $savedPaths = [];
    foreach ($fotoDataList as $rawFoto) {
        if (!is_string($rawFoto) || trim($rawFoto) === '') {
            continue;
        }
        $p = save_base64_upload($rawFoto, 'laporan', true);
        if ($p) {
            $savedPaths[] = $p;
        }
    }

    $filesToDelete = [];
    try {
        $pdo->beginTransaction();

        if ($id) {
            $pdo->prepare('UPDATE laporan SET kegiatan_id = ?, judul = ?, tanggal = ?, ringkasan = ?, rincian_dana = ? WHERE id = ?')
                ->execute([$kegiatanId, $judul, $tanggal, $ringkasan, $rincian, $id]);
            $laporanId = $id;

            if ($hasKeepIds) {
                $delFotoStmt = $pdo->prepare('DELETE FROM foto_laporan WHERE id = ?');
                foreach ($existingFotos as $ef) {
                    if (!in_array((int)$ef['id'], $keepIds, true)) {
                        $delFotoStmt->execute([(int)$ef['id']]);
                        $filesToDelete[] = (string)$ef['foto_path'];
                    }
                }
            }
        } else {
            $pdo->prepare('INSERT INTO laporan (kegiatan_id, judul, tanggal, ringkasan, rincian_dana) VALUES (?, ?, ?, ?, ?)')
                ->execute([$kegiatanId, $judul, $tanggal, $ringkasan, $rincian]);
            $laporanId = (int)$pdo->lastInsertId();
        }

        $maxUrutanStmt = $pdo->prepare('SELECT COALESCE(MAX(urutan), 0) FROM foto_laporan WHERE laporan_id = ?');
        $maxUrutanStmt->execute([$laporanId]);
        $nextUrutan = (int)$maxUrutanStmt->fetchColumn() + 1;

        $insFoto = $pdo->prepare('INSERT INTO foto_laporan (laporan_id, foto_path, urutan) VALUES (?, ?, ?)');
        foreach ($savedPaths as $sp) {
            $insFoto->execute([$laporanId, $sp, $nextUrutan++]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        foreach ($savedPaths as $sp) {
            remove_uploaded_file($sp);
        }
        throw $e;
    }

    foreach ($filesToDelete as $oldPath) {
        remove_uploaded_file($oldPath);
    }

    json_out(['ok' => true, 'message' => 'Laporan kegiatan disimpan.']);
}

// Hapus laporan kegiatan beserta file foto dokumentasinya
if ($action === 'laporan_delete') {
    require_roles(['sekretaris']);
    $id = (int)($d['id'] ?? 0);
    $fotoStmt = $pdo->prepare('SELECT foto_path FROM foto_laporan WHERE laporan_id = ?');
    $fotoStmt->execute([$id]);
    $fotoPaths = $fotoStmt->fetchAll(PDO::FETCH_COLUMN);

    $pdo->prepare('DELETE FROM laporan WHERE id = ?')->execute([$id]);

    foreach ($fotoPaths as $fp) {
        remove_uploaded_file((string)$fp);
    }
    json_out(['ok' => true, 'message' => 'Laporan dihapus.']);
}

// Simpan profil Karang Taruna (alamat, tanggal pembentukan, sejarah, visi, misi)
if ($action === 'profil_save') {
    require_roles(['sekretaris']);
    $sejarah = clean_text($d['sejarah'] ?? '', 5000);
    $tgl = clean_text($d['tanggal_pembentukan'] ?? '', 20);
    if ($tgl === '') {
        $tgl = date('Y-m-d');
    }
    $alamat = clean_text($d['alamat'] ?? '', 255);
    $visi = clean_text($d['visi'] ?? '', 5000);
    $misi = clean_text($d['misi'] ?? '', 5000);

    $pdo->prepare(
        'INSERT INTO profil (id, sejarah, tanggal_pembentukan, alamat, visi, misi)
         VALUES (1, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE sejarah = VALUES(sejarah), tanggal_pembentukan = VALUES(tanggal_pembentukan), alamat = VALUES(alamat), visi = VALUES(visi), misi = VALUES(misi)'
    )->execute([$sejarah, $tgl, $alamat, $visi, $misi]);
    json_out(['ok' => true, 'message' => 'Profil Karang Taruna diperbarui.']);
}

// Tambah / ubah program kerja
if ($action === 'program_save') {
    require_roles(['sekretaris']);
    $id = !empty($d['id']) ? (int)$d['id'] : null;
    $nama = clean_text($d['nama'] ?? '', 150);
    $alasan = clean_text($d['alasan'] ?? '', 5000);
    $jenis = ($d['jenis'] ?? '') === 'Tidak rutin' ? 'Tidak rutin' : 'Rutin';
    $pelaksanaan = clean_text($d['pelaksanaan'] ?? '', 200);
    $tempat = clean_text($d['tempat'] ?? '', 200);
    $jabatanPj = clean_text($d['jabatan_pj'] ?? '', 60);

    if ($nama === '') {
        json_out(['ok' => false, 'message' => 'Nama program kerja wajib diisi.'], 400);
    }

    $pjVal = $jabatanPj !== '' ? $jabatanPj : null;

    if ($id) {
        $pdo->prepare('UPDATE program_kerja SET nama = ?, alasan = ?, jenis = ?, pelaksanaan = ?, tempat = ?, jabatan_pj = ? WHERE id = ?')
            ->execute([$nama, $alasan, $jenis, $pelaksanaan, $tempat, $pjVal, $id]);
    } else {
        $pdo->prepare('INSERT INTO program_kerja (nama, alasan, jenis, pelaksanaan, tempat, jabatan_pj) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$nama, $alasan, $jenis, $pelaksanaan, $tempat, $pjVal]);
    }
    json_out(['ok' => true, 'message' => 'Program kerja disimpan.']);
}

// Hapus program kerja
if ($action === 'program_delete') {
    require_roles(['sekretaris']);
    $pdo->prepare('DELETE FROM program_kerja WHERE id = ?')->execute([(int)($d['id'] ?? 0)]);
    json_out(['ok' => true, 'message' => 'Program kerja dihapus.']);
}

// ============================================================================
// KELOLA AKUN ADMIN (KHUSUS KETUA)
// ============================================================================

// Tambah akun pengelola baru dengan password_hash()
if ($action === 'akun_save') {
    require_roles(['ketua']);
    $nama = clean_text($d['nama'] ?? '', 100);
    $email = strtolower(clean_text($d['email'] ?? '', 150));
    $password = (string)($d['password'] ?? '');
    $peran = normalize_peran($d['peran'] ?? 'sekretaris');

    if ($nama === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        json_out(['ok' => false, 'message' => 'Nama, email valid, dan kata sandi minimal 6 karakter wajib diisi.'], 400);
    }

    $chk = $pdo->prepare('SELECT id FROM akun_admin WHERE LOWER(email) = ? LIMIT 1');
    $chk->execute([$email]);
    if ($chk->fetch()) {
        json_out(['ok' => false, 'message' => 'Email admin sudah terdaftar.'], 400);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $pdo->prepare('INSERT INTO akun_admin (nama, email, password_hash, peran, aktif) VALUES (?, ?, ?, ?, 1)')
        ->execute([$nama, $email, $hash, $peran]);
    json_out(['ok' => true, 'message' => 'Akun admin baru berhasil ditambahkan.']);
}

// Aktifkan / Nonaktifkan akun pengelola lain
if ($action === 'akun_toggle') {
    $admin = require_roles(['ketua']);
    $id = (int)($d['id'] ?? 0);
    if ($id === (int)$admin['id']) {
        json_out(['ok' => false, 'message' => 'Tidak dapat menonaktifkan akun yang sedang dipakai.'], 400);
    }
    $stmt = $pdo->prepare('SELECT aktif FROM akun_admin WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $aktif = $stmt->fetchColumn();
    if ($aktif === false) {
        json_out(['ok' => false, 'message' => 'Akun tidak ditemukan.'], 404);
    }
    $next = ((int)$aktif === 1) ? 0 : 1;
    $pdo->prepare('UPDATE akun_admin SET aktif = ? WHERE id = ?')->execute([$next, $id]);
    json_out(['ok' => true, 'message' => 'Status akun admin diperbarui.']);
}

// Hapus akun pengelola lain
if ($action === 'akun_delete') {
    $admin = require_roles(['ketua']);
    $id = (int)($d['id'] ?? 0);
    if ($id === (int)$admin['id']) {
        json_out(['ok' => false, 'message' => 'Tidak dapat menghapus akun yang sedang dipakai.'], 400);
    }
    $del = $pdo->prepare('DELETE FROM akun_admin WHERE id = ?');
    $del->execute([$id]);
    if ($del->rowCount() === 0) {
        json_out(['ok' => false, 'message' => 'Akun tidak ditemukan.'], 404);
    }
    json_out(['ok' => true, 'message' => 'Akun admin berhasil dihapus.']);
}

json_out(['ok' => false, 'message' => 'Aksi admin tidak ditemukan.'], 404);
