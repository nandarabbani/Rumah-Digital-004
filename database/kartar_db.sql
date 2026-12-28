-- ============================================================================
-- FILE: database/kartar_db.sql
-- FUNGSI: Skema lengkap database MySQL untuk Website Karang Taruna RT 004
--         beserta data awal proyek asli untuk langsung diimpor ke phpMyAdmin.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS kartar_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE kartar_db;

-- Nonaktifkan pengecekan foreign key sementara agar DROP TABLE berjalan bersih
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS
  percobaan_akses,
  pengaturan_bayar,
  pengaduan,
  dana,
  pembayaran,
  target_dana,
  foto_laporan,
  laporan,
  kegiatan,
  pengumuman,
  program_kerja,
  profil,
  akun_admin;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Tabel Akun Pengelola / Admin (RBAC: sekretaris, bendahara, ketua)
CREATE TABLE akun_admin (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  peran ENUM('sekretaris', 'bendahara', 'ketua') NOT NULL DEFAULT 'sekretaris',
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  login_terakhir DATETIME NULL,
  dibuat_pada DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Tabel Profil Organisasi (menyimpan 1 baris utama id = 1)
CREATE TABLE profil (
  id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
  sejarah TEXT,
  tanggal_pembentukan DATE,
  alamat VARCHAR(255),
  visi TEXT,
  misi TEXT,
  diubah_pada DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Tabel Program Kerja
CREATE TABLE program_kerja (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(150) NOT NULL,
  alasan TEXT,
  jenis ENUM('Rutin', 'Tidak rutin') DEFAULT 'Rutin',
  pelaksanaan VARCHAR(200),
  tempat VARCHAR(200),
  jabatan_pj VARCHAR(60) NULL
) ENGINE=InnoDB;

-- 4. Tabel Informasi Warga
CREATE TABLE pengumuman (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  judul VARCHAR(150) NOT NULL,
  tanggal DATE NOT NULL,
  isi TEXT,
  status ENUM('Aktif', 'Ditunda', 'Selesai') NOT NULL DEFAULT 'Aktif',
  dibuat_pada DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pengumuman_tanggal (tanggal)
) ENGINE=InnoDB;

-- 5. Tabel Jadwal Kegiatan
CREATE TABLE kegiatan (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  judul VARCHAR(150) NOT NULL,
  tanggal DATE NOT NULL,
  jam VARCHAR(20),
  tempat VARCHAR(150),
  deskripsi TEXT,
  penanggung_jawab VARCHAR(100),
  status ENUM('Terjadwal', 'Ditunda', 'Selesai') DEFAULT 'Terjadwal',
  INDEX idx_kegiatan_status_tanggal (status, tanggal)
) ENGINE=InnoDB;

-- 6. Tabel Laporan Kegiatan
CREATE TABLE laporan (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kegiatan_id INT UNSIGNED UNIQUE NULL,
  judul VARCHAR(150) NOT NULL,
  tanggal DATE NOT NULL,
  ringkasan TEXT,
  rincian_dana VARCHAR(500),
  berkas_path VARCHAR(255),
  dibuat_pada DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_laporan_tanggal (tanggal),
  FOREIGN KEY (kegiatan_id) REFERENCES kegiatan(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- 7. Tabel Foto Dokumentasi Laporan
CREATE TABLE foto_laporan (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  laporan_id INT UNSIGNED NOT NULL,
  foto_path VARCHAR(255) NOT NULL,
  urutan SMALLINT UNSIGNED DEFAULT 0,
  INDEX idx_foto_laporan_urutan (laporan_id, urutan, id),
  FOREIGN KEY (laporan_id) REFERENCES laporan(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Tabel Target Dana (Kategori: sedekah / Dana Sosial)
CREATE TABLE target_dana (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tujuan VARCHAR(100) NOT NULL UNIQUE,
  kategori ENUM('sedekah') NOT NULL DEFAULT 'sedekah',
  label VARCHAR(40),
  deskripsi VARCHAR(255),
  nominal_target BIGINT UNSIGNED DEFAULT 0,
  terkumpul_awal BIGINT UNSIGNED DEFAULT 0,
  sebagai_saldo TINYINT(1) DEFAULT 0,
  aktif TINYINT(1) DEFAULT 1,
  urutan SMALLINT UNSIGNED DEFAULT 0
) ENGINE=InnoDB;

-- 9. Tabel Konfirmasi Pembayaran (Dana Sosial via QRIS / Cash)
CREATE TABLE pembayaran (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  jenis ENUM('sedekah') NOT NULL DEFAULT 'sedekah',
  target_id INT UNSIGNED NULL,
  nama_pengirim VARCHAR(100),
  nominal BIGINT UNSIGNED NOT NULL,
  doa VARCHAR(500),
  bukti_path VARCHAR(255),
  metode ENUM('Cash', 'QRIS') NOT NULL DEFAULT 'QRIS',
  status ENUM('menunggu', 'dikonfirmasi', 'ditolak') DEFAULT 'menunggu',
  alasan_tolak VARCHAR(255),
  diproses_oleh INT UNSIGNED NULL,
  diproses_pada DATETIME NULL,
  dibuat_pada DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (target_id) REFERENCES target_dana(id) ON DELETE RESTRICT,
  FOREIGN KEY (diproses_oleh) REFERENCES akun_admin(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 10. Tabel Buku Kas (Pemasukan & Pengeluaran Dana)
CREATE TABLE dana (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tanggal DATE NOT NULL,
  keterangan VARCHAR(200) NOT NULL,
  jenis ENUM('Pemasukan', 'Pengeluaran') NOT NULL,
  metode ENUM('Cash', 'QRIS') NOT NULL DEFAULT 'Cash',
  nominal BIGINT UNSIGNED NOT NULL,
  bukti_path VARCHAR(255) NULL,
  target_id INT UNSIGNED NULL,
  pembayaran_id INT UNSIGNED UNIQUE NULL,
  dibuat_pada DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (target_id) REFERENCES target_dana(id) ON DELETE RESTRICT,
  FOREIGN KEY (pembayaran_id) REFERENCES pembayaran(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 11. Tabel Pengaduan Warga (dengan Nomor Referensi ADU-XXXXXX)
CREATE TABLE pengaduan (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kode_tiket VARCHAR(12) NOT NULL UNIQUE,
  jenis VARCHAR(60) NOT NULL,
  lokasi VARCHAR(200) NOT NULL,
  isi TEXT NOT NULL,
  kontak VARCHAR(30),
  status ENUM('Baru', 'Diproses', 'Selesai') DEFAULT 'Baru',
  balasan TEXT,
  dibalas_oleh INT UNSIGNED NULL,
  dibuat_pada DATETIME DEFAULT CURRENT_TIMESTAMP,
  dibalas_pada DATETIME NULL,
  FOREIGN KEY (dibalas_oleh) REFERENCES akun_admin(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 12. Tabel Pengaturan QRIS Pembayaran
CREATE TABLE pengaturan_bayar (
  id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
  atas_nama VARCHAR(100),
  qris_path VARCHAR(255),
  catatan VARCHAR(500)
) ENGINE=InnoDB;

-- 13. Tabel Pencatatan Rate Limit (Mencegah Spam & Brute Force Login)
CREATE TABLE percobaan_akses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  aksi VARCHAR(30) NOT NULL,
  kunci VARCHAR(64) NOT NULL,
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_percobaan_aksi_kunci_waktu (aksi, kunci, waktu)
) ENGINE=InnoDB;

-- ============================================================================
-- DATA AWAL SESUAI PROYEK ASLI
-- ============================================================================

INSERT INTO akun_admin (nama, email, password_hash, peran, aktif) VALUES
('Ketua', 'ketua@gmail.com', '$2y$12$YqgQduxlJ7R5PvX0pxIkDeeGY1WX4iiUrxtmR/X2wW6aBy45mj7J.', 'ketua', 1);

INSERT INTO profil (id, sejarah, tanggal_pembentukan, alamat, visi, misi) VALUES
(1, 'Karang Taruna RT 004 menjadi wadah pemuda untuk mengelola kegiatan sosial, kebersihan, dan kebersamaan warga.', '2026-07-12', 'Balai RT 004, silakan ubah alamat ini', 'Menjadi wadah pemuda RT yang aktif, peduli, dan guyub.', 'Mengelola kegiatan dan dana warga secara transparan.\nMenjaga kebersihan dan keamanan lingkungan.\nMenyampaikan informasi yang mudah diakses warga.');

INSERT INTO program_kerja (nama, alasan, jenis, pelaksanaan, tempat, jabatan_pj) VALUES
('Peringatan Maulid', 'Mempererat kebersamaan warga.', 'Rutin', 'Setiap tahun', 'Lapangan RT 004', 'Wakil Ketua'),
('Kerja bakti lingkungan', 'Menjaga kebersihan lingkungan.', 'Rutin', 'Awal bulan', 'Lingkungan RT 004', 'Ketua');

INSERT INTO pengumuman (judul, tanggal, isi) VALUES
('Selamat datang di website Karang Taruna', '2026-11-01', 'Informasi contoh. Silakan admin mengubah atau menghapus data ini.');

INSERT INTO kegiatan (judul, tanggal, jam, tempat, deskripsi, penanggung_jawab, status) VALUES
('Kerja bakti lingkungan', '2026-11-08', '07.00', 'Lapangan RT 004', 'Membersihkan lingkungan bersama warga.', 'Ketua Pelaksana', 'Terjadwal');

INSERT INTO target_dana (tujuan, kategori, label, deskripsi, nominal_target, terkumpul_awal, urutan) VALUES
('Dana Sosial', 'sedekah', 'Dana Sosial', 'Dana sosial dan kepedulian warga untuk operasional serta kegiatan sosial lingkungan.', 10000000, 0, 1);

INSERT INTO pengaturan_bayar (id, atas_nama, catatan) VALUES
(1, 'Karang Taruna RT 004', 'Scan QRIS resmi di bawah ini untuk menyalurkan dana sosial.');
