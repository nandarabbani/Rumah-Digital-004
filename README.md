# Website Karang Taruna RT 004 — PHP Native + MySQL (XAMPP)

Proyek ini adalah implementasi **PHP 8+ Native (PDO MySQL)**, **HTML5**, **CSS3**, dan **JavaScript Vanilla** tanpa React, TypeScript, Node.js, maupun npm, dengan mempertahankan **100% desain, warna, tata letak, dan seluruh fitur asli**.

---

## Ringkasan Fitur

### 1. Halaman Publik Warga (`index.php`)
- **Hero & Informasi Terbaru**: Menampilkan judul, tanggal, dan isi informasi paling baru.
- **Tentang Karang Taruna**: Profil (alamat, tanggal dibentuk, sejarah, visi, misi) dan program kerja.
- **Informasi RT 004**: Kartu informasi dengan status (`Aktif`, `Ditunda`, `Selesai`) dan modal detail lengkap.
- **Jadwal Kegiatan**: Daftar kegiatan dengan badge status (`Terjadwal`, `Ditunda`, `Selesai`).
- **Laporan & Dokumentasi**: Arsip laporan kegiatan dengan *image slider / carousel* per kartu, *pagination* 6 laporan per halaman, modal detail laporan beserta galeri foto dan rincian dana, serta *lightbox* layar penuh.
- **Dana Sosial**: Progress target dana sosial, modal konfirmasi pembayaran beserta upload bukti transfer, serta informasi & gambar QRIS. Input nominal tanpa tombol panah naik/turun dan dilengkapi validasi serta pesan sukses/gagal.
- **Pengaduan Warga**: Kirim pengaduan tanpa login dengan jenis masalah input manual dan nomor WhatsApp wajib. Hasil serta tindak lanjut pengaduan disampaikan melalui WhatsApp oleh pengurus. Seluruh form menampilkan pesan validasi yang jelas jika input belum sesuai atau berhasil terkirim.

### 2. Panel Pengelola / Admin (`admin/index.php`)
- **Setup Admin & Login**: Pembuatan akun admin (pertama atau tambahan) dengan hashing kata sandi (`password_hash`) dan verifikasi (`password_verify`), disertai tombol lihat/sembunyikan kata sandi dan proteksi brute-force.
- **Pembagian Hak Akses Berbasis Peran (RBAC)**:
  - **Bendahara (`bendahara`)**: Mengelola verifikasi/penolakan pembayaran Dana Sosial (Cash & QRIS), mencatat pembayaran cash dan transaksi kas manual dengan **foto bukti pembayaran wajib**, melihat kolom bukti pada buku kas, mengubah target Dana Sosial, serta mengatur informasi & gambar QRIS.
  - **Sekretaris (`sekretaris`)**: Mengelola **informasi** dan **jadwal kegiatan** (tambah, edit, dan ubah status `Aktif`/`Ditunda`/`Selesai` atau `Terjadwal`/`Ditunda`/`Selesai`), laporan kegiatan beserta **upload multi-foto dokumentasi (hingga 15 foto)** dengan *drag & drop*, pratinjau sampul, edit/hapus foto, membalas & mengubah status pengaduan warga, serta mengubah profil & program kerja.
  - **Ketua (`ketua`)**: Memantau ringkasan keuangan (termasuk rincian pembayaran via Cash dan QRIS) dan ringkasan aktivitas dengan badge terpisah, informasi warga (mode lihat saja), serta mengelola seluruh akun admin.

---

## Cara Cepat Menjalankan di XAMPP

1. Tempatkan seluruh isi folder proyek ini ke:
   `C:\xampp\htdocs\karang-taruna-rt-004`
2. Buka **XAMPP Control Panel**, lalu klik **Start** pada **Apache** dan **MySQL**.
3. Buka **phpMyAdmin** di browser (`http://localhost/phpmyadmin`), klik tab **Import**, pilih file `database/kartar_db.sql`, lalu klik **Import / Go** (database `kartar_db` akan dibuat otomatis beserta seluruh tabel dan data awal).
4. Buka website di browser:
   - **Halaman Warga**: `http://localhost/karang-taruna-rt-004/`
   - **Halaman Login Admin**: `http://localhost/karang-taruna-rt-004/admin/`
   - **Halaman Setup Akun Admin Pertama**: `http://localhost/karang-taruna-rt-004/admin/?setup=1`

---

## Dokumentasi Lengkap (Untuk Belajar & Pemeliharaan)

- [`docs/PANDUAN_INSTALASI.md`](docs/PANDUAN_INSTALASI.md) — Panduan lengkap instalasi XAMPP, import database MySQL, pembuatan akun admin, dan pemecahan masalah.
- [`docs/PENJELASAN_STRUKTUR.md`](docs/PENJELASAN_STRUKTUR.md) — Penjelasan fungsi setiap folder, setiap file, dan hubungan antarfile.
- [`docs/PENJELASAN_KODE.md`](docs/PENJELASAN_KODE.md) — Penjelasan teknis koneksi PDO MySQL, alur login/logout, alur form ke database, alur pengambilan data ke tampilan, dan keamanan.
