/**
 * ============================================================================
 * FILE: admin/admin.js
 * FUNGSI: Script JavaScript Vanilla untuk Login, Setup, dan Dashboard Admin.
 *
 * Alur kerja file ini:
 * 1. Saat halaman dibuka (init), memanggil api/auth.php?action=setup_status dan
 *    api/auth.php?action=me untuk memeriksa apakah ada sesi login aktif.
 * 2. Jika belum login, menampilkan Form Login atau Form Setup Admin.
 * 3. Jika sudah login, memanggil api/admin.php?action=overview untuk mengambil
 *    statistik dan seluruh data sesuai hak akses peran (RBAC):
 *    - Bendahara   : Pembayaran, Dana Sosial & Target
 *    - Sekretaris  : Informasi, Kegiatan, Laporan, Pengaduan, Profil & Program Kerja
 *    - Ketua       : Seluruh laporan keuangan & informasi (lihat saja) serta kelola Akun Admin
 * 4. Setiap operasi simpan/hapus mengirim token CSRF melalui postAdmin().
 * ============================================================================
 */
(function () {
  var state = {
    admin: null,
    needsSetup: false,
    activeTab: 'pembayaran',
    overview: null,
  };

  // Daftar seluruh tab menu dashboard beserta kelompok hak aksesnya
  var ALL_TABS = [
    { id: 'dashboard', label: 'Dashboard', group: 'home' },
    { id: 'pembayaran', label: 'Pembayaran', group: 'finance' },
    { id: 'dana', label: 'Dana Sosial & Target', group: 'finance' },
    { id: 'pengumuman', label: 'Informasi', group: 'info' },
    { id: 'kegiatan', label: 'Kegiatan', group: 'info' },
    { id: 'laporan', label: 'Laporan', group: 'info' },
    { id: 'pengaduan', label: 'Pengaduan', group: 'info' },
    { id: 'profil', label: 'Profil & Program Kerja', group: 'info' },
    { id: 'akun', label: 'Akun Admin', group: 'akun' },
  ];

  function getSavedAdminTab(peran) {
    var allowed = getVisibleTabs(peran).map(function (t) { return t.id; });
    try {
      var params = new URLSearchParams(window.location.search);
      var q = params.get('menu');
      if (q && allowed.indexOf(q) !== -1) return q;
      var s = sessionStorage.getItem('kartar_admin_tab');
      if (s && allowed.indexOf(s) !== -1) return s;
    } catch (e) {
      // abaikan
    }
    return defaultTabForRole(peran);
  }

  function syncAdminTabState(tab, pushHistory) {
    try {
      sessionStorage.setItem('kartar_admin_tab', tab);
      var url = new URL(window.location.href);
      url.searchParams.set('menu', tab);
      var nextUrl = url.pathname + url.search + url.hash;
      if (pushHistory) {
        window.history.pushState({}, '', nextUrl);
      } else {
        window.history.replaceState({}, '', nextUrl);
      }
    } catch (e) {
      // abaikan
    }
  }

  function clearAdminTabState() {
    try {
      sessionStorage.removeItem('kartar_admin_tab');
      sessionStorage.removeItem('kartar_sekretaris_tab');
      var url = new URL(window.location.href);
      if (url.searchParams.has('menu')) {
        url.searchParams.delete('menu');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch (e) {
      // abaikan
    }
  }

  function getAdminPageMeta(peran, tab) {
    var roleUpper = roleLabel(peran).toUpperCase();
    var isKetua = peran === 'ketua' || peran === 'ketua_kartar' || peran === 'ketua_rt';
    var isBen = peran === 'bendahara';

    switch (tab) {
      case 'dashboard':
        return {
          kicker: 'RINGKASAN PENGELOLAAN · ' + roleUpper,
          title: 'Dashboard',
          sub: isBen
            ? 'Ringkasan saldo kas, pemasukan, pengeluaran, dan pembayaran dana sosial warga.'
            : isKetua
            ? 'Ringkasan keuangan, kas, pembayaran, informasi warga, pengaduan, dan akun pengelola.'
            : 'Ringkasan informasi, jadwal kegiatan, laporan, dan pengaduan warga.',
          workKicker: 'AKTIVITAS TERBARU',
          workDesc: 'Ringkasan data terbaru dari database sesuai hak akses Anda.',
        };
      case 'pembayaran':
        return {
          kicker: 'KEUANGAN · ' + roleUpper,
          title: 'Pembayaran',
          sub: isKetua
            ? 'Pantau daftar konfirmasi pembayaran dana sosial warga (mode lihat saja).'
            : 'Verifikasi atau tolak konfirmasi pembayaran dana sosial dari warga.',
          workKicker: isKetua ? 'MODE LIHAT SAJA (READ-ONLY)' : 'PEMBAYARAN DANA SOSIAL',
          workDesc: isKetua
            ? 'Menampilkan data pembayaran untuk pemantauan Ketua. Perubahan data dinonaktifkan.'
            : 'Konfirmasi atau tolak bukti pembayaran yang dikirim oleh warga.',
        };
      case 'dana':
        return {
          kicker: 'KEUANGAN · ' + roleUpper,
          title: 'Dana Sosial & Target',
          sub: isKetua
            ? 'Pantau mutasi kas, target dana sosial, dan QRIS (mode lihat saja).'
            : 'Catat transaksi kas, atur target dana sosial, serta unggah QRIS.',
          workKicker: isKetua ? 'MODE LIHAT SAJA (READ-ONLY)' : 'MUTASI KAS, TARGET & QRIS',
          workDesc: isKetua
            ? 'Menampilkan riwayat kas, target dana, dan QRIS untuk pemantauan Ketua. Perubahan data dinonaktifkan.'
            : 'Kelola pemasukan/pengeluaran kas, nominal target dana sosial, dan gambar QRIS pembayaran.',
        };
      case 'pengumuman':
        return {
          kicker: 'KELOLA INFORMASI · ' + roleUpper,
          title: 'Informasi',
          sub: isKetua
            ? 'Pantau daftar informasi resmi warga RT 004 (mode lihat saja).'
            : 'Buat, terbitkan, dan kelola informasi resmi untuk warga RT 004.',
          workKicker: isKetua ? 'MODE LIHAT SAJA (READ-ONLY)' : 'INFORMASI WARGA',
          workDesc: isKetua
            ? 'Menampilkan daftar informasi untuk pemantauan Ketua. Perubahan data dinonaktifkan.'
            : 'Tambah informasi baru atau kelola daftar informasi yang sudah terbit.',
        };
      case 'kegiatan':
        return {
          kicker: 'AGENDA LINGKUNGAN · ' + roleUpper,
          title: 'Kegiatan',
          sub: isKetua
            ? 'Pantau jadwal kegiatan warga beserta statusnya (mode lihat saja).'
            : 'Atur jadwal kegiatan warga beserta penanggung jawab dan statusnya.',
          workKicker: isKetua ? 'MODE LIHAT SAJA (READ-ONLY)' : 'JADWAL KEGIATAN',
          workDesc: isKetua
            ? 'Menampilkan jadwal kegiatan untuk pemantauan Ketua. Perubahan data dinonaktifkan.'
            : 'Tambahkan agenda baru atau kelola daftar jadwal kegiatan yang tersedia.',
        };
      case 'laporan':
        return {
          kicker: 'ARSIP & DOKUMENTASI · ' + roleUpper,
          title: 'Laporan',
          sub: isKetua
            ? 'Pantau laporan kegiatan dan dokumentasi warga (mode lihat saja).'
            : 'Kelola laporan hasil kegiatan beserta unggahan foto dokumentasi.',
          workKicker: isKetua ? 'MODE LIHAT SAJA (READ-ONLY)' : 'LAPORAN KEGIATAN',
          workDesc: isKetua
            ? 'Menampilkan arsip laporan untuk pemantauan Ketua. Perubahan data dinonaktifkan.'
            : 'Tambah, edit, unggah foto dokumentasi, atau hapus laporan kegiatan.',
        };
      case 'pengaduan':
        return {
          kicker: 'LAYANAN WARGA · ' + roleUpper,
          title: 'Pengaduan',
          sub: isKetua
            ? 'Pantau daftar pengaduan warga yang masuk (mode lihat saja).'
            : 'Pantau pengaduan warga yang masuk, ubah status, dan kirim balasan.',
          workKicker: isKetua ? 'MODE LIHAT SAJA (READ-ONLY)' : 'PENGADUAN WARGA',
          workDesc: isKetua
            ? 'Menampilkan pengaduan warga untuk pemantauan Ketua. Perubahan data dinonaktifkan.'
            : 'Lihat detail nomor referensi pengaduan warga dan tindak lanjuti statusnya.',
        };
      case 'profil':
        return {
          kicker: 'ORGANISASI · ' + roleUpper,
          title: 'Profil & Program Kerja',
          sub: isKetua
            ? 'Pantau profil Karang Taruna dan program kerja (mode lihat saja).'
            : 'Atur profil Karang Taruna dan program kerja.',
          workKicker: isKetua ? 'MODE LIHAT SAJA (READ-ONLY)' : 'PROFIL & PROGRAM KERJA',
          workDesc: isKetua
            ? 'Menampilkan profil organisasi dan program kerja untuk pemantauan Ketua. Perubahan data dinonaktifkan.'
            : 'Perbarui profil organisasi serta agenda program kerja.',
        };
      case 'akun':
      default:
        return {
          kicker: 'MANAJEMEN AKUN · ' + roleUpper,
          title: 'Akun Admin',
          sub: 'Kelola penambahan, aktivasi, serta penghapusan seluruh akun pengelola.',
          workKicker: 'KELOLA AKUN ADMIN',
          workDesc: 'Kelola penambahan, aktivasi, serta penghapusan seluruh akun pengelola.',
        };
    }
  }

  /**
   * Escape HTML untuk mencegah serangan XSS saat merender data dari database.
   */
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Format angka ke mata uang Rupiah (contoh: Rp 50.000).
   */
  function formatRupiah(nominal) {
    return 'Rp ' + Math.round(Number(nominal || 0)).toLocaleString('id-ID');
  }

  /**
   * Menormalkan path upload dari folder admin/ agar selalu mengarah ke ../uploads/...
   */
  function resolveAdminAssetPath(path) {
    if (!path) return '';
    var clean = String(path).trim().replace(/\\/g, '/');
    if (/^(https?:|data:|blob:)/i.test(clean)) return clean;
    return '../' + clean.replace(/^(\.\.\/|\.\/|\/)+/, '');
  }

  /**
   * Membaca file upload (misal gambar QRIS) menjadi base64 Data URL (maks 5 MB).
   */
  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (file.size > 5 * 1024 * 1024) {
        reject(new Error('Ukuran berkas melebihi batas maksimal 5 MB.'));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result || ''));
      };
      reader.onerror = function () {
        reject(new Error('Gagal membaca file.'));
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Membaca & mengoptimalkan ukuran foto kegiatan (maks 15 MB input, resize otomatis
   * hingga 1400px agar multi-upload ke PHP cepat & aman dari batas post_max_size XAMPP).
   */
  function imageFileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var isImageMime = file.type && file.type.indexOf('image/') === 0;
      var isImageExt = /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');
      if (!isImageMime && !isImageExt) {
        reject(new Error('"' + file.name + '" bukan file gambar (gunakan JPG, PNG, atau WEBP).'));
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        reject(new Error('Ukuran "' + file.name + '" terlalu besar (maks 15 MB).'));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () {
        reject(new Error('Gagal membaca "' + file.name + '".'));
      };
      reader.onload = function () {
        var rawUrl = String(reader.result || '');
        if ((file.type === 'image/gif' && file.size <= 1.5 * 1024 * 1024) || file.size <= 400 * 1024) {
          resolve(rawUrl);
          return;
        }
        var img = new Image();
        img.onload = function () {
          var maxDim = 1400;
          var width = img.width;
          var height = img.height;
          if (width > maxDim || height > maxDim) {
            var ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          var canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          var ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          var outMime = (file.type === 'image/png' && file.size <= 800 * 1024) ? 'image/png' : 'image/jpeg';
          var optimized = canvas.toDataURL(outMime, 0.82);
          if (optimized.length > 1.5 * 1024 * 1024) {
            optimized = canvas.toDataURL('image/jpeg', 0.72);
          }
          resolve(optimized);
        };
        img.onerror = function () {
          resolve(rawUrl);
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Mengembalikan label peran yang mudah dibaca manusia.
   */
  function roleLabel(peran) {
    switch (peran) {
      case 'sekretaris':
        return 'Sekretaris';
      case 'bendahara':
        return 'Bendahara';
      case 'ketua':
      case 'ketua_kartar':
      case 'ketua_rt':
        return 'Ketua';
      default:
        return 'Sekretaris';
    }
  }

  /**
   * Menyaring daftar tab menu yang boleh diakses oleh peran admin yang sedang login.
   */
  function getVisibleTabs(peran) {
    if (peran === 'sekretaris') {
      return ALL_TABS.filter(function (t) {
        return t.group === 'home' || t.group === 'info';
      });
    }
    if (peran === 'bendahara') {
      return ALL_TABS.filter(function (t) {
        return t.group === 'home' || t.group === 'finance';
      });
    }
    return ALL_TABS;
  }

  function defaultTabForRole(_peran) {
    return 'dashboard';
  }

  /**
   * Menampilkan banner notifikasi sementara di bagian atas workspace.
   */
  function showNotice(text, err) {
    var el = document.getElementById('notice');
    if (!el) return;
    el.textContent = text;
    el.className = 'msg' + (err ? ' err' : '');
    el.classList.remove('hidden');
    clearTimeout(showNotice._timer);
    showNotice._timer = setTimeout(function () {
      el.classList.add('hidden');
    }, 4000);
  }

  window.closeEditor = function () {
    document.getElementById('modal')?.classList.remove('open');
  };

  function openEditor(title, html) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('editor-wrap').innerHTML = html;
    document.getElementById('modal')?.classList.add('open');
  }

  document.getElementById('modal')?.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'modal') window.closeEditor();
  });

  /**
   * Membaca respons JSON secara aman agar HTML error dari Apache/PHP menampilkan pesan yang jelas.
   */
  async function readJsonSafe(res) {
    var text = await res.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      if (window.location.protocol === 'file:') {
        throw new Error('Halaman dibuka sebagai file://. Buka melalui http://localhost/karang-taruna-rt-004/admin/.');
      }
      if (text.indexOf('<?php') !== -1) {
        throw new Error('PHP belum diproses oleh Apache. Pastikan Apache di XAMPP aktif.');
      }
      throw new Error('Respons server bukan JSON (HTTP ' + res.status + '). Periksa PHP/XAMPP dan database kartar_db.');
    }
  }

  /**
   * Menampilkan popup konfirmasi ulang sebelum admin menambah, mengubah, atau menghapus data.
   */
  function askConfirm(opts) {
    return new Promise(function (resolve) {
      var o = opts || {};
      var danger = Boolean(o.danger);
      var backdrop = document.createElement('div');
      backdrop.className = 'confirm-backdrop';
      backdrop.innerHTML =
        '<div class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="adm-confirm-title" aria-describedby="adm-confirm-msg">' +
        '<div class="confirm-head">' +
        '<div class="confirm-icon' + (danger ? ' is-danger' : '') + '" aria-hidden="true">' + (danger ? '!' : '✓') + '</div>' +
        '<div class="confirm-copy">' +
        '<h3 id="adm-confirm-title" class="confirm-title">' + esc(o.title || 'Konfirmasi Tindakan') + '</h3>' +
        '<p id="adm-confirm-msg" class="confirm-msg">' + esc(o.message || 'Apakah Anda yakin ingin menyimpan perubahan ini?') + '</p>' +
        '</div></div>' +
        '<div class="confirm-actions">' +
        '<button type="button" class="btn alt" data-confirm-cancel>' + esc(o.cancelLabel || 'Batal') + '</button>' +
        '<button type="button" class="btn' + (danger ? ' d' : '') + '" data-confirm-ok>' + esc(o.confirmLabel || (danger ? 'Ya, lanjutkan' : 'Ya, simpan')) + '</button>' +
        '</div></div>';
      document.body.appendChild(backdrop);

      var cancelBtn = backdrop.querySelector('[data-confirm-cancel]');
      var okBtn = backdrop.querySelector('[data-confirm-ok]');
      function cleanup(result) {
        document.removeEventListener('keydown', onKey);
        backdrop.remove();
        resolve(result);
      }
      function onKey(ev) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          cleanup(false);
        }
      }
      document.addEventListener('keydown', onKey);
      backdrop.addEventListener('click', function (ev) {
        if (ev.target === backdrop) cleanup(false);
      });
      cancelBtn.addEventListener('click', function () { cleanup(false); });
      okBtn.addEventListener('click', function () { cleanup(true); });
      (danger ? cancelBtn : okBtn).focus();
    });
  }

  function describeAdminConfirm(action, body) {
    var b = body && typeof body === 'object' ? body : {};
    var str = function (k) { return typeof b[k] === 'string' ? b[k].trim() : ''; };
    var num = function (k) { return Number.isFinite(Number(b[k])) ? Number(b[k]) : 0; };

    switch (action) {
      case 'proses_pembayaran':
        if (b.aksi === 'sesuaikan') {
          return {
            title: 'Sesuaikan Nominal',
            message: 'Pembayaran akan diterima sebesar ' + formatRupiah(b.nominal) + '. Sudah cocok dengan mutasi rekening?',
            confirmLabel: 'Ya, simpan',
          };
        }
        if (b.aksi === 'tolak') {
          return {
            title: 'Tolak Pembayaran',
            message: 'Yakin ingin menolak bukti pembayaran ini?',
            confirmLabel: 'Ya, tolak',
            danger: true,
          };
        }
        return {
          title: 'Konfirmasi Pembayaran',
          message: 'Verifikasi pembayaran ini? Nominal akan otomatis masuk ke buku kas, ringkasan keuangan, dan target Dana Sosial.',
          confirmLabel: 'Ya, konfirmasi',
        };
      case 'pembayaran_cash':
        return {
          title: 'Simpan Pembayaran Cash',
          message: 'Simpan pembayaran cash dari ' + (str('nama_pengirim') || 'warga') +
            (num('nominal') > 0 ? ' sebesar ' + formatRupiah(num('nominal')) : '') +
            '? Data akan langsung masuk ke buku kas dan Dana Sosial.',
          confirmLabel: 'Ya, simpan',
        };
      case 'dana_save':
        var jenis = str('jenis') || 'Pemasukan';
        var ket = str('keterangan');
        return {
          title: 'Simpan ' + jenis + ' Kas',
          message: 'Simpan ' + jenis.toLowerCase() + ' (' + (str('metode') || 'Cash') + ')' +
            (ket ? ' "' + ket + '"' : '') +
            (num('nominal') > 0 ? ' sebesar ' + formatRupiah(num('nominal')) : '') +
            '? Data akan langsung terhubung ke target Dana Sosial.',
          confirmLabel: 'Ya, simpan',
        };
      case 'dana_delete':
        return {
          title: 'Hapus Transaksi Kas',
          message: 'Yakin ingin menghapus transaksi kas ini? Saldo kas dan progres target Dana Sosial akan ikut disesuaikan.',
          confirmLabel: 'Ya, hapus',
          danger: true,
        };
      case 'target_save':
        return {
          title: 'Simpan Perubahan Target Dana',
          message: 'Simpan perubahan target dana "' + (str('tujuan') || 'Dana Sosial') + '"?',
          confirmLabel: 'Ya, simpan',
        };
      case 'pengaturan_bayar':
        if (b.hapus_qris) {
          return {
            title: 'Hapus Gambar QRIS',
            message: 'Yakin ingin menghapus gambar QRIS pembayaran saat ini? Warga tidak akan melihat gambar QRIS sampai gambar baru diunggah.',
            confirmLabel: 'Ya, hapus',
            danger: true,
          };
        }
        return {
          title: 'Simpan Pengaturan QRIS',
          message: 'Simpan perubahan informasi dan gambar QRIS pembayaran?',
          confirmLabel: 'Ya, simpan',
        };
      case 'pengumuman_save':
        return {
          title: b.id ? 'Simpan Perubahan Informasi' : 'Tambah Informasi Baru',
          message: (b.id ? 'Simpan perubahan informasi' : 'Terbitkan informasi baru') +
            (str('judul') ? ' "' + str('judul') + '"' : '') + '?',
          confirmLabel: 'Ya, simpan',
        };
      case 'pengumuman_status':
        return {
          title: 'Ubah Status Informasi',
          message: 'Ubah status informasi ini menjadi "' + (str('status') || 'baru') + '"?',
          confirmLabel: 'Ya, ubah',
        };
      case 'pengumuman_delete':
        return {
          title: 'Hapus Informasi Warga',
          message: 'Yakin ingin menghapus informasi ini? Data yang dihapus tidak dapat dikembalikan.',
          confirmLabel: 'Ya, hapus',
          danger: true,
        };
      case 'kegiatan_save':
        return {
          title: b.id ? 'Simpan Perubahan Kegiatan' : 'Tambah Jadwal Kegiatan',
          message: (b.id ? 'Simpan perubahan jadwal kegiatan' : 'Simpan jadwal kegiatan baru') +
            (str('judul') ? ' "' + str('judul') + '"' : '') + '?',
          confirmLabel: 'Ya, simpan',
        };
      case 'kegiatan_status':
        return {
          title: 'Ubah Status Kegiatan',
          message: 'Ubah status kegiatan ini menjadi "' + (str('status') || 'baru') + '"?',
          confirmLabel: 'Ya, ubah',
        };
      case 'kegiatan_delete':
        return {
          title: 'Hapus Jadwal Kegiatan',
          message: 'Yakin ingin menghapus jadwal kegiatan ini? Data yang dihapus tidak dapat dikembalikan.',
          confirmLabel: 'Ya, hapus',
          danger: true,
        };
      case 'laporan_save':
        return {
          title: b.id ? 'Simpan Perubahan Laporan' : 'Simpan Laporan Kegiatan',
          message: (b.id ? 'Simpan perubahan laporan' : 'Simpan laporan kegiatan baru') +
            (str('judul') ? ' "' + str('judul') + '"' : '') + '?',
          confirmLabel: 'Ya, simpan',
        };
      case 'laporan_delete':
        return {
          title: 'Hapus Laporan Kegiatan',
          message: 'Yakin ingin menghapus laporan kegiatan beserta foto dokumentasinya?',
          confirmLabel: 'Ya, hapus',
          danger: true,
        };
      case 'pengaduan_reply':
        return {
          title: 'Simpan Tindak Lanjut Pengaduan',
          message: 'Simpan perubahan status menjadi "' + (str('status') || '-') + '" dan balasan pengaduan ini?',
          confirmLabel: 'Ya, simpan',
        };
      case 'profil_save':
        return {
          title: 'Simpan Perubahan Profil',
          message: 'Simpan perubahan profil Karang Taruna RT 004?',
          confirmLabel: 'Ya, simpan',
        };
      case 'program_save':
        return {
          title: b.id ? 'Simpan Perubahan Program Kerja' : 'Tambah Program Kerja',
          message: (b.id ? 'Simpan perubahan program kerja' : 'Tambahkan program kerja baru') +
            (str('nama') ? ' "' + str('nama') + '"' : '') + '?',
          confirmLabel: 'Ya, simpan',
        };
      case 'program_delete':
        return {
          title: 'Hapus Program Kerja',
          message: 'Yakin ingin menghapus program kerja ini dari daftar?',
          confirmLabel: 'Ya, hapus',
          danger: true,
        };
      case 'akun_save':
        return {
          title: 'Tambah Akun Pengelola',
          message: 'Buat akun pengelola baru' + (str('nama') ? ' untuk ' + str('nama') : '') + '?',
          confirmLabel: 'Ya, buat akun',
        };
      case 'akun_toggle':
        return {
          title: 'Ubah Status Akun',
          message: 'Ubah status aktif/nonaktif akun pengelola ini?',
          confirmLabel: 'Ya, ubah',
        };
      case 'akun_delete':
        return {
          title: 'Hapus Akun Pengelola',
          message: 'Yakin ingin menghapus akun pengelola ini? Akun tersebut tidak akan bisa login lagi.',
          confirmLabel: 'Ya, hapus',
          danger: true,
        };
      default:
        return {
          title: 'Konfirmasi Tindakan',
          message: 'Apakah Anda yakin ingin menyimpan perubahan ini?',
          confirmLabel: 'Ya, lanjutkan',
        };
    }
  }

  /**
   * Mengirim aksi POST ke api/admin.php beserta konfirmasi ulang dan CSRF token, lalu memuat ulang data dashboard.
   */
  async function postAdmin(action, body, confirmOpts) {
    var confirmed = await askConfirm(confirmOpts || describeAdminConfirm(action, body));
    if (!confirmed) {
      return { ok: false, cancelled: true };
    }
    try {
      var res = await fetch('../api/admin.php?action=' + encodeURIComponent(action), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ csrf: window.KARTAR_CSRF }, body || {})),
      });
      var j = await readJsonSafe(res);
      showNotice(j.message || (j.ok ? 'Tersimpan.' : 'Gagal.'), !j.ok);
      if (j.ok) {
        await loadOverview();
      }
      return j;
    } catch (err) {
      var msg = (err && err.message) ? err.message : 'Gagal terhubung ke server PHP/MySQL.';
      showNotice(msg, true);
      return { ok: false, message: msg };
    }
  }

  /**
   * Mengatur tampilan panel Login, Setup Admin, atau Dashboard utama.
   */
  function showAuthPanels(mode) {
    var shell = document.getElementById('app-shell');
    var sidebar = document.getElementById('sidebar');
    var loginPanel = document.getElementById('login-panel');
    var setupPanel = document.getElementById('setup-panel');
    var dash = document.getElementById('dashboard');

    if (mode === 'dashboard') {
      shell.classList.remove('logged-out');
      sidebar.classList.remove('hidden');
      loginPanel.classList.add('hidden');
      setupPanel.classList.add('hidden');
      dash.classList.remove('hidden');
      return;
    }

    shell.classList.add('logged-out');
    sidebar.classList.add('hidden');
    dash.classList.add('hidden');

    var setupHeading = document.getElementById('setup-heading');
    var setupSub = document.getElementById('setup-sub');
    if (setupHeading) {
      setupHeading.textContent = state.needsSetup ? 'Buat akun admin pertama' : 'Setup akun admin';
    }
    if (setupSub) {
      setupSub.textContent = state.needsSetup
        ? 'Belum ada akun admin terdaftar. Pilih jenis akun pengelola untuk masuk ke dashboard.'
        : 'Daftarkan akun pengelola baru sesuai jenis peran.';
    }

    if (mode === 'setup') {
      loginPanel.classList.add('hidden');
      setupPanel.classList.remove('hidden');
    } else {
      setupPanel.classList.add('hidden');
      loginPanel.classList.remove('hidden');
    }
  }

  /**
   * Mengambil seluruh data ringkasan & tabel untuk dashboard admin.
   */
  async function loadOverview() {
    try {
      var res = await fetch('../api/admin.php?action=overview');
      if (res.status === 401) {
        state.admin = null;
        showAuthPanels('login');
        return;
      }
      var json = await readJsonSafe(res);
      if (!json.ok) {
        showNotice(json.message || 'Gagal memuat dashboard.', true);
        return;
      }
      state.overview = json;
      renderDashboard();
    } catch (err) {
      showNotice((err && err.message) ? err.message : 'Gagal terhubung ke server PHP/MySQL.', true);
    }
  }

  /**
   * Merender sidebar, statistik, dan konten tab aktif sesuai peran pengguna.
   */
  function renderDashboard() {
    var admin = state.admin;
    var ov = state.overview;
    if (!admin || !ov) return;

    var peran = admin.peran;
    var isSek = peran === 'sekretaris';
    var isBen = peran === 'bendahara';
    var isKetua = peran === 'ketua' || peran === 'ketua_kartar' || peran === 'ketua_rt';
    var canEditFinance = isBen;
    var canEditInfo = isSek;
    var tabs = getVisibleTabs(peran);
    if (!tabs.some(function (t) { return t.id === state.activeTab; })) {
      state.activeTab = tabs[0]?.id || 'dashboard';
    }

    showAuthPanels('dashboard');

    document.getElementById('sb-avatar').textContent = admin.nama.slice(0, 1).toUpperCase();
    document.getElementById('sb-name').textContent = admin.nama;
    document.getElementById('sb-role').textContent = roleLabel(peran);
    document.getElementById('sb-bottom-role').textContent = roleLabel(peran);

    var pageMeta = getAdminPageMeta(peran, state.activeTab);
    var showWelcomeAndStats = state.activeTab === 'dashboard';

    document.getElementById('dash-kicker').textContent = pageMeta.kicker;
    var dashTitleEl = document.getElementById('dash-title');
    if (dashTitleEl) {
      dashTitleEl.textContent = pageMeta.title;
    }
    document.getElementById('dash-sub').textContent = pageMeta.sub;

    var welcomeBannerEl = document.getElementById('welcome-banner');
    var statsSectionsEl = document.getElementById('stats-sections');
    if (welcomeBannerEl) welcomeBannerEl.classList.toggle('hidden', !showWelcomeAndStats);
    if (statsSectionsEl) statsSectionsEl.classList.toggle('hidden', !showWelcomeAndStats);

    document.getElementById('welcome-role').textContent = roleLabel(peran).toUpperCase();
    document.getElementById('welcome').textContent = 'Halo, ' + admin.nama;
    document.getElementById('welcome-desc').textContent = isKetua
      ? 'Akses pantau laporan keuangan & informasi (lihat saja), serta kelola seluruh akun admin.'
      : isSek
      ? 'Akses khusus bidang informasi, kegiatan, laporan, dan pengaduan warga.'
      : 'Akses khusus bidang keuangan, pembayaran warga, dana sosial, dan target.';

    document.getElementById('work-kicker').textContent = pageMeta.workKicker;
    document.getElementById('work-desc').textContent = pageMeta.workDesc;

    // Render tombol menu sidebar
    var tabsEl = document.getElementById('tabs');
    // Menu Ketua dikelompokkan dalam dropdown
    var namaGrup = { finance: 'Keuangan', info: 'Informasi warga', akun: 'Pengaturan' };
    var isiGrup = {};
    var tombolTab = function (t) {
      return '<button type="button" class="tab ' + (state.activeTab === t.id ? 'active' : '') + '" data-tab="' + t.id + '">' + esc(t.label) + '</button>';
    };
    var lepas = '';
    tabs.forEach(function (t) {
      var grup = t.id === 'profil' ? 'akun' : t.group;
      if (isKetua && namaGrup[grup]) {
        (isiGrup[grup] = isiGrup[grup] || []).push(t);
      } else {
        lepas += tombolTab(t);
      }
    });
    state.grupBuka = state.grupBuka || {};
    tabsEl.innerHTML = lepas + Object.keys(isiGrup).map(function (g) {
      var adaAktif = isiGrup[g].some(function (t) { return t.id === state.activeTab; });
      return '<details class="tab-grup" data-grup="' + g + '"' + (adaAktif || state.grupBuka[g] ? ' open' : '') + '>' +
        '<summary>' + namaGrup[g] + '</summary>' + isiGrup[g].map(tombolTab).join('') + '</details>';
    }).join('');
    tabsEl.querySelectorAll('details[data-grup]').forEach(function (d) {
      d.addEventListener('toggle', function () {
        state.grupBuka[d.getAttribute('data-grup')] = d.open;
      });
    });
    tabsEl.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextTab = btn.getAttribute('data-tab');
        state.activeTab = nextTab;
        syncAdminTabState(nextTab, true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        renderDashboard();
      });
    });

    // Render kartu statistik
    var st = ov.stats;
    var d = ov.data;
    var statsSectionsHtml = '';
    if (isBen || isKetua) {
      statsSectionsHtml +=
        '<div class="stats-heading"><h2>Ringkasan keuangan</h2><span class="live-tag">Data database</span></div>' +
        '<div class="stats" id="stats-keuangan">' +
        '<div class="stat stat--saldo"><small>Saldo kas</small><b>' + formatRupiah(st.saldo_kas) + '</b></div>' +
        '<div class="stat stat--pemasukan"><small>Pemasukan</small><b>' + formatRupiah(st.total_pemasukan) + '</b></div>' +
        '<div class="stat stat--pengeluaran"><small>Pengeluaran</small><b>' + formatRupiah(st.total_pengeluaran) + '</b></div>' +
        '<div class="stat stat--menunggu"><small>Menunggu konfirmasi</small><b>' + Number(st.pembayaran_menunggu || 0) + '</b></div>' +
        '</div>';
    }
    if (isSek || isKetua) {
      statsSectionsHtml +=
        '<div class="stats-heading"><h2>' + (isKetua ? 'Ringkasan aktivitas' : 'Ringkasan informasi & pengaduan') + '</h2><span class="live-tag">Data database</span></div>' +
        '<div class="stats" id="stats-aktivitas">' +
        '<div class="stat"><small>Informasi</small><b>' + Number(st.total_pengumuman || 0) + '</b></div>' +
        '<div class="stat"><small>Kegiatan</small><b>' + Number(st.total_kegiatan || 0) + '</b></div>' +
        '<div class="stat"><small>Laporan kegiatan</small><b>' + Number(st.total_laporan || 0) + '</b></div>' +
        '<div class="stat"><small>Pengaduan baru</small><b>' + Number(st.pengaduan_baru || 0) + '</b></div>' +
        '</div>';
    }
    if (statsSectionsEl) statsSectionsEl.innerHTML = statsSectionsHtml;

    // Render konten tab aktif
    var content = document.getElementById('content');
    var tab = state.activeTab;

    if (tab === 'dashboard') {
      renderAdminDashboardHome(content, peran, d);
    } else if (tab === 'pembayaran') {
      renderPembayaran(content, d.pembayaran || [], canEditFinance);
    } else if (tab === 'dana') {
      renderDana(content, d, canEditFinance);
    } else if (tab === 'pengumuman') {
      renderPengumuman(content, d.pengumuman || [], canEditInfo);
    } else if (tab === 'kegiatan') {
      renderKegiatan(content, d.kegiatan || [], canEditInfo);
    } else if (tab === 'laporan') {
      renderLaporan(content, d.laporan || [], canEditInfo);
    } else if (tab === 'pengaduan') {
      renderPengaduan(content, d.pengaduan || [], canEditInfo);
    } else if (tab === 'profil') {
      renderProfil(content, d, canEditInfo);
    } else if (tab === 'akun' && isKetua) {
      renderAkun(content, d.akun_admin || [], admin.id);
    }
  }

  function payMethodBadgeHtml(metode) {
    var m = metode === 'Cash' ? 'Cash' : 'QRIS';
    var cls = m === 'Cash' ? 'pay-method-badge pay-method-badge--cash' : 'pay-method-badge pay-method-badge--qris';
    return '<span class="' + cls + '">' + m + '</span>';
  }

  function infoStatusBadgeHtml(status) {
    var s = String(status || 'Aktif');
    var norm = s.trim().toLowerCase();
    var cls = 'info-status-badge info-status-badge--aktif';
    if (norm === 'selesai') {
      cls = 'info-status-badge info-status-badge--selesai';
    } else if (norm === 'ditunda') {
      cls = 'info-status-badge info-status-badge--ditunda';
    }
    return '<span class="' + cls + '">' + esc(s) + '</span>';
  }

  function renderAdminDashboardHome(el, peran, d) {
    var isSek = peran === 'sekretaris';
    var isBen = peran === 'bendahara';
    var isKetua = peran === 'ketua' || peran === 'ketua_kartar' || peran === 'ketua_rt';

    var allPay = d.pembayaran || [];
    var pay = allPay[0];
    var kas = (d.dana || [])[0];
    var target = (d.target_dana || [])[0];
    var ann = (d.pengumuman || [])[0];
    var keg = (d.kegiatan || [])[0];
    var lap = (d.laporan || [])[0];
    var adu = (d.pengaduan || [])[0];
    var accounts = d.akun_admin || [];
    var activeAccounts = accounts.filter(function (a) { return Number(a.aktif) === 1; }).length;

    var allDana = d.dana || [];
    var cashInRows = allDana.filter(function (x) {
      return x.jenis === 'Pemasukan' && (x.metode || (x.pembayaran_id ? 'QRIS' : 'Cash')) === 'Cash';
    });
    var cashOutRows = allDana.filter(function (x) {
      return x.jenis === 'Pengeluaran' && (x.metode || (x.pembayaran_id ? 'QRIS' : 'Cash')) === 'Cash';
    });
    var cashTotal = cashInRows.reduce(function (sum, x) { return sum + Number(x.nominal || 0); }, 0);
    var cashOutTotal = cashOutRows.reduce(function (sum, x) { return sum + Number(x.nominal || 0); }, 0);

    var qrisInRows = allDana.filter(function (x) {
      return x.jenis === 'Pemasukan' && (x.metode || (x.pembayaran_id ? 'QRIS' : 'Cash')) === 'QRIS';
    });
    var qrisOutRows = allDana.filter(function (x) {
      return x.jenis === 'Pengeluaran' && (x.metode || (x.pembayaran_id ? 'QRIS' : 'Cash')) === 'QRIS';
    });
    var qrisTotal = qrisInRows.reduce(function (sum, x) { return sum + Number(x.nominal || 0); }, 0);
    var qrisOutTotal = qrisOutRows.reduce(function (sum, x) { return sum + Number(x.nominal || 0); }, 0);

    var qrisWaiting = allPay.filter(function (p) { return p.status === 'menunggu' && (p.metode || 'QRIS') === 'QRIS'; }).length;

    var cards = [];

    if (isBen || isKetua) {
      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">PEMBAYARAN TERBARU</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="pembayaran">Buka menu →</button></div>' +
        (pay
          ? '<div class="sek-summary-title-row"><h3>' + esc(pay.nama_pengirim) + ' · ' + formatRupiah(pay.nominal) + '</h3>' + payMethodBadgeHtml(pay.metode) + '</div>' +
            '<p class="sek-summary-meta">' + esc(pay.dibuat_pada) + ' · Status: ' + esc(pay.status) + '</p>' +
            '<p class="muted sek-summary-desc">' + esc(pay.target_tujuan || pay.tujuan || 'Dana Sosial') + (pay.doa ? ' — "' + esc(pay.doa) + '"' : '') + '</p>'
          : '<p class="muted sek-summary-desc">Belum ada konfirmasi pembayaran masuk.</p>') +
        '</article>'
      );

      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">PEMBAYARAN VIA CASH &amp; QRIS</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="pembayaran">Buka menu →</button></div>' +
        '<div class="pay-method-summary-list">' +
        '<div class="pay-method-summary-row">' +
        '<span class="pay-method-badge pay-method-badge--cash">Cash</span>' +
        '<span><b>' + formatRupiah(cashTotal) + '</b> · ' + cashInRows.length + ' masuk' + (cashOutTotal > 0 ? ' (keluar ' + formatRupiah(cashOutTotal) + ')' : '') + '</span>' +
        '</div>' +
        '<div class="pay-method-summary-row">' +
        '<span class="pay-method-badge pay-method-badge--qris">QRIS</span>' +
        '<span><b>' + formatRupiah(qrisTotal) + '</b> · ' + qrisInRows.length + ' masuk' + (qrisOutTotal > 0 ? ' (keluar ' + formatRupiah(qrisOutTotal) + ')' : '') + (qrisWaiting > 0 ? ' (+' + qrisWaiting + ' menunggu)' : '') + '</span>' +
        '</div>' +
        '</div>' +
        '<p class="muted sek-summary-desc">Rekap seluruh pemasukan dana sosial (pembayaran terverifikasi dan kas manual) berdasarkan metode Cash dan QRIS.</p>' +
        '</article>'
      );

      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">TRANSAKSI KAS TERBARU</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="dana">Buka menu →</button></div>' +
        (kas
          ? '<h3>' + esc(kas.jenis) + ' · ' + formatRupiah(kas.nominal) + '</h3>' +
            '<p class="sek-summary-meta">' + esc(kas.tanggal) + ' · ' + esc(kas.metode || (kas.pembayaran_id ? 'QRIS' : 'Cash')) + '</p>' +
            '<p class="muted sek-summary-desc">' + esc(kas.keterangan) + '</p>'
          : '<p class="muted sek-summary-desc">Belum ada catatan transaksi kas.</p>') +
        '</article>'
      );

      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">TARGET DANA SOSIAL</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="dana">Buka menu →</button></div>' +
        (target
          ? '<h3>' + esc(target.tujuan) + '</h3>' +
            '<p class="sek-summary-meta">' +
            (Number(target.nominal_target) > 0
              ? formatRupiah(target.terkumpul ?? target.terkumpul_awal) + ' / ' + formatRupiah(target.nominal_target)
              : 'Terkumpul ' + formatRupiah(target.terkumpul ?? target.terkumpul_awal) + ' · Tanpa target') +
            '</p>' +
            '<p class="muted sek-summary-desc">' + esc(target.deskripsi) + '</p>'
          : '<p class="muted sek-summary-desc">Belum ada target dana sosial.</p>') +
        '</article>'
      );
    }

    if (isSek || isKetua) {
      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">INFORMASI TERBARU</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="pengumuman">Buka menu →</button></div>' +
        (ann
          ? '<h3>' + esc(ann.judul) + '</h3><p class="sek-summary-meta">' + esc(ann.tanggal) + '</p><p class="muted sek-summary-desc">' + esc(ann.isi) + '</p>'
          : '<p class="muted sek-summary-desc">Belum ada informasi yang diterbitkan.</p>') +
        '</article>'
      );

      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">JADWAL KEGIATAN TERBARU</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="kegiatan">Buka menu →</button></div>' +
        (keg
          ? '<h3>' + esc(keg.judul) + '</h3><p class="sek-summary-meta">' + esc(keg.tanggal) + ' · ' + esc(keg.jam) + ' · ' + esc(keg.status) + '</p>' +
            '<p class="muted sek-summary-desc">' + esc(keg.tempat) + ' · PJ: ' + esc(keg.penanggung_jawab) + '</p>'
          : '<p class="muted sek-summary-desc">Belum ada jadwal kegiatan tercatat.</p>') +
        '</article>'
      );

      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">LAPORAN KEGIATAN TERBARU</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="laporan">Buka menu →</button></div>' +
        (lap
          ? '<h3>' + esc(lap.judul) + '</h3><p class="sek-summary-meta">' + esc(lap.tanggal) + ' · ' + ((lap.fotos || []).length) + ' foto dokumentasi</p>' +
            '<p class="muted sek-summary-desc">' + esc(lap.ringkasan) + '</p>'
          : '<p class="muted sek-summary-desc">Belum ada laporan kegiatan tersimpan.</p>') +
        '</article>'
      );

      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">PENGADUAN WARGA TERBARU</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="pengaduan">Buka menu →</button></div>' +
        (adu
          ? '<div class="sek-summary-title-row"><h3>' + esc(adu.kode_tiket) + ' · ' + esc(adu.jenis) + '</h3>' + aduanStatusBadgeHtml(adu.status) + '</div>' +
            '<p class="sek-summary-meta">' + esc(adu.lokasi) + '</p>' +
            '<p class="muted sek-summary-desc">' + esc(adu.isi) + '</p>'
          : '<p class="muted sek-summary-desc">Belum ada pengaduan warga masuk.</p>') +
        '</article>'
      );
    }

    if (isKetua) {
      cards.push(
        '<article class="sek-summary-card">' +
        '<div class="sek-summary-head"><span class="kicker">AKUN PENGELOLA</span>' +
        '<button type="button" class="btn alt sm" data-admin-nav="akun">Kelola akun →</button></div>' +
        '<h3>' + accounts.length + ' akun terdaftar</h3>' +
        '<p class="sek-summary-meta">' + activeAccounts + ' akun aktif</p>' +
        '<p class="muted sek-summary-desc">Kelola penambahan, aktivasi, dan penghapusan seluruh akun Sekretaris, Bendahara, maupun Ketua.</p>' +
        '</article>'
      );
    }

    el.innerHTML = '<div class="sek-summary-grid">' + cards.join('') + '</div>';

    el.querySelectorAll('[data-admin-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextTab = btn.getAttribute('data-admin-nav');
        var allowed = getVisibleTabs(peran).map(function (t) { return t.id; });
        if (allowed.indexOf(nextTab) === -1) return;
        state.activeTab = nextTab;
        syncAdminTabState(nextTab, true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        renderDashboard();
      });
    });
  }

  // ============================================================================
  // RENDER MASING-MASING TAB MENU DASHBOARD
  // ============================================================================

  function renderPembayaran(el, rows, canEdit) {
    el.innerHTML =
      '<div class="table-wrap"><table><thead><tr>' +
      '<th>Tanggal</th><th>Jenis</th><th>Pengirim</th><th>Nominal</th><th>Metode</th><th>Bukti</th><th>Status</th>' +
      (canEdit ? '<th>Aksi</th>' : '') +
      '</tr></thead><tbody>' +
      (rows.length === 0
        ? '<tr><td colspan="' + (canEdit ? 8 : 7) + '" class="muted">Belum ada data pembayaran.</td></tr>'
        : rows.map(function (p, idx) {
            var jenisText = p.target_tujuan || 'Dana Sosial';
            var metode = p.metode === 'Cash' ? 'Cash' : 'QRIS';
            var buktiSrc = resolveAdminAssetPath(p.bukti_path);
            var buktiHtml = buktiSrc
              ? '<a href="' + esc(buktiSrc) + '" target="_blank" rel="noreferrer">Lihat bukti</a>'
              : (metode === 'Cash' ? '<span class="muted">Tunai (Cash)</span>' : '-');
            var aksiHtml = '';
            if (canEdit) {
              aksiHtml = p.status === 'menunggu'
                ? '<td><button class="btn sm" type="button" data-pay-ok="' + p.id + '">Terima</button>' +
                  '<button class="btn sm alt" type="button" data-pay-fix="' + idx + '">Sesuaikan</button>' +
                  '<button class="btn sm d" type="button" data-pay-no="' + idx + '">Tolak</button></td>'
                : '<td>-</td>';
            }
            return (
              '<tr>' +
              '<td>' + esc(p.dibuat_pada) + '</td>' +
              '<td>' + esc(jenisText) + '</td>' +
              '<td>' + esc(p.nama_pengirim) + (p.doa ? '<div class="muted">"' + esc(p.doa) + '"</div>' : '') + '</td>' +
              '<td>' + formatRupiah(p.nominal) +
              (p.nominal_awal ? '<br><small class="muted">Diinput ' + formatRupiah(p.nominal_awal) + '. ' + esc(p.catatan_sesuai) + '</small>' : '') + '</td>' +
              '<td>' + payMethodBadgeHtml(metode) + '</td>' +
              '<td>' + buktiHtml + '</td>' +
              '<td>' + esc(p.status) + (p.alasan_tolak ? '<div class="muted">' + esc(p.alasan_tolak) + '</div>' : '') + '</td>' +
              aksiHtml +
              '</tr>'
            );
          }).join('')) +
      '</tbody></table></div>';

    el.querySelectorAll('[data-pay-ok]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        postAdmin('proses_pembayaran', { id: Number(btn.getAttribute('data-pay-ok')), aksi: 'konfirmasi' });
      });
    });

    el.querySelectorAll('[data-pay-fix]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = rows[Number(btn.getAttribute('data-pay-fix'))];
        openEditor(
          'Sesuaikan nominal ' + p.nama_pengirim,
          '<form id="fix-form"><p>Diinput warga: <b>' + formatRupiah(p.nominal) + '</b></p>' +
          '<label>Nominal yang benar-benar masuk (Rp)</label><input name="nominal" type="number" min="1" step="1" required>' +
          '<label>Alasan</label><textarea name="catatan" rows="2" maxlength="255" required>Disesuaikan dengan mutasi rekening.</textarea>' +
          '<button class="btn" type="submit">Terima dengan nominal ini</button></form>'
        );
        document.getElementById('fix-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          var r = await postAdmin('proses_pembayaran', {
            id: p.id,
            aksi: 'sesuaikan',
            nominal: Number(e.target.elements.nominal.value),
            catatan: e.target.elements.catatan.value,
          });
          if (r && r.ok) window.closeEditor();
        });
      });
    });

    el.querySelectorAll('[data-pay-no]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = rows[Number(btn.getAttribute('data-pay-no'))];
        openEditor(
          'Tolak ' + p.nama_pengirim,
          '<form id="reject-form"><label>Alasan penolakan</label>' +
          '<textarea name="alasan_tolak" rows="3" required>Bukti transfer tidak sesuai atau tidak terbaca.</textarea>' +
          '<button class="btn d" type="submit">Tolak pembayaran</button></form>'
        );
        document.getElementById('reject-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          var r = await postAdmin('proses_pembayaran', {
            id: p.id,
            aksi: 'tolak',
            alasan_tolak: e.target.querySelector('textarea').value,
          });
          if (r && r.ok) window.closeEditor();
        });
      });
    });
  }

  function renderDana(el, d, canEdit) {
    var targets = d.target_dana || [];
    var danaRows = d.dana || [];
    var today = new Date().toISOString().slice(0, 10);
    var cashBuktiData = '';
    var kasBuktiData = '';
    var cashReading = false;
    var kasReading = false;

    var targetOptions = targets.map(function (t) {
      return '<option value="' + t.id + '">' + esc(t.tujuan) + '</option>';
    }).join('');

    var formHtml = canEdit
      ? '<div class="dana-forms-grid">' +
        '<form id="cash-form" class="dana-form-card" novalidate>' +
        '<span class="kicker">PEMBAYARAN CASH (DANA SOSIAL)</span>' +
        '<label>Catat pembayaran cash warga</label>' +
        '<input type="date" name="tanggal" value="' + today + '">' +
        '<input name="nama_pengirim" placeholder="Nama pengirim / warga" required>' +
        '<select name="target_id">' + (targetOptions || '<option value="">-- Dana Sosial --</option>') + '</select>' +
        '<input type="number" inputmode="numeric" min="1" name="nominal" placeholder="Nominal cash (Rp)" required>' +
        '<input name="doa" placeholder="Doa / catatan (opsional)">' +
        '<label>Foto bukti pembayaran <span class="field-req">*</span></label>' +
        '<input type="file" name="bukti" id="cash-bukti-input" accept="image/png,image/jpeg,image/webp,image/gif" required>' +
        '<div id="cash-bukti-preview"></div>' +
        '<button class="btn" type="submit" id="cash-submit-btn">Simpan pembayaran cash</button></form>' +
        '<form id="dana-form" class="dana-form-card" novalidate>' +
        '<span class="kicker">MUTASI KAS MANUAL</span>' +
        '<label>Catat pemasukan / pengeluaran kas</label>' +
        '<input type="date" name="tanggal" value="' + today + '">' +
        '<input name="keterangan" placeholder="Keterangan transaksi" required>' +
        '<select name="jenis"><option value="Pemasukan">Pemasukan</option><option value="Pengeluaran">Pengeluaran</option></select>' +
        '<select name="metode"><option value="Cash">Metode: Cash</option><option value="QRIS">Metode: QRIS</option></select>' +
        '<select name="target_id">' + (targetOptions || '<option value="">-- Dana Sosial --</option>') + '</select>' +
        '<input type="number" inputmode="numeric" min="1" name="nominal" placeholder="Nominal (Rp)" required>' +
        '<label>Foto bukti pembayaran <span class="field-req">*</span></label>' +
        '<input type="file" name="bukti" id="kas-bukti-input" accept="image/png,image/jpeg,image/webp,image/gif" required>' +
        '<div id="kas-bukti-preview"></div>' +
        '<button class="btn" type="submit" id="kas-submit-btn">Simpan transaksi kas</button></form>' +
        '</div>'
      : '';

    var targetTable =
      '<h3 style="margin:0 0 8px">Target Dana (Dana Sosial)</h3>' +
      '<div class="table-wrap" style="margin-bottom:20px"><table><thead><tr>' +
      '<th>Tujuan</th><th>Kategori</th><th>Terkumpul</th><th>Target</th>' + (canEdit ? '<th>Aksi</th>' : '') +
      '</tr></thead><tbody>' +
      targets.map(function (t, idx) {
        return (
          '<tr><td><b>' + esc(t.tujuan) + '</b><div class="muted">' + esc(t.deskripsi) + '</div></td>' +
          '<td>Dana Sosial</td>' +
          '<td>' + formatRupiah(t.terkumpul ?? t.terkumpul_awal) + '</td>' +
          '<td>' + (Number(t.nominal_target) > 0 ? formatRupiah(t.nominal_target) : '<span class="muted">Tanpa target</span>') + '</td>' +
          (canEdit ? '<td><button class="btn sm alt" type="button" data-edit-target="' + idx + '">Atur target</button></td>' : '') +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div>';

    var kasTable =
      '<h3 style="margin:0 0 8px">Buku Kas (Pemasukan & Pengeluaran)</h3>' +
      '<div class="table-wrap"><table><thead><tr>' +
      '<th>Tanggal</th><th>Keterangan</th><th>Jenis</th><th>Metode</th><th>Nominal</th><th>Bukti</th>' + (canEdit ? '<th>Aksi</th>' : '') +
      '</tr></thead><tbody>' +
      (danaRows.length === 0
        ? '<tr><td colspan="' + (canEdit ? 7 : 6) + '" class="muted">Belum ada transaksi kas.</td></tr>'
        : danaRows.map(function (x) {
            var metode = x.metode || (x.pembayaran_id ? 'QRIS' : 'Cash');
            var buktiSrc = resolveAdminAssetPath(x.bukti_path);
            var buktiHtml = buktiSrc
              ? '<a href="' + esc(buktiSrc) + '" target="_blank" rel="noreferrer">Lihat bukti</a>'
              : '<span class="muted">-</span>';
            var act = '';
            if (canEdit) {
              act = x.pembayaran_id
                ? '<td><span class="muted">Otomatis</span></td>'
                : '<td><button class="btn sm d" type="button" data-del-dana="' + x.id + '">Hapus</button></td>';
            }
            return (
              '<tr><td>' + esc(x.tanggal) + '</td>' +
              '<td>' + esc(x.keterangan) + (x.target_tujuan ? '<div class="muted">' + esc(x.target_tujuan) + '</div>' : '') + '</td>' +
              '<td>' + esc(x.jenis) + '</td>' +
              '<td>' + payMethodBadgeHtml(metode) + '</td>' +
              '<td>' + formatRupiah(x.nominal) + '</td>' +
              '<td>' + buktiHtml + '</td>' + act + '</tr>'
            );
          }).join('')) +
      '</tbody></table></div>';

    var pb = d.pengaturan_bayar || {};
    var activeQrisSrc = resolveAdminAssetPath(pb.qris_path);
    var qrisPreviewHtml = activeQrisSrc
      ? '<div style="display:flex;flex-direction:column;gap:10px;align-items:flex-start">' +
        '<img id="qris-preview-img" src="' + esc(activeQrisSrc) + '" alt="Kode QRIS Karang Taruna RT 004" style="width:180px;max-width:100%;border-radius:10px;border:1px solid var(--line);background:#fff;padding:6px">' +
        (canEdit ? '<button type="button" class="btn sm d" id="qris-delete-btn">Hapus gambar QRIS</button>' : '') +
        '</div>'
      : '<div id="qris-empty-box" class="muted" style="padding:18px 14px;border-radius:10px;border:1px dashed var(--line);background:#fff;font-size:13px">Belum ada gambar QRIS yang diunggah.</div>';

    var qrisCard =
      '<div class="dana-form-card" style="margin-top:20px">' +
      '<span class="kicker">PEMBAYARAN QRIS</span>' +
      '<h3 style="margin:0 0 6px">Pengaturan QRIS Pembayaran</h3>' +
      '<p class="muted" style="margin:0 0 14px;font-size:13.5px">Unggah gambar kode QRIS resmi Karang Taruna RT 004 agar langsung tampil di halaman Dana Sosial warga.</p>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;align-items:start">' +
      '<div>' +
      '<div id="qris-preview-label" class="muted" style="font-size:12.5px;font-weight:600;margin-bottom:8px">QRIS Aktif Saat Ini</div>' +
      '<div id="qris-preview-wrap">' + qrisPreviewHtml + '</div>' +
      '</div>' +
      (canEdit
        ? '<form id="qris-form" style="margin:0" novalidate>' +
          '<label for="qris-atas-nama">Atas Nama <span class="field-req">*</span></label>' +
          '<input id="qris-atas-nama" name="atas_nama" type="text" maxlength="100" placeholder="Contoh: Karang Taruna RT 004" value="' + esc(pb.atas_nama || '') + '" required>' +
          '<label for="qris-catatan">Catatan Pembayaran</label>' +
          '<textarea id="qris-catatan" name="catatan" rows="2" maxlength="500" placeholder="Contoh: Scan QRIS resmi di bawah ini untuk menyalurkan dana sosial.">' + esc(pb.catatan || '') + '</textarea>' +
          '<label for="qris-file-input">Unggah Gambar QRIS (JPG, PNG, WEBP, GIF — maks 5 MB)</label>' +
          '<input id="qris-file-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif">' +
          '<div id="qris-new-preview" style="margin-bottom:10px"></div>' +
          '<button class="btn" id="qris-submit-btn" type="submit">Simpan QRIS</button>' +
          '</form>'
        : '<div>' +
          '<p style="margin:0 0 6px"><b>Atas Nama:</b> ' + esc(pb.atas_nama || '-') + '</p>' +
          '<p class="muted" style="margin:0">' + esc(pb.catatan || 'Tidak ada catatan tambahan.') + '</p>' +
          '</div>') +
      '</div></div>';

    el.innerHTML = formHtml + targetTable + kasTable + qrisCard;

    function bindBuktiPreview(inputId, previewId, btnId, setter, setReading, defaultLabel) {
      var input = document.getElementById(inputId);
      var preview = document.getElementById(previewId);
      var btn = document.getElementById(btnId);
      input?.addEventListener('change', async function () {
        var file = input.files && input.files[0];
        if (!file) {
          setter('');
          if (preview) preview.innerHTML = '';
          return;
        }
        setReading(true);
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Memproses foto...';
        }
        try {
          var dataUrl = await imageFileToDataUrl(file);
          setter(dataUrl);
          if (preview) {
            preview.innerHTML =
              '<div class="bukti-preview">' +
              '<img src="' + dataUrl + '" alt="Pratinjau bukti">' +
              '<span class="bukti-preview-info">' + esc(file.name) + '</span>' +
              '<button type="button" class="btn sm alt" id="' + previewId + '-clear">Hapus</button>' +
              '</div>';
            document.getElementById(previewId + '-clear')?.addEventListener('click', function () {
              setter('');
              input.value = '';
              preview.innerHTML = '';
            });
          }
        } catch (err) {
          setter('');
          input.value = '';
          if (preview) preview.innerHTML = '';
          showNotice((err && err.message) || 'Foto bukti pembayaran tidak valid.', true);
        } finally {
          setReading(false);
          if (btn) {
            btn.disabled = false;
            btn.textContent = defaultLabel;
          }
        }
      });
    }

    var cashForm = document.getElementById('cash-form');
    var danaForm = document.getElementById('dana-form');
    cashForm?.querySelector('input[name="nominal"]')?.addEventListener('wheel', function (ev) {
      ev.target.blur();
    });
    danaForm?.querySelector('input[name="nominal"]')?.addEventListener('wheel', function (ev) {
      ev.target.blur();
    });

    bindBuktiPreview(
      'cash-bukti-input',
      'cash-bukti-preview',
      'cash-submit-btn',
      function (v) { cashBuktiData = v; },
      function (v) { cashReading = v; },
      'Simpan pembayaran cash'
    );
    bindBuktiPreview(
      'kas-bukti-input',
      'kas-bukti-preview',
      'kas-submit-btn',
      function (v) { kasBuktiData = v; },
      function (v) { kasReading = v; },
      'Simpan transaksi kas'
    );

    cashForm?.addEventListener('submit', function (e) {
      e.preventDefault();
      if (cashReading) return;
      var f = e.target;
      var nama = f.nama_pengirim.value.trim();
      var nom = Number(f.nominal.value);
      if (!nama) {
        showNotice('Nama pengirim / warga wajib diisi.', true);
        return;
      }
      if (!f.nominal.value.trim() || !Number.isFinite(nom) || nom <= 0) {
        showNotice('Nominal pembayaran cash harus lebih dari 0.', true);
        return;
      }
      if (!cashBuktiData) {
        showNotice('Foto bukti pembayaran cash wajib diunggah.', true);
        return;
      }
      postAdmin('pembayaran_cash', {
        tanggal: f.tanggal.value,
        nama_pengirim: nama,
        target_id: f.target_id.value ? Number(f.target_id.value) : null,
        nominal: Math.round(nom),
        doa: f.doa.value.trim(),
        bukti_data: cashBuktiData,
      });
    });

    danaForm?.addEventListener('submit', function (e) {
      e.preventDefault();
      if (kasReading) return;
      var f = e.target;
      var ket = f.keterangan.value.trim();
      var nom = Number(f.nominal.value);
      if (!ket) {
        showNotice('Keterangan transaksi wajib diisi.', true);
        return;
      }
      if (!f.nominal.value.trim() || !Number.isFinite(nom) || nom <= 0) {
        showNotice('Nominal transaksi kas harus lebih dari 0.', true);
        return;
      }
      if (!kasBuktiData) {
        showNotice('Foto bukti pembayaran kas wajib diunggah.', true);
        return;
      }
      postAdmin('dana_save', {
        tanggal: f.tanggal.value,
        keterangan: ket,
        jenis: f.jenis.value,
        metode: f.metode.value,
        target_id: f.target_id.value ? Number(f.target_id.value) : null,
        nominal: Math.round(nom),
        bukti_data: kasBuktiData,
      });
    });

    el.querySelectorAll('[data-del-dana]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        postAdmin('dana_delete', { id: Number(btn.getAttribute('data-del-dana')) });
      });
    });

    el.querySelectorAll('[data-edit-target]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = targets[Number(btn.getAttribute('data-edit-target'))];
        var hasTarget = Number(t.nominal_target) > 0;
        openEditor(
          t.tujuan,
          '<form id="target-form">' +
          '<label>Penggunaan target dana</label>' +
          '<select name="pakai_target" id="target-mode-select">' +
          '<option value="pakai"' + (hasTarget ? ' selected' : '') + '>Pakai target nominal</option>' +
          '<option value="tanpa"' + (!hasTarget ? ' selected' : '') + '>Tanpa target nominal</option>' +
          '</select>' +
          '<div id="target-nominal-wrap"' + (!hasTarget ? ' style="display:none"' : '') + '>' +
          '<label>Nominal Target (Rp)</label>' +
          '<input type="number" min="1" name="nominal_target" placeholder="Contoh: 10000000" value="' + (hasTarget ? Number(t.nominal_target) : '') + '"' + (hasTarget ? ' required' : '') + '>' +
          '</div>' +
          '<label>Deskripsi</label><textarea name="deskripsi" rows="3">' + esc(t.deskripsi) + '</textarea>' +
          '<button class="btn" type="submit">Simpan target</button></form>'
        );
        var modeSel = document.getElementById('target-mode-select');
        var nomWrap = document.getElementById('target-nominal-wrap');
        var nomInput = nomWrap.querySelector('input[name="nominal_target"]');
        modeSel.addEventListener('change', function () {
          var pakai = modeSel.value === 'pakai';
          nomWrap.style.display = pakai ? '' : 'none';
          nomInput.required = pakai;
          if (!pakai) {
            nomInput.value = '';
          } else if (!nomInput.value && Number(t.nominal_target) > 0) {
            nomInput.value = String(Number(t.nominal_target));
          }
        });
        document.getElementById('target-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          var f = e.target;
          var pakai = f.pakai_target.value === 'pakai';
          var r = await postAdmin('target_save', Object.assign({}, t, {
            nominal_target: pakai ? Math.max(0, Number(f.nominal_target.value) || 0) : 0,
            deskripsi: f.deskripsi.value,
          }));
          if (r && r.ok) window.closeEditor();
        });
      });
    });

    // Pengaturan QRIS (Bendahara)
    var qrisData = '';
    var qrisReading = false;
    var qrisFileInput = document.getElementById('qris-file-input');
    var qrisNewPreview = document.getElementById('qris-new-preview');
    var qrisSubmitBtn = document.getElementById('qris-submit-btn');
    var qrisPreviewLabel = document.getElementById('qris-preview-label');

    function resetQrisPreview() {
      qrisData = '';
      if (qrisFileInput) qrisFileInput.value = '';
      if (qrisNewPreview) qrisNewPreview.innerHTML = '';
      if (qrisPreviewLabel) qrisPreviewLabel.textContent = 'QRIS Aktif Saat Ini';
    }

    qrisFileInput?.addEventListener('change', async function () {
      var file = qrisFileInput.files && qrisFileInput.files[0];
      if (!file) {
        resetQrisPreview();
        return;
      }
      qrisReading = true;
      if (qrisSubmitBtn) {
        qrisSubmitBtn.disabled = true;
        qrisSubmitBtn.textContent = 'Memproses gambar...';
      }
      try {
        var dataUrl = await imageFileToDataUrl(file);
        qrisData = dataUrl;
        if (qrisPreviewLabel) qrisPreviewLabel.textContent = 'Pratinjau QRIS Baru (belum disimpan)';
        if (qrisNewPreview) {
          qrisNewPreview.innerHTML =
            '<div class="bukti-preview">' +
            '<img src="' + dataUrl + '" alt="Pratinjau QRIS baru">' +
            '<span class="bukti-preview-info">' + esc(file.name) + '</span>' +
            '<button type="button" class="btn sm alt" id="qris-clear-new">Batal</button>' +
            '</div>';
          document.getElementById('qris-clear-new')?.addEventListener('click', resetQrisPreview);
        }
      } catch (err) {
        resetQrisPreview();
        showNotice((err && err.message) || 'Gambar QRIS tidak valid.', true);
      } finally {
        qrisReading = false;
        if (qrisSubmitBtn) {
          qrisSubmitBtn.disabled = false;
          qrisSubmitBtn.textContent = 'Simpan QRIS';
        }
      }
    });

    document.getElementById('qris-delete-btn')?.addEventListener('click', function () {
      postAdmin('pengaturan_bayar', { hapus_qris: true });
    });

    document.getElementById('qris-form')?.addEventListener('submit', async function (e) {
      e.preventDefault();
      var atasNama = document.getElementById('qris-atas-nama').value.trim();
      var catatan = document.getElementById('qris-catatan').value.trim();
      if (!atasNama) {
        showNotice('Nama pemilik QRIS (Atas Nama) wajib diisi.', true);
        return;
      }
      if (qrisReading) {
        showNotice('Tunggu hingga gambar QRIS selesai diproses.', true);
        return;
      }
      var payload = { atas_nama: atasNama, catatan: catatan };
      if (qrisData) payload.qris_data = qrisData;
      var r = await postAdmin('pengaturan_bayar', payload);
      if (r && r.ok) resetQrisPreview();
    });
  }

  function renderPengumuman(el, rows, canEdit) {
    var today = new Date().toISOString().slice(0, 10);
    el.innerHTML =
      (canEdit
        ? '<form id="ann-form" style="margin-bottom:16px">' +
          '<label>Judul informasi</label><input name="judul" required>' +
          '<label>Tanggal</label><input type="date" name="tanggal" value="' + today + '">' +
          '<label>Status</label><select name="status"><option value="Aktif">Aktif</option><option value="Ditunda">Ditunda</option><option value="Selesai">Selesai</option></select>' +
          '<label>Isi</label><textarea name="isi" rows="3" required></textarea>' +
          '<button class="btn" type="submit">Simpan informasi</button></form>'
        : '') +
      '<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Judul</th><th>Isi</th><th>Status</th>' +
      (canEdit ? '<th>Aksi</th>' : '') +
      '</tr></thead><tbody>' +
      rows.map(function (p, idx) {
        var st = p.status || 'Aktif';
        var acts = '';
        if (canEdit) {
          acts =
            '<td><div class="action-row ikon-row">' +
            '<button class="btn sm alt ikon" type="button" title="Edit" aria-label="Edit" data-edit-ann="' + idx + '"></button>' +
            '<button class="btn sm d ikon" type="button" title="Hapus" aria-label="Hapus" data-del-ann="' + p.id + '"></button>' +
            '</div></td>';
        }
        return (
          '<tr><td>' + esc(p.tanggal) + '</td><td>' + esc(p.judul) + '</td><td>' + esc(p.isi) + '</td>' +
          '<td>' + (canEdit
            ? '<select class="pilih-status" aria-label="Ubah status" data-st-ann="' + p.id + '">' +
              ['Aktif', 'Ditunda', 'Selesai'].map(function (v) {
                return '<option' + (v === st ? ' selected' : '') + '>' + v + '</option>';
              }).join('') + '</select>'
            : infoStatusBadgeHtml(st)) + '</td>' + acts + '</tr>'
        );
      }).join('') +
      '</tbody></table></div>';

    document.getElementById('ann-form')?.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      postAdmin('pengumuman_save', {
        judul: f.judul.value,
        tanggal: f.tanggal.value,
        status: f.status.value,
        isi: f.isi.value,
      });
    });

    el.querySelectorAll('[data-edit-ann]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = rows[Number(btn.getAttribute('data-edit-ann'))];
        if (!p) return;
        var st = p.status || 'Aktif';
        openEditor(
          'Edit Informasi',
          '<form id="ann-edit-form">' +
          '<label>Judul informasi</label><input name="judul" value="' + esc(p.judul) + '" required>' +
          '<label>Tanggal</label><input type="date" name="tanggal" value="' + esc(p.tanggal) + '" required>' +
          '<label>Status</label><select name="status">' +
          '<option value="Aktif"' + (st === 'Aktif' ? ' selected' : '') + '>Aktif</option>' +
          '<option value="Ditunda"' + (st === 'Ditunda' ? ' selected' : '') + '>Ditunda</option>' +
          '<option value="Selesai"' + (st === 'Selesai' ? ' selected' : '') + '>Selesai</option>' +
          '</select>' +
          '<label>Isi</label><textarea name="isi" rows="4" required>' + esc(p.isi) + '</textarea>' +
          '<button class="btn" type="submit">Simpan perubahan</button></form>'
        );
        document.getElementById('ann-edit-form')?.addEventListener('submit', async function (e) {
          e.preventDefault();
          var f = e.target;
          var r = await postAdmin('pengumuman_save', {
            id: p.id,
            judul: f.judul.value,
            tanggal: f.tanggal.value,
            status: f.status.value,
            isi: f.isi.value,
          });
          if (r && r.ok) window.closeEditor();
        });
      });
    });

    el.querySelectorAll('[data-st-ann]').forEach(function (select) {
      var lama = select.value;
      select.addEventListener('change', async function () {
        var r = await postAdmin('pengumuman_status', {
          id: Number(select.getAttribute('data-st-ann')),
          status: select.value,
        });
        if (!r.ok) select.value = lama;
      });
    });

    el.querySelectorAll('[data-del-ann]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        postAdmin('pengumuman_delete', { id: Number(btn.getAttribute('data-del-ann')) });
      });
    });
  }

  function renderKegiatan(el, rows, canEdit) {
    var today = new Date().toISOString().slice(0, 10);
    el.innerHTML =
      (canEdit
        ? '<form id="keg-form" style="margin-bottom:16px">' +
          '<label>Tambah jadwal kegiatan</label>' +
          '<input name="judul" placeholder="Judul kegiatan" required>' +
          '<input type="date" name="tanggal" value="' + today + '">' +
          '<input name="jam" value="08:00" placeholder="Jam">' +
          '<input name="tempat" placeholder="Tempat">' +
          '<input name="penanggung_jawab" placeholder="Penanggung jawab">' +
          '<select name="status"><option value="Terjadwal">Terjadwal</option><option value="Ditunda">Ditunda</option><option value="Selesai">Selesai</option></select>' +
          '<textarea name="deskripsi" rows="2" placeholder="Deskripsi singkat"></textarea>' +
          '<button class="btn" type="submit">Simpan jadwal kegiatan</button></form>'
        : '') +
      '<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Judul</th><th>Tempat</th><th>Status</th>' +
      (canEdit ? '<th>Aksi</th>' : '') +
      '</tr></thead><tbody>' +
      rows.map(function (k, idx) {
        var st = k.status || 'Terjadwal';
        var acts = '';
        if (canEdit) {
          acts =
            '<td><div class="action-row ikon-row">' +
            '<button class="btn sm alt ikon" type="button" title="Edit" aria-label="Edit" data-edit-keg="' + idx + '"></button>' +
            '<button class="btn sm d ikon" type="button" title="Hapus" aria-label="Hapus" data-del-keg="' + k.id + '"></button>' +
            '</div></td>';
        }
        return (
          '<tr><td>' + esc(k.tanggal) + ' ' + esc(k.jam) + '</td>' +
          '<td><b>' + esc(k.judul) + '</b><div class="muted">PJ: ' + esc(k.penanggung_jawab) + '</div></td>' +
          '<td>' + esc(k.tempat) + '</td><td>' + (canEdit
            ? '<select class="pilih-status" aria-label="Ubah status" data-st-keg="' + k.id + '">' +
              ['Terjadwal', 'Ditunda', 'Selesai'].map(function (v) {
                return '<option' + (v === st ? ' selected' : '') + '>' + v + '</option>';
              }).join('') + '</select>'
            : infoStatusBadgeHtml(st)) + '</td>' + acts + '</tr>'
        );
      }).join('') +
      '</tbody></table></div>';

    document.getElementById('keg-form')?.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      postAdmin('kegiatan_save', {
        judul: f.judul.value,
        tanggal: f.tanggal.value,
        jam: f.jam.value,
        tempat: f.tempat.value,
        penanggung_jawab: f.penanggung_jawab.value,
        status: f.status.value,
        deskripsi: f.deskripsi.value,
      });
    });

    el.querySelectorAll('[data-edit-keg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = rows[Number(btn.getAttribute('data-edit-keg'))];
        if (!k) return;
        var st = k.status || 'Terjadwal';
        openEditor(
          'Edit Kegiatan',
          '<form id="keg-edit-form">' +
          '<label>Judul kegiatan</label><input name="judul" value="' + esc(k.judul) + '" required>' +
          '<label>Tanggal</label><input type="date" name="tanggal" value="' + esc(k.tanggal) + '" required>' +
          '<label>Jam</label><input name="jam" value="' + esc(k.jam) + '" placeholder="Misal 08:00">' +
          '<label>Tempat</label><input name="tempat" value="' + esc(k.tempat) + '">' +
          '<label>Penanggung jawab</label><input name="penanggung_jawab" value="' + esc(k.penanggung_jawab) + '">' +
          '<label>Status</label><select name="status">' +
          '<option value="Terjadwal"' + (st === 'Terjadwal' ? ' selected' : '') + '>Terjadwal</option>' +
          '<option value="Ditunda"' + (st === 'Ditunda' ? ' selected' : '') + '>Ditunda</option>' +
          '<option value="Selesai"' + (st === 'Selesai' ? ' selected' : '') + '>Selesai</option>' +
          '</select>' +
          '<label>Deskripsi</label><textarea name="deskripsi" rows="3">' + esc(k.deskripsi) + '</textarea>' +
          '<button class="btn" type="submit">Simpan perubahan</button></form>'
        );
        document.getElementById('keg-edit-form')?.addEventListener('submit', async function (e) {
          e.preventDefault();
          var f = e.target;
          var r = await postAdmin('kegiatan_save', {
            id: k.id,
            judul: f.judul.value,
            tanggal: f.tanggal.value,
            jam: f.jam.value,
            tempat: f.tempat.value,
            penanggung_jawab: f.penanggung_jawab.value,
            status: f.status.value,
            deskripsi: f.deskripsi.value,
          });
          if (r && r.ok) window.closeEditor();
        });
      });
    });

    el.querySelectorAll('[data-st-keg]').forEach(function (select) {
      var lama = select.value;
      select.addEventListener('change', async function () {
        var r = await postAdmin('kegiatan_status', {
          id: Number(select.getAttribute('data-st-keg')),
          status: select.value,
        });
        if (!r.ok) select.value = lama;
      });
    });

    el.querySelectorAll('[data-del-keg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        postAdmin('kegiatan_delete', { id: Number(btn.getAttribute('data-del-keg')) });
      });
    });
  }

  function renderLaporan(el, rows, canEdit) {
    var today = new Date().toISOString().slice(0, 10);
    var editId = null;
    var keptFotos = [];
    var newFotos = [];
    var readingFotos = false;
    var savingLap = false;

    function renderFormAndTable() {
      el.innerHTML =
        (canEdit
          ? '<form id="lap-form" style="margin-bottom:20px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<label style="margin:0">' + (editId ? 'Edit laporan & foto kegiatan' : 'Tambah laporan kegiatan') + '</label>' +
            (editId ? '<button type="button" class="btn sm alt" id="lap-cancel-edit">Batal edit</button>' : '') +
            '</div>' +
            '<input name="judul" placeholder="Judul laporan" required>' +
            '<input type="date" name="tanggal" value="' + today + '">' +
            '<textarea name="ringkasan" rows="3" placeholder="Ringkasan hasil kegiatan" required></textarea>' +
            '<input name="rincian_dana" placeholder="Catatan rincian dana (opsional)">' +
            '<div class="lap-upload-section">' +
            '<div class="lap-upload-header">' +
            '<label for="lap-foto-input" style="margin:0">Foto dokumentasi kegiatan (bisa lebih dari satu)</label>' +
            '<span class="muted" id="lap-foto-count" style="font-size:12px">0 / 15 foto</span>' +
            '</div>' +
            '<div id="lap-dropzone" class="lap-dropzone" tabindex="0" role="button" aria-label="Pilih atau seret foto kegiatan">' +
            '<input id="lap-foto-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple class="hidden">' +
            '<svg class="lap-dropzone-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7"/>' +
            '<line x1="16" x2="22" y1="5" y2="5"/><line x1="19" x2="19" y1="2" y2="8"/>' +
            '<circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>' +
            '<div class="lap-dropzone-text">' +
            '<strong id="lap-dropzone-label">Klik untuk pilih beberapa foto atau seret gambar ke sini</strong>' +
            '<span>PNG, JPG, WEBP · Foto pertama otomatis tampil sebagai sampul utama</span>' +
            '</div></div>' +
            '<div id="lap-preview-grid" class="lap-preview-grid"></div>' +
            '</div>' +
            '<button id="lap-submit-btn" class="btn" type="submit">' + (editId ? 'Perbarui laporan' : 'Simpan laporan') + '</button></form>'
          : '') +
        '<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Judul</th><th>Ringkasan</th><th>Dokumentasi</th>' +
        (canEdit ? '<th>Aksi</th>' : '') +
        '</tr></thead><tbody>' +
        (rows.length === 0
          ? '<tr><td colspan="' + (canEdit ? 5 : 4) + '" class="muted">Belum ada laporan kegiatan.</td></tr>'
          : rows.map(function (l, idx) {
              var fotos = (l.fotos || []).filter(function (f) { return f && resolveAdminAssetPath(f.foto_path); });
              var thumbsHtml = fotos.length === 0
                ? '<span class="muted">Tanpa foto</span>'
                : '<div class="lap-table-thumbs">' +
                  fotos.slice(0, 3).map(function (f, i) {
                    var src = resolveAdminAssetPath(f.foto_path);
                    return '<a href="' + esc(src) + '" target="_blank" rel="noreferrer" class="lap-table-thumb" title="Foto ' + (i + 1) + '"><img src="' + esc(src) + '" alt="' + esc(l.judul) + ' ' + (i + 1) + '"></a>';
                  }).join('') +
                  (fotos.length > 3 ? '<span class="lap-table-more">+' + (fotos.length - 3) + '</span>' : '') +
                  '<span class="muted" style="font-size:12px">' + fotos.length + ' foto</span></div>';

              return (
                '<tr><td>' + esc(l.tanggal) + '</td><td>' + esc(l.judul) + '</td>' +
                '<td>' + esc(l.ringkasan) + (l.rincian_dana ? '<div class="muted">' + esc(l.rincian_dana) + '</div>' : '') + '</td>' +
                '<td>' + thumbsHtml + '</td>' +
                (canEdit
                  ? '<td style="white-space:nowrap">' +
                    '<button class="btn sm alt" type="button" data-edit-lap="' + idx + '">Edit / Foto</button>' +
                    '<button class="btn sm d" type="button" data-del-lap="' + l.id + '">Hapus</button></td>'
                  : '') +
                '</tr>'
              );
            }).join('')) +
        '</tbody></table></div>';

      function syncUploadStatus() {
        var dropLabel = document.getElementById('lap-dropzone-label');
        var submitBtn = document.getElementById('lap-submit-btn');
        if (dropLabel) {
          dropLabel.textContent = readingFotos
            ? 'Memproses foto...'
            : 'Klik untuk pilih beberapa foto atau seret gambar ke sini';
        }
        if (submitBtn) {
          submitBtn.disabled = readingFotos || savingLap;
          submitBtn.textContent = savingLap
            ? 'Menyimpan...'
            : (editId ? 'Perbarui laporan' : 'Simpan laporan');
        }
      }

      function refreshPreviewGrid() {
        var grid = document.getElementById('lap-preview-grid');
        var countEl = document.getElementById('lap-foto-count');
        if (!grid || !countEl) return;
        var total = keptFotos.length + newFotos.length;
        countEl.textContent = total + ' / 15 foto';
        var html = '';
        keptFotos.forEach(function (f, idx) {
          var src = resolveAdminAssetPath(f.foto_path);
          html +=
            '<div class="lap-preview-card">' +
            '<img src="' + esc(src) + '" alt="Foto tersimpan ' + (idx + 1) + '">' +
            '<div class="lap-preview-bar"><span>' + (idx === 0 ? 'Sampul' : 'Foto ' + (idx + 1)) + '</span>' +
            '<button type="button" class="lap-preview-remove" data-rm-kept="' + f.id + '" aria-label="Hapus foto ' + (idx + 1) + '">✕</button></div></div>';
        });
        newFotos.forEach(function (f, idx) {
          var order = keptFotos.length + idx;
          html +=
            '<div class="lap-preview-card">' +
            '<img src="' + esc(f.dataUrl) + '" alt="' + esc(f.name) + '">' +
            '<div class="lap-preview-bar"><span>' + (order === 0 ? 'Sampul' : 'Baru ' + (order + 1)) + '</span>' +
            '<button type="button" class="lap-preview-remove" data-rm-new="' + idx + '" aria-label="Hapus ' + esc(f.name) + '">✕</button></div></div>';
        });
        grid.innerHTML = html;

        grid.querySelectorAll('[data-rm-kept]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var fid = Number(btn.getAttribute('data-rm-kept'));
            keptFotos = keptFotos.filter(function (x) { return Number(x.id) !== fid; });
            refreshPreviewGrid();
          });
        });
        grid.querySelectorAll('[data-rm-new]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var nIdx = Number(btn.getAttribute('data-rm-new'));
            newFotos.splice(nIdx, 1);
            refreshPreviewGrid();
          });
        });
      }

      async function handleFiles(fileList) {
        if (!fileList || fileList.length === 0) return;
        var remaining = Math.max(0, 15 - (keptFotos.length + newFotos.length));
        if (remaining === 0) {
          showNotice('Maksimal 15 foto per laporan kegiatan.', true);
          return;
        }
        var slice = Array.prototype.slice.call(fileList, 0, remaining);
        readingFotos = true;
        syncUploadStatus();
        try {
          for (var i = 0; i < slice.length; i++) {
            var file = slice[i];
            try {
              var dataUrl = await imageFileToDataUrl(file);
              newFotos.push({ name: file.name, dataUrl: dataUrl });
            } catch (err) {
              showNotice((err && err.message) ? err.message : 'Gagal membaca foto.', true);
            }
          }
          refreshPreviewGrid();
        } finally {
          readingFotos = false;
          syncUploadStatus();
        }
      }

      var dropzone = document.getElementById('lap-dropzone');
      var fileInput = document.getElementById('lap-foto-input');
      if (dropzone && fileInput) {
        dropzone.addEventListener('click', function () { fileInput.click(); });
        dropzone.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInput.click();
          }
        });
        dropzone.addEventListener('dragover', function (e) { e.preventDefault(); dropzone.classList.add('is-dragging'); });
        dropzone.addEventListener('dragleave', function () { dropzone.classList.remove('is-dragging'); });
        dropzone.addEventListener('drop', function (e) {
          e.preventDefault();
          dropzone.classList.remove('is-dragging');
          handleFiles(e.dataTransfer?.files);
        });
        fileInput.addEventListener('change', function () {
          handleFiles(fileInput.files);
          fileInput.value = '';
        });
      }

      document.getElementById('lap-cancel-edit')?.addEventListener('click', function () {
        editId = null;
        keptFotos = [];
        newFotos = [];
        renderFormAndTable();
      });

      document.getElementById('lap-form')?.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (readingFotos || savingLap) return;
        var f = e.target;
        var payload = {
          judul: f.judul.value,
          tanggal: f.tanggal.value,
          ringkasan: f.ringkasan.value,
          rincian_dana: f.rincian_dana.value,
          foto_data_list: newFotos.map(function (x) { return x.dataUrl; }),
        };
        if (editId) {
          payload.id = editId;
          payload.keep_foto_ids = keptFotos.map(function (x) { return Number(x.id); });
        }
        savingLap = true;
        syncUploadStatus();
        try {
          await postAdmin('laporan_save', payload);
        } finally {
          savingLap = false;
          syncUploadStatus();
        }
      });

      el.querySelectorAll('[data-edit-lap]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var l = rows[Number(btn.getAttribute('data-edit-lap'))];
          if (!l) return;
          editId = l.id;
          keptFotos = (l.fotos || []).slice();
          newFotos = [];
          renderFormAndTable();
          var f = document.getElementById('lap-form');
          if (f) {
            f.judul.value = l.judul || '';
            f.tanggal.value = l.tanggal || today;
            f.ringkasan.value = l.ringkasan || '';
            f.rincian_dana.value = l.rincian_dana || '';
          }
          refreshPreviewGrid();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });

      el.querySelectorAll('[data-del-lap]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          postAdmin('laporan_delete', { id: Number(btn.getAttribute('data-del-lap')) });
        });
      });

      refreshPreviewGrid();
      syncUploadStatus();
    }

    renderFormAndTable();
  }

  function aduanStatusBadgeHtml(status) {
    var s = String(status || 'Baru');
    var norm = s.trim().toLowerCase();
    var cls = 'aduan-badge aduan-badge--baru';
    if (norm === 'selesai') {
      cls = 'aduan-badge aduan-badge--selesai';
    } else if (norm === 'diproses' || norm === 'sedang diproses') {
      cls = 'aduan-badge aduan-badge--diproses';
    }
    return '<span class="' + cls + '">' + esc(s) + '</span>';
  }

  function buildWhatsAppReplyUrl(kontak, message) {
    if (!kontak) return null;
    var digits = String(kontak).replace(/\D+/g, '');
    if (!digits || digits.length < 8) return null;
    if (digits.charAt(0) === '0') {
      digits = '62' + digits.slice(1);
    }
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message);
  }

  function renderPengaduan(el, rows, canEdit) {
    el.innerHTML =
      '<div class="table-wrap"><table><thead><tr>' +
      '<th>Nomor Referensi</th><th>Masalah</th><th>Lokasi & Isi</th><th>Status</th>' + (canEdit ? '<th>Aksi</th>' : '') +
      '</tr></thead><tbody>' +
      (rows.length === 0
        ? '<tr><td colspan="' + (canEdit ? 5 : 4) + '" class="muted">Belum ada pengaduan warga.</td></tr>'
        : rows.map(function (a, idx) {
            var waUrl = buildWhatsAppReplyUrl(
              a.kontak,
              'Halo warga RT 004,\nTindak lanjut pengaduan Anda (' + a.kode_tiket + ' - ' + a.jenis + '):\nStatus: ' + a.status + '\n' + (a.balasan ? 'Balasan: ' + a.balasan : 'Sedang kami tinjau.')
            );
            return (
              '<tr><td>' + esc(a.kode_tiket) + '</td><td>' + esc(a.jenis) + '</td>' +
              '<td><b>' + esc(a.lokasi) + '</b><div class="muted">' + esc(a.isi) + '</div>' +
              (a.kontak ? '<div class="muted">WhatsApp: ' + esc(a.kontak) + '</div>' : '') +
              (a.balasan ? '<div class="muted">Balasan: ' + esc(a.balasan) + '</div>' : '') + '</td>' +
              '<td>' + aduanStatusBadgeHtml(a.status) + '</td>' +
              (canEdit
                ? '<td><div style="display:flex;gap:6px;flex-wrap:wrap">' +
                  '<button class="btn sm" type="button" data-reply-aduan="' + idx + '">Balas</button>' +
                  (waUrl ? '<a class="btn alt sm" href="' + esc(waUrl) + '" target="_blank" rel="noopener noreferrer">WhatsApp</a>' : '') +
                  '</div></td>'
                : '') +
              '</tr>'
            );
          }).join('')) +
      '</tbody></table></div>';

    el.querySelectorAll('[data-reply-aduan]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var a = rows[Number(btn.getAttribute('data-reply-aduan'))];
        var initialWa = buildWhatsAppReplyUrl(
          a.kontak,
          'Halo warga RT 004,\nTindak lanjut pengaduan Anda (' + a.kode_tiket + ' - ' + a.jenis + '):\nStatus: ' + a.status + '\n' + (a.balasan ? 'Balasan: ' + a.balasan : 'Sedang kami tinjau.')
        );
        openEditor(
          'Balas ' + a.kode_tiket,
          '<form id="aduan-reply-form"><p style="margin:0">' + esc(a.isi) + '</p>' +
          (a.kontak ? '<p class="muted" style="margin:0">WhatsApp pelapor: <b>' + esc(a.kontak) + '</b></p>' : '') +
          '<label>Status</label><select name="status">' +
          ['Baru', 'Diproses', 'Selesai'].map(function (s) {
            return '<option value="' + s + '"' + (a.status === s ? ' selected' : '') + '>' + s + '</option>';
          }).join('') +
          '</select><label>Balasan</label><textarea name="balasan" rows="4">' + esc(a.balasan || '') + '</textarea>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button class="btn" type="submit">Simpan</button>' +
          (initialWa ? '<a class="btn alt" id="aduan-wa-link" href="' + esc(initialWa) + '" target="_blank" rel="noopener noreferrer">Kirim ke WhatsApp</a>' : '') +
          '</div></form>'
        );
        var replyForm = document.getElementById('aduan-reply-form');
        var waLink = document.getElementById('aduan-wa-link');
        function refreshWaLink() {
          if (!waLink || !replyForm) return;
          var txt = replyForm.balasan.value.trim();
          var nextHref = buildWhatsAppReplyUrl(
            a.kontak,
            'Halo warga RT 004,\nTindak lanjut pengaduan Anda (' + a.kode_tiket + ' - ' + a.jenis + '):\nStatus: ' + replyForm.status.value + '\n' + (txt ? 'Balasan: ' + txt : 'Sedang kami tinjau.')
          );
          if (nextHref) waLink.href = nextHref;
        }
        if (replyForm && waLink) {
          replyForm.status.addEventListener('change', refreshWaLink);
          replyForm.balasan.addEventListener('input', refreshWaLink);
        }
        replyForm.addEventListener('submit', async function (e) {
          e.preventDefault();
          var f = e.target;
          var r = await postAdmin('pengaduan_reply', { id: a.id, status: f.status.value, balasan: f.balasan.value });
          if (r && r.ok) window.closeEditor();
        });
      });
    });
  }

  function renderProfil(el, d, canEdit) {
    var pr = d.profil || {};
    var program = d.program_kerja || [];

    var profilHtml = canEdit
      ? '<form id="profil-form" style="margin-bottom:20px">' +
        '<label>Alamat Sekretariat</label><input name="alamat" value="' + esc(pr.alamat || '') + '" required>' +
        '<label>Tanggal Pembentukan</label><input type="date" name="tanggal_pembentukan" value="' + esc(pr.tanggal_pembentukan || '') + '">' +
        '<label>Sejarah Singkat</label><textarea name="sejarah" rows="3">' + esc(pr.sejarah || '') + '</textarea>' +
        '<label>Visi</label><textarea name="visi" rows="2">' + esc(pr.visi || '') + '</textarea>' +
        '<label>Misi</label><textarea name="misi" rows="3">' + esc(pr.misi || '') + '</textarea>' +
        '<button class="btn" type="submit">Simpan Profil</button></form>'
      : '<div style="margin-bottom:16px"><p><b>Alamat:</b> ' + esc(pr.alamat) + ' · <b>Dibentuk:</b> ' + esc(pr.tanggal_pembentukan) + '</p>' +
        '<p>' + esc(pr.sejarah) + '</p><p><b>Visi:</b> ' + esc(pr.visi) + '</p>' +
        '<p style="white-space:pre-line"><b>Misi:</b>\n' + esc(pr.misi) + '</p></div>';

    var pkForm = canEdit
      ? '<form id="pk-form" style="margin-bottom:14px"><label>Tambah Program Kerja</label>' +
        '<input name="nama" placeholder="Nama program" required>' +
        '<input name="alasan" placeholder="Tujuan / alasan">' +
        '<select name="jenis"><option value="Rutin">Rutin</option><option value="Tidak rutin">Tidak rutin</option></select>' +
        '<input name="pelaksanaan" placeholder="Waktu pelaksanaan">' +
        '<input name="tempat" placeholder="Tempat">' +
        '<input name="jabatan_pj" placeholder="Jabatan PJ (opsional)">' +
        '<button class="btn" type="submit">Tambah program kerja</button></form>'
      : '';

    var pkTable =
      '<div class="table-wrap"><table><thead><tr><th>Program Kerja</th><th>Jenis & PJ</th><th>Pelaksanaan</th>' +
      (canEdit ? '<th>Aksi</th>' : '') +
      '</tr></thead><tbody>' +
      program.map(function (pk) {
        return (
          '<tr><td><b>' + esc(pk.nama) + '</b><div class="muted">' + esc(pk.alasan) + '</div></td>' +
          '<td>' + esc(pk.jenis) + ' · PJ: ' + esc(pk.jabatan_pj || '-') + '</td>' +
          '<td>' + esc(pk.pelaksanaan) + ' · ' + esc(pk.tempat) + '</td>' +
          (canEdit ? '<td><button class="btn sm d" type="button" data-del-pk="' + pk.id + '">Hapus</button></td>' : '') +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div>';

    el.innerHTML = profilHtml + pkForm + pkTable;

    document.getElementById('profil-form')?.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      postAdmin('profil_save', {
        alamat: f.alamat.value,
        tanggal_pembentukan: f.tanggal_pembentukan.value,
        sejarah: f.sejarah.value,
        visi: f.visi.value,
        misi: f.misi.value,
      });
    });

    document.getElementById('pk-form')?.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      postAdmin('program_save', {
        nama: f.nama.value,
        alasan: f.alasan.value,
        jenis: f.jenis.value,
        pelaksanaan: f.pelaksanaan.value,
        tempat: f.tempat.value,
        jabatan_pj: f.jabatan_pj.value || null,
      });
    });

    el.querySelectorAll('[data-del-pk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        postAdmin('program_delete', { id: Number(btn.getAttribute('data-del-pk')) });
      });
    });
  }

  function renderAkun(el, rows, myId) {
    el.innerHTML =
      '<form id="akun-form" style="margin-bottom:20px">' +
      '<label>Tambah Akun Pengelola Baru</label>' +
      '<input name="nama" placeholder="Nama lengkap" required>' +
      '<input type="email" name="email" placeholder="Email" required>' +
      '<select name="peran">' +
      '<option value="sekretaris">Sekretaris (Informasi &amp; Pengaduan — tanpa keuangan)</option>' +
      '<option value="bendahara">Bendahara (Keuangan, Pembayaran, Kas & QRIS)</option>' +
      '<option value="ketua">Ketua (Pantau laporan, info & kelola akun)</option>' +
      '</select>' +
      '<input type="password" minLength="6" name="password" placeholder="Kata sandi minimal 6 karakter" required>' +
      '<button class="btn" type="submit">Tambah Akun</button></form>' +
      '<div class="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
      rows.map(function (acc) {
        return (
          '<tr><td>' + esc(acc.nama) + '</td><td>' + esc(acc.email) + '</td>' +
          '<td>' + esc(roleLabel(acc.peran)) + '</td>' +
          '<td>' + (Number(acc.aktif) === 1 ? 'Aktif' : 'Nonaktif') + '</td>' +
          '<td>' + (Number(acc.id) === Number(myId)
            ? '<span class="muted">Akun aktif Anda</span>'
            : '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
              '<button class="btn sm alt" type="button" data-toggle-acc="' + acc.id + '">' +
              (Number(acc.aktif) === 1 ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
              '<button class="btn sm d" type="button" data-del-acc="' + acc.id + '">Hapus</button>' +
              '</div>') +
          '</td></tr>'
        );
      }).join('') +
      '</tbody></table></div>';

    document.getElementById('akun-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      postAdmin('akun_save', {
        nama: f.nama.value,
        email: f.email.value,
        peran: f.peran.value,
        password: f.password.value,
      });
    });

    el.querySelectorAll('[data-toggle-acc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        postAdmin('akun_toggle', { id: Number(btn.getAttribute('data-toggle-acc')) });
      });
    });

    el.querySelectorAll('[data-del-acc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        postAdmin('akun_delete', { id: Number(btn.getAttribute('data-del-acc')) });
      });
    });
  }

  // ============================================================================
  // EVENT LISTENER LOGIN, SETUP ADMIN, DAN LOGOUT
  // ============================================================================

  document.getElementById('toggle-pass-btn')?.addEventListener('click', function () {
    var input = document.getElementById('login-password');
    if (!input) return;
    var tampil = input.type === 'password';
    input.type = tampil ? 'text' : 'password';
    var label = tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi';
    this.setAttribute('aria-pressed', String(tampil));
    this.setAttribute('aria-label', label);
    this.title = label;
  });

  document.getElementById('go-login-btn')?.addEventListener('click', function () {
    document.getElementById('setup-error').classList.add('hidden');
    showAuthPanels('login');
  });

  document.getElementById('login-form')?.addEventListener('submit', async function (e) {
    e.preventDefault();
    var errEl = document.getElementById('login-error');
    var btn = document.getElementById('login-submit-btn');
    errEl.classList.add('hidden');
    btn.disabled = true;
    try {
      var res = await fetch('../api/auth.php?action=login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csrf: window.KARTAR_CSRF,
          email: document.getElementById('login-email').value,
          password: document.getElementById('login-password').value,
        }),
      });
      var j = await readJsonSafe(res);
      if (j.csrf) window.KARTAR_CSRF = j.csrf;
      if (!j.ok) {
        errEl.textContent = j.message || 'Email atau kata sandi salah.';
        errEl.classList.remove('hidden');
        return;
      }
      state.admin = j.admin;
      state.activeTab = defaultTabForRole(j.admin.peran);
      syncAdminTabState(state.activeTab, false);
      await loadOverview();
    } catch (err) {
      errEl.textContent = (err && err.message) ? err.message : 'Gagal terhubung ke server PHP/MySQL.';
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('setup-form')?.addEventListener('submit', async function (e) {
    e.preventDefault();
    var errEl = document.getElementById('setup-error');
    var btn = document.getElementById('setup-submit-btn');
    errEl.classList.add('hidden');
    btn.disabled = true;
    try {
      var res = await fetch('../api/auth.php?action=setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csrf: window.KARTAR_CSRF,
          nama: document.getElementById('setup-nama').value,
          email: document.getElementById('setup-email').value,
          peran: document.getElementById('setup-peran').value,
          password: document.getElementById('setup-password').value,
        }),
      });
      var j = await readJsonSafe(res);
      if (j.csrf) window.KARTAR_CSRF = j.csrf;
      if (!j.ok) {
        errEl.textContent = j.message || 'Gagal membuat akun admin.';
        errEl.classList.remove('hidden');
        return;
      }
      state.needsSetup = false;
      state.admin = j.admin;
      state.activeTab = defaultTabForRole(j.admin.peran);
      syncAdminTabState(state.activeTab, false);
      showNotice('Akun admin berhasil dibuat.');
      await loadOverview();
    } catch (err) {
      errEl.textContent = (err && err.message) ? err.message : 'Gagal terhubung ke server PHP/MySQL.';
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('logout')?.addEventListener('click', async function () {
    try {
      var res = await fetch('../api/auth.php?action=logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csrf: window.KARTAR_CSRF }),
      });
      var j = await readJsonSafe(res);
      if (j.csrf) window.KARTAR_CSRF = j.csrf;
    } catch (e) {
      // tetap reset state lokal jika server gagal dijangkau saat logout
    }
    clearAdminTabState();
    state.admin = null;
    state.overview = null;
    showAuthPanels('login');
  });

  window.addEventListener('popstate', function () {
    if (state.admin) {
      state.activeTab = getSavedAdminTab(state.admin.peran);
      renderDashboard();
    }
  });

  // Inisialisasi saat halaman admin dibuka
  (async function init() {
    var [setupRes, meRes] = await Promise.all([
      fetch('../api/auth.php?action=setup_status').then(function (r) { return r.json(); }).catch(function () { return {}; }),
      fetch('../api/auth.php?action=me').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
    ]);

    if (setupRes.csrf) window.KARTAR_CSRF = setupRes.csrf;
    if (meRes && meRes.csrf) window.KARTAR_CSRF = meRes.csrf;

    state.needsSetup = !!setupRes.needs_setup;

    if (meRes && meRes.ok && !window.KARTAR_FORCE_SETUP) {
      state.admin = meRes.admin;
      state.activeTab = getSavedAdminTab(meRes.admin.peran);
      syncAdminTabState(state.activeTab, false);
      await loadOverview();
      return;
    }

    showAuthPanels(window.KARTAR_FORCE_SETUP ? 'setup' : 'login');
  })();
})();
