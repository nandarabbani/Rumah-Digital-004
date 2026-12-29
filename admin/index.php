<?php
/**
 * ============================================================================
 * FILE: admin/index.php
 * FUNGSI: Halaman Login Admin, Setup Admin, dan Dashboard Pengelola Kartar RT 004.
 *
 * Halaman ini menampilkan 3 kondisi tampilan berdasarkan status autentikasi:
 * 1. Form Login (#login-panel)  -> Jika belum login dan bukan mode setup.
 * 2. Form Setup (#setup-panel)  -> Jika user membuka admin/?setup=1 atau klik tombol Setup Admin.
 * 3. Dashboard (#dashboard)     -> Jika sudah login (sesi admin aktif), menu & data
 *                                  otomatis disesuaikan berdasarkan peran (RBAC):
 *                                  sekretaris, bendahara, atau ketua.
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/config.php';
require_once dirname(__DIR__) . '/includes/functions.php';
?>
<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dashboard Admin · Rumah Digital 004</title>
  <link rel="icon" type="image/jpeg" href="../assets/logo-kartar.png?v=1">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../css/admin.css?v=<?= @filemtime(dirname(__DIR__) . '/css/admin.css') ?: 1 ?>">
</head>
<body>
  <!-- TOPBAR HALAMAN ADMIN -->
  <header class="app-topbar">
    <a class="brand" href="../index.php" aria-label="Rumah Digital 004">
      <img src="../assets/logo-kartar.png" alt="Logo Karang Taruna RT 004 RW 001" class="brand-logo-img">
      <span>
        <strong>Rumah Digital 004</strong>
        <small>Ruang pengelola warga</small>
      </span>
    </a>
    <a class="public-link" href="../index.php">↗ <span>Lihat website</span></a>
  </header>

  <!-- KERANGKA UTAMA SIDEBAR + WORKSPACE -->
  <div id="app-shell" class="app-shell logged-out">
    <!-- SIDEBAR MENU (Tampil saat sudah login) -->
    <aside id="sidebar" class="sidebar hidden" aria-label="Navigasi admin">
      <div class="sidebar-label">MENU UTAMA</div>
      <div class="sidebar-intro">
        <span class="avatar" id="sb-avatar">A</span>
        <span>
          <b id="sb-name">Administrator</b>
          <small id="sb-role">Panel pengelolaan</small>
        </span>
      </div>
      <div id="tabs" class="tabs"></div>
      <div class="sidebar-bottom">
        <span class="online-dot"></span> <span id="sb-bottom-role">Sistem pengelolaan lokal</span>
      </div>
    </aside>

    <!-- AREA KONTEN WORKSPACE -->
    <main class="workspace">
      <!-- Notifikasi status operasi CRUD (sukses / gagal) -->
      <div id="notice" class="msg hidden" role="status"></div>

      <!-- FORM LOGIN PENGELOLA -->
      <section id="login-panel" class="panel login-card hidden">
        <div class="login-icon">⌂</div>
        <p class="kicker">FORM LOGIN PENGELOLA</p>
        <h1 style="margin: 6px 0 8px; font-size: 24px; font-weight: 800;">Login Admin Rumah Digital 004</h1>
        <p class="muted" style="margin: 0 0 14px; font-size: 14px;">
          Masuk menggunakan akun Sekretaris, Bendahara, atau Ketua.
        </p>
        <div id="login-error" class="msg err hidden" role="alert"></div>
        <form id="login-form">
          <label for="login-email">Email</label>
          <input id="login-email" type="email" name="email" autocomplete="username" placeholder="admin@kartar.local" required>
          <label for="login-password">Kata sandi</label>
          <div class="pw-wrap">
            <input id="login-password" type="password" name="password" autocomplete="current-password" placeholder="Masukkan kata sandi" required>
            <button type="button" id="toggle-pass-btn" class="btn alt sm mata" aria-label="Tampilkan kata sandi" aria-pressed="false" title="Tampilkan kata sandi"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/><path class="coret" d="M4 4l16 16"/></svg></button>
          </div>
          <button class="btn login-submit" id="login-submit-btn" type="submit">Login <span>→</span></button>
        </form>
        <p class="login-foot">Akses hanya untuk pengurus yang berwenang.</p>
      </section>

      <!-- FORM SETUP ADMIN -->
      <section id="setup-panel" class="panel login-card hidden">
        <div class="login-icon">⌂</div>
        <p class="kicker">SETUP ADMIN</p>
        <h1 id="setup-heading" style="margin: 6px 0 8px; font-size: 24px; font-weight: 800;">Setup akun admin</h1>
        <p id="setup-sub" class="muted" style="margin: 0 0 14px; font-size: 14px;">
          Daftarkan akun pengelola baru sesuai jenis peran.
        </p>
        <div id="setup-error" class="msg err hidden" role="alert"></div>
        <form id="setup-form">
          <label for="setup-nama">Nama lengkap</label>
          <input id="setup-nama" type="text" name="nama" placeholder="Nama pengurus" required>
          <label for="setup-email">Email admin</label>
          <input id="setup-email" type="email" name="email" placeholder="admin@kartar.local" required>
          <label for="setup-peran">Jenis akun</label>
          <select id="setup-peran" name="peran">
            <option value="sekretaris">Sekretaris (Informasi &amp; Pengaduan — tanpa keuangan)</option>
            <option value="bendahara">Bendahara (Keuangan, Pembayaran, Kas & QRIS)</option>
            <option value="ketua">Ketua (Pantau laporan, info & kelola akun)</option>
          </select>
          <label for="setup-password">Kata sandi (minimal 6 karakter)</label>
          <input id="setup-password" type="password" name="password" minlength="6" placeholder="Buat kata sandi" required>
          <button class="btn login-submit" id="setup-submit-btn" type="submit">Buat akun admin & masuk <span>→</span></button>
        </form>
        <button type="button" id="go-login-btn" class="btn alt" style="width: 100%; margin-top: 10px;">
          Kembali ke Form Login
        </button>
        <p class="login-foot">Akses hanya untuk pengurus yang berwenang.</p>
      </section>

      <!-- DASHBOARD UTAMA PENGELOLA -->
      <section id="dashboard" class="hidden">
        <div class="page-heading">
          <div>
            <p class="kicker" id="dash-kicker">RINGKASAN PENGELOLAAN</p>
            <h1 id="dash-title">Dashboard</h1>
            <p class="muted" id="dash-sub" style="margin: 0; font-size: 14px;">
              Pantau aktivitas dan kondisi lingkungan melalui Rumah Digital 004.
            </p>
          </div>
          <button class="btn" id="logout" type="button">↪ Keluar</button>
        </div>

        <div class="welcome-banner" id="welcome-banner">
          <div>
            <span class="welcome-label" id="welcome-role">PENGELOLA</span>
            <h2 id="welcome">Halo, Admin</h2>
            <p id="welcome-desc">Semua informasi penting warga ada dalam satu tempat.</p>
          </div>
          <div class="banner-art" aria-hidden="true">✳</div>
        </div>

        <div id="stats-sections"></div>

        <section class="content-panel">
          <div class="content-toolbar">
            <div>
              <span class="kicker" id="work-kicker">AREA KERJA</span>
              <p class="muted" id="work-desc" style="margin: 4px 0 0; font-size: 13px;">
                Pilih menu di sebelah kiri untuk melihat dan mengelola data.
              </p>
            </div>
          </div>
          <div id="content"></div>
        </section>
      </section>
    </main>
  </div>

  <!-- MODAL FORM DATA (Tolak Pembayaran, Ubah Target Dana, Balas Pengaduan) -->
  <div class="modal" id="modal">
    <div class="modalbox">
      <div class="modal-heading">
        <div>
          <p class="kicker">FORM DATA</p>
          <h2 id="modal-title" style="margin: 0;">Data</h2>
        </div>
        <button class="btn alt" type="button" onclick="closeEditor()" aria-label="Tutup formulir">✕</button>
      </div>
      <div id="editor-wrap"></div>
    </div>
  </div>

  <script>
    window.KARTAR_CSRF = <?= json_encode(csrf_token()) ?>;
    window.KARTAR_FORCE_SETUP = <?= isset($_GET['setup']) ? 'true' : 'false' ?>;
  </script>
  <script src="admin.js?v=<?= @filemtime(__DIR__ . '/admin.js') ?: 1 ?>"></script>
</body>
</html>
