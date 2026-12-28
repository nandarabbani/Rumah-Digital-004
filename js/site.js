/**
 * ============================================================================
 * FILE: js/site.js
 * FUNGSI: Script JavaScript Vanilla untuk halaman publik warga (index.php).
 *
 * Tugas utama file ini:
 * 1. Mengambil seluruh data awal dari api/public.php?action=bootstrap dan
 *    menampilkannya ke HTML (Informasi terbaru, Profil, Program Kerja,
 *    Jadwal Kegiatan, Laporan, Infaq Masjid, Pembayaran QRIS).
 * 2. Menangani modal konfirmasi Infaq Masjid dan upload bukti transfer.
 * 3. Menangani pengiriman pengaduan warga beserta nomor referensi aduan.
 * 4. Melakukan escape HTML (fungsi esc) agar output aman dari XSS.
 * ============================================================================
 */
(function () {
  /**
   * Mengamankan string sebelum dimasukkan ke innerHTML untuk mencegah XSS.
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
   * Memformat angka ke format mata uang Rupiah Indonesia (contoh: Rp 30.000).
   */
  function formatRupiah(nominal) {
    return 'Rp ' + Math.round(Number(nominal || 0)).toLocaleString('id-ID');
  }

  /**
   * Menampilkan popup konfirmasi ulang sebelum mengirim data warga.
   */
  function askConfirm(opts) {
    return new Promise(function (resolve) {
      var o = opts || {};
      var danger = Boolean(o.danger);
      var backdrop = document.createElement('div');
      backdrop.className = 'confirm-backdrop';
      backdrop.innerHTML =
        '<div class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="pub-confirm-title" aria-describedby="pub-confirm-msg">' +
        '<div class="confirm-head">' +
        '<div class="confirm-icon' + (danger ? ' is-danger' : '') + '" aria-hidden="true">' + (danger ? '!' : '✓') + '</div>' +
        '<div class="confirm-copy">' +
        '<h3 id="pub-confirm-title" class="confirm-title">' + esc(o.title || 'Konfirmasi') + '</h3>' +
        '<p id="pub-confirm-msg" class="confirm-msg">' + esc(o.message || 'Yakin ingin melanjutkan?') + '</p>' +
        '</div></div>' +
        '<div class="confirm-actions">' +
        '<button type="button" class="btn alt" data-confirm-cancel>' + esc(o.cancelLabel || 'Batal') + '</button>' +
        '<button type="button" class="btn' + (danger ? ' d' : '') + '" data-confirm-ok>' + esc(o.confirmLabel || 'Ya, kirim') + '</button>' +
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

  /**
   * Memformat tanggal SQL (YYYY-MM-DD) menjadi tampilan ringkas Indonesia (misal: 22 Nov 2026).
   */
  function formatTanggal(dateStr) {
    if (!dateStr) return '-';
    var clean = String(dateStr).slice(0, 10);
    var parts = clean.split('-');
    if (parts.length !== 3) return String(dateStr);
    var bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    var m = parseInt(parts[1], 10) - 1;
    return parseInt(parts[2], 10) + ' ' + (bulan[m] || parts[1]) + ' ' + parts[0];
  }

  /**
   * Menormalkan path aset/gambar relatif agar tetap valid saat aplikasi dibuka
   * di dalam subfolder XAMPP (misal http://localhost/karang-taruna-rt-004/).
   */
  function resolveAssetPath(path) {
    if (!path) return '';
    var clean = String(path).trim().replace(/\\/g, '/');
    if (/^(https?:|data:|blob:)/i.test(clean)) return clean;
    return clean.replace(/^(\.\.\/|\.\/|\/)+/, '');
  }

  /**
   * Mengganti elemen <img> yang gagal dimuat dengan kartu fallback yang rapi.
   */
  function attachFallbackHandlers(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('img[data-fallback-alt]').forEach(function (img) {
      img.addEventListener('error', function () {
        var alt = img.getAttribute('data-fallback-alt') || img.getAttribute('alt') || 'Foto kegiatan';
        var box = document.createElement('div');
        box.className = 'foto-fallback';
        box.innerHTML =
          '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>' +
          '<span>' + esc(alt) + '</span>';
        img.replaceWith(box);
      }, { once: true });
    });
  }

  /**
   * Membaca file upload (gambar/PDF) menjadi Data URL base64 dengan validasi maks 5 MB.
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

  // Menyimpan cache data bootstrap agar modal detail pengumuman/laporan bisa dibuka cepat
  var cachedBootstrap = null;

  /**
   * Membuka pop-up modal dengan konten HTML tertentu.
   */
  window.openModalHtml = function (html) {
    var modal = document.getElementById('modal');
    var modalInner = document.querySelector('#modal .modal-inner');
    var content = document.getElementById('modal-content');
    if (modalInner) modalInner.classList.remove('modal-wide');
    if (content) content.innerHTML = html;
    if (modal) modal.classList.add('open');
  };

  /**
   * Menutup pop-up modal global.
   */
  window.closeModal = function () {
    var modal = document.getElementById('modal');
    var modalInner = document.querySelector('#modal .modal-inner');
    if (modalInner) modalInner.classList.remove('modal-wide');
    if (modal) modal.classList.remove('open');
  };

  // Menutup modal jika pengguna mengklik area backdrop gelap di luar kotak modal
  document.getElementById('modal')?.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'modal') {
      window.closeModal();
    }
  });

  /**
   * Membaca respons fetch secara aman agar jika PHP/Apache mengembalikan HTML (mis. 404/file://)
   * pesan error yang tampil tetap informatif.
   */
  async function readJsonSafe(res) {
    var text = await res.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      if (window.location.protocol === 'file:') {
        throw new Error('Website dibuka langsung sebagai file://. Jalankan lewat http://localhost/karang-taruna-rt-004/ melalui Apache XAMPP.');
      }
      if (text.indexOf('<?php') !== -1) {
        throw new Error('Kode PHP tidak dieksekusi oleh server. Pastikan modul Apache di XAMPP aktif dan akses lewat http://localhost/.');
      }
      throw new Error('Respons server bukan JSON (HTTP ' + res.status + '). Periksa folder proyek dan konfigurasi PHP/XAMPP.');
    }
  }

  /**
   * Mengambil seluruh data publik terbaru dari API PHP + MySQL.
   */
  async function loadBootstrap() {
    try {
      var res = await fetch('api/public.php?action=bootstrap');
      var json = await readJsonSafe(res);
      if (!json.ok) {
        document.getElementById('hero-title').textContent = 'Gagal memuat data';
        document.getElementById('hero-text').textContent = json.message || 'Periksa koneksi database MySQL.';
        return;
      }
      cachedBootstrap = json.data;
      renderBootstrap(json.data);
    } catch (err) {
      console.error(err);
      document.getElementById('hero-title').textContent = 'Gagal mengambil data dari database';
      document.getElementById('hero-text').textContent = (err && err.message) ? err.message : 'Pastikan Apache dan MySQL aktif di XAMPP serta kartar_db.sql sudah diimpor.';
    }
  }

  /**
   * Merender seluruh bagian halaman warga berdasarkan data JSON dari database.
   */
  function renderBootstrap(d) {
    // 1. Kotak Informasi Terbaru di bagian Hero
    var latest = (d.pengumuman && d.pengumuman[0]) || null;
    document.getElementById('hero-title').textContent = latest ? latest.judul : 'Belum ada informasi';
    document.getElementById('hero-date').textContent = latest ? (latest.tanggal || '') : '';
    document.getElementById('hero-text').textContent = latest ? latest.isi : 'Belum ada informasi di database.';

    // 2. Profil Karang Taruna
    var p = d.profil || {};
    document.getElementById('profil').innerHTML =
      '<p style="margin:0 0 8px"><b>Alamat:</b> ' + esc(p.alamat || '-') + ' · <b>Dibentuk:</b> ' + esc(p.tanggal_pembentukan || '-') + '</p>' +
      '<p style="margin:0 0 8px">' + esc(p.sejarah || '') + '</p>' +
      '<p style="margin:0 0 8px"><b>Visi:</b> ' + esc(p.visi || '') + '</p>' +
      '<p style="margin:0;white-space:pre-line"><b>Misi:</b>\n' + esc(p.misi || '') + '</p>';

    // 3. Program Kerja
    document.getElementById('program').innerHTML = (d.program_kerja || []).map(function (pk) {
      return (
        '<div class="card">' +
        '<span class="date">' + esc(pk.jenis) + ' · PJ: ' + esc(pk.jabatan_pj || '-') + '</span>' +
        '<h3>' + esc(pk.nama) + '</h3>' +
        '<p class="muted">' + esc(pk.alasan) + '</p>' +
        '<small class="muted">' + esc(pk.pelaksanaan) + ' · ' + esc(pk.tempat) + '</small>' +
        '</div>'
      );
    }).join('');

    // 5. Informasi RT 004
    document.getElementById('pengumuman').innerHTML = (d.pengumuman || []).map(function (item, idx) {
      var st = item.status || 'Aktif';
      var stClass = st === 'Ditunda' ? ' p' : (st === 'Selesai' ? ' s' : '');
      return (
        '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<span class="date">' + esc(item.tanggal || '') + '</span>' +
        (st !== 'Aktif' ? '<span class="status' + stClass + '">' + esc(st) + '</span>' : '') +
        '</div>' +
        '<h3>' + esc(item.judul) + '</h3>' +
        '<p class="muted">' + esc(item.isi) + '</p>' +
        '<button class="btn alt sm" type="button" data-ann-idx="' + idx + '">Detail</button>' +
        '</div>'
      );
    }).join('');

    document.querySelectorAll('[data-ann-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = (cachedBootstrap.pengumuman || [])[Number(btn.getAttribute('data-ann-idx'))];
        if (!item) return;
        var st = item.status || 'Aktif';
        var stClass = st === 'Ditunda' ? ' p' : (st === 'Selesai' ? ' s' : '');
        window.openModalHtml(
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<span class="date">' + esc(item.tanggal || '') + '</span>' +
          (st !== 'Aktif' ? '<span class="status' + stClass + '">' + esc(st) + '</span>' : '') +
          '</div>' +
          '<h2 style="margin:6px 0">' + esc(item.judul) + '</h2>' +
          '<p style="white-space:pre-line">' + esc(item.isi) + '</p>'
        );
      });
    });

    // 6. Jadwal Kegiatan
    document.getElementById('kegiatan').innerHTML = (d.kegiatan || []).map(function (k) {
      var sClass = k.status === 'Ditunda' ? ' p' : (k.status === 'Selesai' ? ' s' : '');
      return (
        '<li>' +
        '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
        '<b>' + esc(k.judul) + '</b>' +
        '<span class="status' + sClass + '">' + esc(k.status) + '</span>' +
        '</div>' +
        '<div class="muted" style="font-size:13px;margin-top:4px">' +
        esc(k.tanggal || '') + ' · ' + esc(k.jam) + ' · ' + esc(k.tempat) + ' · PJ: ' + esc(k.penanggung_jawab) +
        '</div>' +
        '<p style="margin:6px 0 0">' + esc(k.deskripsi) + '</p>' +
        '</li>'
      );
    }).join('');

    // 8. Laporan dan Dokumentasi (dengan image slider per kartu laporan & pagination 6 item/halaman)
    var lapEl = document.getElementById('laporan-list');
    var lapPagEl = document.getElementById('laporan-pagination');
    var openGaleriBtn = document.getElementById('open-galeri-btn');
    var LAPORAN_PER_PAGE = 6;
    var laporanPage = 1;

    var allGalleryPhotos = [];
    (d.laporan || []).forEach(function (lap) {
      (lap.fotos || []).forEach(function (f) {
        var src = resolveAssetPath(f && f.foto_path);
        if (!src) return;
        allGalleryPhotos.push({
          src: src,
          judul: lap.judul,
          tanggal: lap.tanggal,
        });
      });
    });

    function openLightbox(items, startIdx) {
      if (!items || items.length === 0) return;
      var curIdx = Math.max(0, Math.min(startIdx || 0, items.length - 1));
      var overlay = document.getElementById('kartar-lightbox');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'kartar-lightbox';
        overlay.className = 'lightbox-overlay';
        document.body.appendChild(overlay);
      }

      function renderLb() {
        var cur = items[curIdx];
        overlay.innerHTML =
          '<div class="lightbox-shell">' +
          '<div class="lightbox-topbar">' +
          '<div class="lightbox-meta"><strong>' + esc(cur.judul) + '</strong>' +
          '<span>' + esc(formatTanggal(cur.tanggal)) + ' · ' + (curIdx + 1) + ' / ' + items.length + '</span></div>' +
          '<button type="button" class="lightbox-close" id="lb-close" aria-label="Tutup penampil foto">✕</button>' +
          '</div>' +
          '<div class="lightbox-stage">' +
          (items.length > 1 ? '<button type="button" class="lightbox-nav is-prev" id="lb-prev" aria-label="Foto sebelumnya">‹</button>' : '') +
          '<figure class="lightbox-figure"><img src="' + esc(cur.src) + '" alt="' + esc(cur.judul) + '" data-fallback-alt="' + esc(cur.judul) + '"></figure>' +
          (items.length > 1 ? '<button type="button" class="lightbox-nav is-next" id="lb-next" aria-label="Foto berikutnya">›</button>' : '') +
          '</div>' +
          (items.length > 1
            ? '<div class="lightbox-strip">' +
              items.map(function (it, idx) {
                return '<button type="button" class="lightbox-thumb ' + (idx === curIdx ? 'is-active' : '') + '" data-lb-idx="' + idx + '" aria-label="Buka foto ' + (idx + 1) + '"><img src="' + esc(it.src) + '" alt="Thumb ' + (idx + 1) + '" data-fallback-alt="Foto ' + (idx + 1) + '"></button>';
              }).join('') +
              '</div>'
            : '') +
          '</div>';

        attachFallbackHandlers(overlay);
        document.getElementById('lb-close')?.addEventListener('click', closeLb);
        document.getElementById('lb-prev')?.addEventListener('click', function () {
          curIdx = (curIdx - 1 + items.length) % items.length;
          renderLb();
        });
        document.getElementById('lb-next')?.addEventListener('click', function () {
          curIdx = (curIdx + 1) % items.length;
          renderLb();
        });
        overlay.querySelectorAll('[data-lb-idx]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            curIdx = Number(btn.getAttribute('data-lb-idx'));
            renderLb();
          });
        });
      }

      function onKey(e) {
        if (e.key === 'Escape') closeLb();
        else if (e.key === 'ArrowRight' && items.length > 1) { curIdx = (curIdx + 1) % items.length; renderLb(); }
        else if (e.key === 'ArrowLeft' && items.length > 1) { curIdx = (curIdx - 1 + items.length) % items.length; renderLb(); }
      }

      function closeLb() {
        overlay.classList.add('hidden');
        document.removeEventListener('keydown', onKey);
      }

      overlay.onclick = function (e) {
        if (e.target === overlay) closeLb();
      };
      overlay.classList.remove('hidden');
      document.addEventListener('keydown', onKey);
      renderLb();
    }

    function openLaporanModal(l) {
      if (!l) return;
      var fotos = (l.fotos || []).filter(function (f) { return f && resolveAssetPath(f.foto_path); });
      var zoomSvg =
        '<span class="galeri-zoom" aria-hidden="true">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="m21 21-6-6m6 6v-4.8m0 4.8h-4.8"/><path d="M3 16.2V21m0 0h4.8M3 21l6-6"/><path d="M21 7.8V3m0 0h-4.8M21 3l-6 6"/><path d="M3 7.8V3m0 0h4.8M3 3l6 6"/>' +
        '</svg></span>';
      var galHtml = fotos.length > 0
        ? '<div class="lap-modal-gallery">' +
          fotos.map(function (f, fi) {
            var heroCls = fi === 0 && fotos.length % 2 === 1 ? ' is-hero' : '';
            var alt = l.judul + ' — Foto ' + (fi + 1);
            var src = resolveAssetPath(f.foto_path);
            return '<button type="button" class="lap-modal-photo' + heroCls + '" data-modal-photo="' + fi + '" aria-label="Perbesar foto ' + (fi + 1) + '">' +
              '<img src="' + esc(src) + '" alt="' + esc(alt) + '" data-fallback-alt="' + esc(alt) + '">' + zoomSvg + '</button>';
          }).join('') +
          '</div>'
        : '';
      window.openModalHtml(
        '<div class="lap-meta"><span>' + esc(formatTanggal(l.tanggal)) + '</span>' +
        (fotos.length > 0 ? '<span>·</span><span>' + fotos.length + ' foto dokumentasi</span>' : '') + '</div>' +
        '<h2 style="margin:6px 0 10px">' + esc(l.judul) + '</h2>' +
        '<p style="white-space:pre-line;margin:0 0 12px">' + esc(l.ringkasan) + '</p>' +
        (l.rincian_dana ? '<div class="lap-modal-dana"><b>Rincian dana:</b> ' + esc(l.rincian_dana) + '</div>' : '') +
        galHtml
      );
      var modalInner = document.querySelector('#modal .modal-inner');
      if (modalInner) modalInner.classList.toggle('modal-wide', fotos.length > 0);
      attachFallbackHandlers(document.getElementById('modal-content'));
      document.querySelectorAll('[data-modal-photo]').forEach(function (pBtn) {
        pBtn.addEventListener('click', function () {
          openLightbox(fotos.map(function (f) {
            return { src: resolveAssetPath(f.foto_path), judul: l.judul, tanggal: l.tanggal };
          }), Number(pBtn.getAttribute('data-modal-photo')));
        });
      });
    }

    if (openGaleriBtn) {
      if (allGalleryPhotos.length > 0) {
        openGaleriBtn.classList.remove('hidden');
        openGaleriBtn.innerHTML =
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline;vertical-align:-2px;margin-right:6px" aria-hidden="true">' +
          '<path d="M18 22H4a2 2 0 0 1-2-2V6"/><path d="m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18"/><circle cx="12" cy="8" r="2"/><rect width="16" height="16" x="6" y="2" rx="2"/>' +
          '</svg>Lihat semua foto (' + allGalleryPhotos.length + ')';
        openGaleriBtn.onclick = function () { openLightbox(allGalleryPhotos, 0); };
      } else {
        openGaleriBtn.classList.add('hidden');
      }
    }

    function renderLaporanPage(scrollToSection) {
      var list = d.laporan || [];
      if (list.length === 0) {
        lapEl.innerHTML = '<div class="panel muted">Belum ada laporan kegiatan.</div>';
        if (lapPagEl) lapPagEl.innerHTML = '';
        return;
      }

      var totalPages = Math.max(1, Math.ceil(list.length / LAPORAN_PER_PAGE));
      if (laporanPage > totalPages) laporanPage = totalPages;
      if (laporanPage < 1) laporanPage = 1;
      var startIdx = (laporanPage - 1) * LAPORAN_PER_PAGE;
      var paged = list.slice(startIdx, startIdx + LAPORAN_PER_PAGE);

      lapEl.innerHTML = paged.map(function (l, pIdx) {
        var idx = startIdx + pIdx;
        var fotos = (l.fotos || []).filter(function (f) { return f && resolveAssetPath(f.foto_path); });
        var tglFmt = formatTanggal(l.tanggal);
        var mediaHtml = '';
        if (fotos.length > 0) {
          mediaHtml =
            '<div class="lap-slider" data-slider-card="' + idx + '">' +
            '<div class="lap-slider-track">' +
            fotos.map(function (f, fi) {
              var alt = l.judul + ' — Dokumentasi ' + (fi + 1);
              var src = resolveAssetPath(f.foto_path);
              return '<button type="button" class="lap-slider-slide" data-lap-photo="' + idx + ':' + fi + '" aria-label="Perbesar foto ' + (fi + 1) + ' dari ' + esc(l.judul) + '">' +
                '<img src="' + esc(src) + '" alt="' + esc(alt) + '" data-fallback-alt="' + esc(alt) + '"></button>';
            }).join('') +
            '</div>' +
            '<div class="lap-slider-scrim"><span class="lap-slider-label">' + esc(l.judul) + '</span><span class="lap-slider-date">' + esc(tglFmt) + '</span></div>' +
            (fotos.length > 1
              ? '<button type="button" class="lap-slider-arrow is-prev" data-slide-prev="' + idx + '" aria-label="Foto laporan sebelumnya">‹</button>' +
                '<button type="button" class="lap-slider-arrow is-next" data-slide-next="' + idx + '" aria-label="Foto laporan berikutnya">›</button>' +
                '<div class="lap-slider-dots" aria-label="Pilih foto laporan">' +
                fotos.map(function (_, fi) {
                  return '<button type="button" class="lap-slider-dot ' + (fi === 0 ? 'is-active' : '') + '" data-slide-dot="' + idx + ':' + fi + '" aria-label="Foto ' + (fi + 1) + '"></button>';
                }).join('') +
                '</div>'
              : '') +
            '</div>';
        }
        return (
          '<article class="card lap-card">' +
          mediaHtml +
          '<div class="lap-card-body">' +
          '<div class="lap-meta"><span>' + esc(tglFmt) + '</span>' +
          (fotos.length > 0 ? '<span>·</span><span>' + fotos.length + ' foto</span>' : '') +
          '</div>' +
          '<h3>' + esc(l.judul) + '</h3>' +
          '<p class="muted lap-excerpt">' + esc(l.ringkasan) + '</p>' +
          '<div class="lap-card-actions">' +
          '<button class="btn alt sm" type="button" data-lap-idx="' + idx + '">Lihat laporan</button>' +
          '</div></div></article>'
        );
      }).join('');

      attachFallbackHandlers(lapEl);

      var cardSlides = {};
      function setCardSlide(cardIdx, targetIdx, total) {
        var next = ((targetIdx % total) + total) % total;
        cardSlides[cardIdx] = next;
        var cardEl = lapEl.querySelector('[data-slider-card="' + cardIdx + '"]');
        if (!cardEl) return;
        var track = cardEl.querySelector('.lap-slider-track');
        if (track) track.style.transform = 'translate3d(-' + (next * 100) + '%, 0, 0)';
        cardEl.querySelectorAll('.lap-slider-dot').forEach(function (dot, di) {
          dot.classList.toggle('is-active', di === next);
        });
      }

      lapEl.querySelectorAll('[data-slide-prev]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var cIdx = Number(btn.getAttribute('data-slide-prev'));
          var total = (d.laporan[cIdx]?.fotos || []).length;
          if (total > 1) setCardSlide(cIdx, (cardSlides[cIdx] || 0) - 1, total);
        });
      });

      lapEl.querySelectorAll('[data-slide-next]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var cIdx = Number(btn.getAttribute('data-slide-next'));
          var total = (d.laporan[cIdx]?.fotos || []).length;
          if (total > 1) setCardSlide(cIdx, (cardSlides[cIdx] || 0) + 1, total);
        });
      });

      lapEl.querySelectorAll('[data-slide-dot]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var parts = btn.getAttribute('data-slide-dot').split(':');
          var cIdx = Number(parts[0]);
          var total = (d.laporan[cIdx]?.fotos || []).length;
          if (total > 1) setCardSlide(cIdx, Number(parts[1]), total);
        });
      });

      lapEl.querySelectorAll('[data-lap-photo]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parts = btn.getAttribute('data-lap-photo').split(':');
          var lap = (cachedBootstrap.laporan || [])[Number(parts[0])];
          var validFotos = (lap && lap.fotos ? lap.fotos : []).filter(function (f) { return f && resolveAssetPath(f.foto_path); });
          if (!lap || validFotos.length === 0) return;
          openLightbox(validFotos.map(function (f) {
            return { src: resolveAssetPath(f.foto_path), judul: lap.judul, tanggal: lap.tanggal };
          }), Number(parts[1]));
        });
      });

      lapEl.querySelectorAll('[data-lap-idx]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var l = (cachedBootstrap.laporan || [])[Number(btn.getAttribute('data-lap-idx'))];
          openLaporanModal(l);
        });
      });

      if (lapPagEl) {
        var showingEnd = Math.min(list.length, startIdx + LAPORAN_PER_PAGE);
        var controlsHtml = '';
        if (totalPages > 1) {
          var numsHtml = '';
          for (var pNum = 1; pNum <= totalPages; pNum++) {
            var isAct = pNum === laporanPage;
            numsHtml += '<button type="button" class="lap-page-btn is-num ' + (isAct ? 'is-active' : '') + '" data-lap-page="' + pNum + '" aria-label="Halaman ' + pNum + '"' + (isAct ? ' aria-current="page"' : '') + '>' + pNum + '</button>';
          }
          controlsHtml =
            '<div class="lap-pagination-controls">' +
            '<button type="button" class="lap-page-btn" id="lap-page-prev" aria-label="Halaman sebelumnya"' + (laporanPage <= 1 ? ' disabled' : '') + '>‹ Sebelumnya</button>' +
            '<div class="lap-page-numbers">' + numsHtml + '</div>' +
            '<button type="button" class="lap-page-btn" id="lap-page-next" aria-label="Halaman berikutnya"' + (laporanPage >= totalPages ? ' disabled' : '') + '>Berikutnya ›</button>' +
            '</div>';
        }
        lapPagEl.innerHTML =
          '<div class="lap-pagination" aria-label="Navigasi halaman laporan">' +
          '<span class="lap-pagination-info muted">Menampilkan ' + (startIdx + 1) + '–' + showingEnd + ' dari ' + list.length + ' laporan</span>' +
          controlsHtml +
          '</div>';

        document.getElementById('lap-page-prev')?.addEventListener('click', function () {
          if (laporanPage > 1) { laporanPage -= 1; renderLaporanPage(true); }
        });
        document.getElementById('lap-page-next')?.addEventListener('click', function () {
          if (laporanPage < totalPages) { laporanPage += 1; renderLaporanPage(true); }
        });
        lapPagEl.querySelectorAll('[data-lap-page]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            laporanPage = Number(btn.getAttribute('data-lap-page'));
            renderLaporanPage(true);
          });
        });
      }

      if (scrollToSection) {
        document.getElementById('laporan')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    renderLaporanPage(false);

    // 9. Program Dana Sosial
    var infaqWrap = document.getElementById('target-sedekah');
    var infaqList = d.target_sedekah || [];
    if (infaqList.length === 0) {
      infaqWrap.innerHTML = '<div class="panel muted">Program dana sosial belum tersedia.</div>';
    } else {
      var t = infaqList[0];
      var terkumpul = Number(t.terkumpul ?? t.terkumpul_awal ?? 0);
      var target = Number(t.nominal_target || 0);
      var hasTarget = target > 0;
      var pct = hasTarget ? Math.min(100, Math.round((terkumpul / target) * 100)) : 0;
      infaqWrap.innerHTML =
        '<div class="panel">' +
        '<span class="date">' + esc(t.label || 'Dana Sosial') + '</span>' +
        '<h3 style="margin:6px 0">' + esc(t.tujuan) + '</h3>' +
        '<p class="muted" style="margin:0 0 10px">' + esc(t.deskripsi) + '</p>' +
        (hasTarget ? '<div class="bar"><i style="width:' + pct + '%"></i></div>' : '') +
        '<small class="muted" style="display:block;margin-bottom:12px">' +
        (hasTarget
          ? formatRupiah(terkumpul) + ' / ' + formatRupiah(target) + ' (' + pct + '%)'
          : 'Terkumpul ' + formatRupiah(terkumpul)) +
        '</small>' +
        '<button class="btn sm" type="button" id="btn-infaq-now">Dana Sosial sekarang</button>' +
        '</div>';

      document.getElementById('btn-infaq-now')?.addEventListener('click', function () {
        openInfaqModal(t);
      });
    }

    // 10. Informasi & Gambar QRIS Pembayaran
    var pb = d.pengaturan_bayar || {};
    var qrisSrc = resolveAssetPath(pb.qris_path);
    document.getElementById('cara-bayar').innerHTML =
      '<b>Pembayaran via QRIS</b> · a.n. ' + esc(pb.atas_nama || '') +
      '<br><span>' + esc(pb.catatan || '') + '</span>' +
      (qrisSrc
        ? '<div style="margin-top:10px"><img src="' + esc(qrisSrc) + '" alt="QRIS Pembayaran" style="max-width:180px;border-radius:8px;border:1px solid var(--line)"></div>'
        : '<div class="muted" style="margin-top:8px;font-size:13px">Gambar QRIS belum diunggah oleh bendahara.</div>');
    attachFallbackHandlers(document);
  }

  function setReplyBox(el, ok, htmlOrText, isHtml) {
    if (!el) return;
    el.classList.remove('hidden', 'is-ok', 'is-err');
    el.classList.add(ok ? 'is-ok' : 'is-err');
    if (isHtml) {
      el.innerHTML = htmlOrText;
    } else {
      el.textContent = htmlOrText;
    }
  }

  /**
   * Membuka modal formulir konfirmasi Dana Sosial.
   */
  function openInfaqModal(target) {
    window.openModalHtml(
      '<h2 style="margin:0 0 10px">Dana Sosial</h2>' +
      '<form id="form-infaq-modal" class="pub-form" novalidate>' +
      '<label>Nama pengirim</label>' +
      '<input name="nama_pengirim" placeholder="Hamba Allah">' +
      '<label>Nominal (Rp)</label>' +
      '<input name="nominal" type="number" inputmode="numeric" min="1000" placeholder="Minimal 1000" required>' +
      '<label>Doa / catatan (opsional)</label>' +
      '<textarea name="doa" rows="3"></textarea>' +
      '<label>Bukti transfer <span style="color:#991b1b;font-weight:700">*</span></label>' +
      '<input name="bukti" type="file" accept="image/*,.pdf" required>' +
      '<button class="btn" type="submit">Kirim konfirmasi dana sosial</button>' +
      '</form>' +
      '<div id="infaq-msg" class="reply hidden" role="status"></div>'
    );

    var form = document.getElementById('form-infaq-modal');
    var nomInput = form?.querySelector('input[name="nominal"]');
    nomInput?.addEventListener('wheel', function () {
      nomInput.blur();
    });

    form?.addEventListener('submit', async function (e) {
      e.preventDefault();
      var msgEl = document.getElementById('infaq-msg');
      var submitBtn = form.querySelector('button[type="submit"]');
      var rawNom = (nomInput?.value || '').trim();
      var nomVal = Number(rawNom);
      if (!rawNom || !Number.isFinite(nomVal) || nomVal < 1000) {
        setReplyBox(msgEl, false, 'Nominal dana sosial tidak sesuai. Masukkan angka minimal Rp1.000.', false);
        return;
      }

      var fileInput = form.querySelector('input[name="bukti"]');
      var file = fileInput?.files?.[0];
      if (!file) {
        setReplyBox(msgEl, false, 'Bukti transfer wajib diunggah (format gambar JPG/PNG/WEBP/GIF atau PDF).', false);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setReplyBox(msgEl, false, 'Ukuran file bukti transfer maksimal 5 MB.', false);
        return;
      }

      var namaKirim = form.querySelector('input[name="nama_pengirim"]').value.trim() || 'Hamba Allah';
      var okConfirm = await askConfirm({
        title: 'Konfirmasi Kirim Dana Sosial',
        message:
          'Kirim konfirmasi ' + (target.tujuan || 'Dana Sosial') +
          ' atas nama ' + namaKirim +
          ' sebesar ' + formatRupiah(Math.round(nomVal)) + '?\nPastikan nominal dan bukti transfer sudah sesuai.',
        confirmLabel: 'Ya, kirim',
        cancelLabel: 'Periksa lagi',
      });
      if (!okConfirm) return;

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Mengirim...';
      }
      try {
        var buktiData = await fileToDataUrl(file);
        var res = await fetch('api/public.php?action=bayar_infaq', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            donate_csrf: window.KARTAR_DONATE_CSRF,
            csrf: window.KARTAR_CSRF,
            target_id: target.id,
            nama_pengirim: form.querySelector('input[name="nama_pengirim"]').value.trim() || 'Hamba Allah',
            nominal: Math.round(nomVal),
            doa: form.querySelector('textarea[name="doa"]').value.trim(),
            bukti_data: buktiData,
          }),
        });
        var j = await readJsonSafe(res);
        setReplyBox(
          msgEl,
          Boolean(j.ok),
          j.message || (j.ok ? 'Konfirmasi dana sosial berhasil dikirim.' : 'Input tidak sesuai, gagal mengirim konfirmasi.'),
          false
        );
        if (j.ok) {
          form.reset();
          loadBootstrap();
        }
      } catch (err) {
        setReplyBox(msgEl, false, (err && err.message) || 'Gagal memproses berkas bukti transfer.', false);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Kirim konfirmasi dana sosial';
        }
      }
    });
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

  // Event handler form kirim pengaduan warga
  document.getElementById('form-aduan')?.addEventListener('submit', async function (e) {
    e.preventDefault();
    var box = document.getElementById('aduan-result');
    var submitBtn = e.target.querySelector('button[type="submit"]');
    var jenis = document.getElementById('jenis-aduan').value.trim();
    var lokasi = document.getElementById('lokasi-aduan').value.trim();
    var isi = document.getElementById('isi-aduan').value.trim();
    var kontak = document.getElementById('kontak-aduan').value.trim();

    if (!jenis) {
      setReplyBox(box, false, 'Jenis masalah wajib diisi.', false);
      return;
    }
    if (jenis.length > 60) {
      setReplyBox(box, false, 'Jenis masalah maksimal 60 karakter.', false);
      return;
    }
    if (!lokasi) {
      setReplyBox(box, false, 'Lokasi kejadian wajib diisi.', false);
      return;
    }
    if (!isi) {
      setReplyBox(box, false, 'Penjelasan pengaduan wajib diisi.', false);
      return;
    }
    if (!kontak) {
      setReplyBox(box, false, 'Nomor WhatsApp wajib diisi agar hasil pengaduan dapat dikirimkan kepada Anda.', false);
      return;
    }
    if (!/^\+?[0-9\s-]{8,18}$/.test(kontak)) {
      setReplyBox(box, false, 'Format nomor WhatsApp tidak sesuai. Gunakan angka minimal 8 digit (contoh: 08123456789).', false);
      return;
    }

    var okConfirm = await askConfirm({
      title: 'Konfirmasi Kirim Pengaduan',
      message:
        'Kirim pengaduan "' + jenis + '" di ' + lokasi + '?\n' +
        'Tindak lanjut akan disampaikan ke nomor WhatsApp ' + kontak + '.',
      confirmLabel: 'Ya, kirim',
      cancelLabel: 'Periksa lagi',
    });
    if (!okConfirm) return;

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Mengirim...';
    }
    try {
      var res = await fetch('api/public.php?action=pengaduan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csrf: window.KARTAR_CSRF,
          jenis: jenis,
          lokasi: lokasi,
          isi: isi,
          kontak: kontak,
        }),
      });
      var j = await readJsonSafe(res);
      if (j.ok) {
        setReplyBox(
          box,
          true,
          '<div>' + esc(j.message || 'Pengaduan berhasil dikirim. Hasil dan tindak lanjut akan disampaikan melalui WhatsApp.') + '</div>' +
          '<div>Nomor referensi: ' + esc(j.kode_tiket) + '</div>' +
          '<div>WhatsApp tujuan: ' + esc(kontak) + '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px">' +
          '<span>Status:</span>' + aduanStatusBadgeHtml((j.data && j.data.status) || 'Baru') +
          '</div>',
          true
        );
        e.target.reset();
      } else {
        setReplyBox(box, false, j.message || 'Pengaduan gagal dikirim. Periksa kembali isian Anda.', false);
      }
    } catch (err) {
      setReplyBox(box, false, (err && err.message) ? err.message : 'Gagal mengirim pengaduan.', false);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Kirim pengaduan';
      }
    }
  });

  // Toggle menu navigasi mobile
  (function initMobileNav() {
    var toggle = document.getElementById('pub-nav-toggle');
    var menu = document.getElementById('pub-menu');
    var header = document.querySelector('.pub-header');
    if (!toggle || !menu) return;

    function setOpen(open) {
      menu.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Tutup menu navigasi' : 'Buka menu navigasi');
    }

    toggle.addEventListener('click', function () {
      setOpen(!menu.classList.contains('is-open'));
    });

    menu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        setOpen(false);
      });
    });

    document.addEventListener('click', function (e) {
      if (header && !header.contains(e.target) && menu.classList.contains('is-open')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) {
        setOpen(false);
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 860 && menu.classList.contains('is-open')) {
        setOpen(false);
      }
    });
  })();

  // Muat data awal saat halaman selesai dibuka
  loadBootstrap();
})();
