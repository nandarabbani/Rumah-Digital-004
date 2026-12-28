<?php
/**
 * ============================================================================
 * FILE: includes/functions.php
 * FUNGSI: Kumpulan fungsi pembantu (helper) untuk tampilan HTML PHP Native.
 *
 * File ini dipanggil pada halaman HTML/PHP seperti index.php dan admin/index.php
 * untuk melakukan escape output XSS dan pemformatan teks.
 * ============================================================================
 */

declare(strict_types=1);

/**
 * Mengamankan teks sebelum dicetak ke HTML untuk mencegah serangan XSS
 * (Cross-Site Scripting). Selalu gunakan fungsi e($teks) saat mencetak variabel.
 */
function e(?string $value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Memastikan token CSRF khusus formulir Infaq Masjid tersedia di session.
 */
function donate_csrf_token(): string
{
    if (empty($_SESSION['donate_csrf'])) {
        $_SESSION['donate_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['donate_csrf'];
}
