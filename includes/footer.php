<?php
/**
 * ============================================================================
 * FILE: includes/footer.php
 * FUNGSI: Komponen footer halaman publik, modal pop-up, dan script JS warga.
 *
 * Menyertakan token CSRF ke objek global window agar request AJAX dari js/site.js
 * dapat tervalidasi dengan aman oleh api/public.php.
 * ============================================================================
 */
?>
    <?php
    // ISI DATA ASLI DI SINI. Yang dikosongkan otomatis tidak ditampilkan.
    $alamat    = 'Balai RT 004 RW 001';
    $whatsapp  = '';  // contoh format: 628xxxxxxxxxx (tanpa + dan spasi)
    $email     = '';
    $instagram = '';  // tautan lengkap, https://...
    $facebook  = '';
    $youtube   = '';
    $sosmed = array_filter(['Instagram' => $instagram, 'Facebook' => $facebook, 'YouTube' => $youtube]);
    ?>
    <!-- FOOTER WEBSITE WARGA -->
    <footer class="pub-footer">
        <div class="wrap">
            <div class="ft-grid">
                <!-- Identitas brand -->
                <div>
                    <a class="ft-brand" href="#">
                        <img src="assets/logo-kartar.png" alt="" width="48" height="48">
                        <span>Rumah Digital 004</span>
                    </a>
                    <p>Portal informasi warga yang dikelola Karang Taruna RT 004 RW 001.</p>
                </div>

                <!-- Navigasi sekunder -->
                <nav aria-label="Navigasi footer">
                    <h2>Jelajahi</h2>
                    <ul>
                        <li><a href="#tentang">Tentang</a></li>
                        <li><a href="#info">Informasi</a></li>
                        <li><a href="#jadwal">Jadwal</a></li>
                        <li><a href="#laporan">Laporan</a></li>
                        <li><a href="#peduli">Dana Sosial</a></li>
                        <li><a href="#lapor">Pengaduan</a></li>
                    </ul>
                </nav>

                <!-- Kontak -->
                <div>
                    <h2>Kontak</h2>
                    <ul>
                        <li><?= htmlspecialchars($alamat) ?></li>
                        <?php if ($whatsapp): ?>
                            <li><a href="https://wa.me/<?= htmlspecialchars($whatsapp) ?>" target="_blank" rel="noopener">WhatsApp pengurus</a></li>
                        <?php endif; ?>
                        <?php if ($email): ?>
                            <li><a href="mailto:<?= htmlspecialchars($email) ?>"><?= htmlspecialchars($email) ?></a></li>
                        <?php endif; ?>
                        <li><a href="#lapor">Kirim pengaduan</a></li>
                    </ul>
                </div>

                <!-- Media sosial -->
                <?php if ($sosmed): ?>
                <div>
                    <h2>Media sosial</h2>
                    <ul>
                        <?php foreach ($sosmed as $nama => $url): ?>
                            <li><a href="<?= htmlspecialchars($url) ?>" target="_blank" rel="noopener"><?= $nama ?></a></li>
                        <?php endforeach; ?>
                    </ul>
                </div>
                <?php endif; ?>
            </div>

            <!-- Tautan hukum -->
            <div class="ft-legal">
                <details>
                    <summary>Kebijakan Privasi</summary>
                    <p>Data yang Anda kirim lewat formulir (misalnya nama, nomor kontak, isi aduan, dan bukti transfer) digunakan pengurus untuk memproses aduan dan dana sosial. Alamat IP dicatat untuk mencegah penyalahgunaan. Hubungi pengurus jika ingin data Anda diperbaiki atau dihapus.</p>
                </details>
                <details>
                    <summary>Syarat Penggunaan</summary>
                    <p>Gunakan website ini untuk keperluan warga. Kirim informasi yang benar, dan jangan mengirim konten yang menghina, menipu, atau melanggar hukum.</p>
                </details>
            </div>

            <!-- Hak cipta -->
            <div class="ft-bottom">
                <span>&copy; <?= date('Y') ?> Karang Taruna RT 004 RW 001. Hak cipta dilindungi.</span>
                <a href="admin/">Masuk admin</a>
            </div>
        </div>
    </footer>

    <!-- MODAL GLOBAL UNTUK DETAIL INFORMASI, LAPORAN, DAN FORM DANA SOSIAL -->
    <div class="modal" id="modal">
        <div class="modal-inner">
            <button class="btn alt sm" style="float: right" type="button" onclick="closeModal()">Tutup</button>
            <div id="modal-content"></div>
        </div>
    </div>

    <!-- INJEKSI TOKEN KEAMANAN CSRF DARI SESSION PHP KE JAVASCRIPT -->
    <script>
        window.KARTAR_CSRF = <?= json_encode(csrf_token()) ?>;
        window.KARTAR_DONATE_CSRF = <?= json_encode(donate_csrf_token()) ?>;
    </script>
    <script src="js/site.js?v=<?= @filemtime(dirname(__DIR__) . '/js/site.js') ?: 1 ?>"></script>
</body>
</html>
