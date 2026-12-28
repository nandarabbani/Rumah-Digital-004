<?php
/**
 * ============================================================================
 * FILE: includes/header.php
 * FUNGSI: Komponen header HTML & navbar utama halaman publik warga.
 *
 * Dipanggil oleh index.php untuk menjaga struktur HTML tetap modular dan rapi.
 * Memuat stylesheet utama css/style.css dengan tampilan 100% sesuai versi asli.
 * ============================================================================
 */
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Rumah Digital 004</title>
    <link rel="icon" type="image/jpeg" href="assets/logo-kartar.png?v=1">
    <meta name="description" content="Rumah Digital 004 — Portal informasi warga, jadwal kegiatan, laporan dokumentasi, dana sosial, pengaduan, dan dashboard pengurus RT 004.">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css?v=<?= @filemtime(dirname(__DIR__) . '/css/style.css') ?: 1 ?>">
</head>
<body>
    <!-- HEADER DAN MENU NAVIGASI UTAMA -->
    <header class="pub-header">
        <div class="wrap pub-nav">
            <a class="pub-logo" href="#">
                <img src="assets/logo-kartar.png" alt="Logo Karang Taruna RT 004 RW 001" class="pub-logo-img">
                <span>Rumah Digital 004</span>
            </a>
            <button
                type="button"
                id="pub-nav-toggle"
                class="pub-nav-toggle"
                aria-label="Buka menu navigasi"
                aria-expanded="false"
                aria-controls="pub-menu"
            >
                <svg class="icon-open" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
                    <line x1="4" y1="6" x2="20" y2="6"></line>
                    <line x1="4" y1="12" x2="20" y2="12"></line>
                    <line x1="4" y1="18" x2="20" y2="18"></line>
                </svg>
                <svg class="icon-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                </svg>
            </button>
            <nav id="pub-menu" class="pub-menu" aria-label="Navigasi utama">
                <a href="#tentang">Tentang</a>
                <a href="#info">Informasi</a>
                <a href="#jadwal">Jadwal</a>
                <a href="#laporan">Laporan</a>
                <a href="#peduli">Dana Sosial</a>
                <a href="#lapor">Pengaduan</a>
                <a class="btn sm pub-nav-login" href="admin/">Login</a>
            </nav>
        </div>
    </header>
