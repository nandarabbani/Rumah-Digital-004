<?php
/**
 * ============================================================================
 * FILE: index.php
 * FUNGSI: Halaman utama Portal Informasi Warga Karang Taruna RT 004.
 *
 * File ini merangkai komponen modular:
 * - config/config.php      -> Koneksi session & CSRF token
 * - includes/functions.php -> Helper keamanan XSS & token infaq
 * - includes/header.php    -> Bagian <head> & navbar navigasi atas
 * - Konten utama           -> Hero, Tentang, Pengumuman, Jadwal, Laporan, Dana Sosial, Pengaduan
 * - includes/footer.php    -> Footer, modal pop-up, dan pemanggilan js/site.js
 * ============================================================================
 */

declare(strict_types=1);

require_once __DIR__ . '/config/config.php';
require_once __DIR__ . '/includes/functions.php';

// Memuat header & navbar publik
require_once __DIR__ . '/includes/header.php';
?>

    <main>
        <!-- HERO / HALAMAN PEMBUKA -->
        <div class="wrap pub-hero">
            <div>
                <span class="eyebrow">WADAH PEMUDA • LINGKUNGAN • KEBERSAMAAN</span>
                <h1>Rumah Digital<br>004</h1>
                <p>
                    Ruang informasi kegiatan, dana sosial, kepedulian sosial, dan pengaduan warga RT 004.
                </p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
                    <a class="btn" href="#info">Lihat informasi</a>
                    <a class="btn alt" href="#lapor">Buat pengaduan</a>
                </div>
            </div>

            <div class="hero-box">
                <span class="date">INFORMASI TERBARU</span>
                <h3 id="hero-title" style="margin:6px 0">Memuat informasi…</h3>
                <p id="hero-date" class="muted" style="margin:0 0 8px"></p>
                <p id="hero-text" style="margin:0">Mengambil data dari database MySQL.</p>
            </div>
        </div>

        <!-- TENTANG KARANG TARUNA -->
        <section id="tentang" class="pub-section">
            <div class="wrap">
                <h2 class="t">Tentang Karang Taruna RT 004</h2>
                <p class="sub">Profil dan program kerja kami.</p>
                <div id="profil" class="panel" style="margin-top:16px">Memuat profil…</div>
                <h3 style="margin-top:28px;margin-bottom:0">Program kerja</h3>
                <div class="grid" id="program"></div>
            </div>
        </section>

        <!-- INFORMASI -->
        <section id="info" class="pub-section band">
            <div class="wrap">
                <h2 class="t">Informasi RT 004</h2>
                <p class="sub">Kabar penting dari pengurus.</p>
                <div class="grid" id="pengumuman"></div>
            </div>
        </section>

        <!-- JADWAL KEGIATAN -->
        <section id="jadwal" class="pub-section">
            <div class="wrap">
                <h2 class="t">Jadwal kegiatan RT 004</h2>
                <p class="sub">Kegiatan mendatang dan kegiatan yang telah selesai.</p>
                <ul class="jadwal" id="kegiatan"></ul>
            </div>
        </section>

        <!-- LAPORAN DAN DOKUMENTASI -->
        <section id="laporan" class="pub-section band">
            <div class="wrap">
                <div class="lap-section-head">
                    <div>
                        <h2 class="t">Laporan dan dokumentasi</h2>
                        <p class="sub" style="margin:0">Arsip kegiatan, ringkasan dana, dan foto dokumentasi warga RT 004.</p>
                    </div>
                    <button type="button" id="open-galeri-btn" class="btn alt sm hidden">Lihat semua foto</button>
                </div>
                <div class="grid" id="laporan-list"></div>
                <div id="laporan-pagination"></div>
            </div>
        </section>

        <!-- DANA SOSIAL -->
        <section id="peduli" class="pub-section">
            <div class="wrap">
                <h2 class="t">Dana Sosial</h2>
                <p class="sub">Salurkan dana sosial RT 004. Pembayaran akan menunggu verifikasi bendahara.</p>
                <div id="target-sedekah" style="margin-top:20px"></div>
                <div class="notice" id="cara-bayar"></div>
            </div>
        </section>

        <!-- PENGADUAN WARGA -->
        <section id="lapor" class="pub-section band">
            <div class="wrap">
                <h2 class="t">Pengaduan warga RT 004</h2>
                <p class="sub">
                    Kirim pengaduan tanpa login. Hasil dan tindak lanjut pengaduan akan disampaikan melalui WhatsApp.
                </p>
                <div class="panel" style="max-width:640px;margin-top:20px">
                    <form id="form-aduan" class="pub-form" novalidate>
                        <label for="jenis-aduan">Jenis masalah</label>
                        <input id="jenis-aduan" name="jenis" type="text" maxlength="60" required placeholder="Contoh: Jalan rusak, lampu jalan mati, sampah menumpuk">
                        <label for="lokasi-aduan">Lokasi</label>
                        <input id="lokasi-aduan" name="lokasi" required placeholder="Contoh: tikungan masuk gang">
                        <label for="isi-aduan">Penjelasan</label>
                        <textarea id="isi-aduan" name="isi" rows="4" required></textarea>
                        <label for="kontak-aduan">Nomor WhatsApp</label>
                        <input id="kontak-aduan" name="kontak" type="tel" required placeholder="Contoh: 08123456789">
                        <button class="btn" type="submit">Kirim pengaduan</button>
                    </form>
                    <div id="aduan-result" class="reply hidden" role="status"></div>
                </div>
            </div>
        </section>
    </main>

<?php
// Memuat footer, modal global, dan script js/site.js
require_once __DIR__ . '/includes/footer.php';
?>
