// ui.js — pembantu TAMPILAN saja (ikon, navigasi bawah, ilustrasi). Tidak menyentuh data/backend.
const IKON = {
  home:'<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6"/>',
  teach:'<path d="M12 4l10 5-10 5L2 9zM6 12v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
  book:'<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5zM8 7h8M8 11h6"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  sync:'<path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M18 2v4h-4M6 22v-4h4"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  set:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
  dl:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  ok:'<path d="M5 12l5 5 9-10"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  back:'<path d="M15 5l-7 7 7 7"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  out:'<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  warn:'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/>'
};
function ic(n, s) { s = s || 20; return '<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+IKON[n]+'</svg>'; }
// Teks rentang hafalan, mendukung dua surah. Hasilnya teks biasa (pemanggil wajib esc()).
// Contoh: "Al-Baqarah 10–20" atau "Al-Baqarah 250 – Ali Imran 10".
function teksRentangAyat(r) {
  if (!r || !r.surah) return '—';
  const a1 = r.ayat_mulai, a2 = r.ayat_selesai != null ? r.ayat_selesai : r.ayat_akhir;
  const adaA1 = a1 !== null && a1 !== undefined && a1 !== '', adaA2 = a2 !== null && a2 !== undefined && a2 !== '';
  if (r.surah_selesai && String(r.surah_selesai).toLowerCase() !== String(r.surah).toLowerCase()) {
    return r.surah + (adaA1 ? ' ' + a1 : '') + ' – ' + r.surah_selesai + (adaA2 ? ' ' + a2 : '');
  }
  return r.surah + (adaA1 ? ' ' + a1 : '') + (adaA2 ? '–' + a2 : '');
}
function esc(t) { return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
async function cetakLaporanDenganLogo() {
  const logo = document.querySelector('#print-report .print-report-header img');
  if (!logo) throw new Error('Logo laporan tidak ditemukan.');
  if (!logo.complete) {
    await new Promise((resolve, reject) => {
      logo.addEventListener('load', resolve, { once: true });
      logo.addEventListener('error', () => reject(new Error('Logo laporan gagal dimuat.')), { once: true });
    });
  }
  if (!logo.naturalWidth) throw new Error('Logo laporan gagal dimuat.');
  if (typeof logo.decode === 'function') await logo.decode();
  window.print();
}
function inisial(nama) { const p = String(nama || '?').trim().split(/\s+/); return (p[0][0] + (p.length > 1 ? p[p.length-1][0] : '')).toUpperCase(); }
const NAMA_BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function tglPanjang(d) { return new Intl.DateTimeFormat('id-ID', { weekday:'long', day:'numeric', month:'short', year:'numeric' }).format(d || new Date()); }
const SKYLINE = '<svg class="sky" viewBox="0 0 330 100" width="330" height="100" aria-hidden="true"><g fill="rgba(255,255,255,.14)"><rect x="10" y="58" width="58" height="42" rx="3"/><rect x="262" y="64" width="58" height="36" rx="3"/><path d="M118 100V66a47 47 0 0 1 94 0v34z"/><rect x="161" y="8" width="8" height="14" rx="2"/><rect x="84" y="28" width="10" height="72"/><path d="M82 28l7-15 7 15z"/><rect x="236" y="28" width="10" height="72"/><path d="M234 28l7-15 7 15z"/><rect x="100" y="86" width="130" height="14"/></g><g fill="rgba(255,255,255,.26)"><rect x="150" y="76" width="30" height="24" rx="15"/><rect x="24" y="70" width="8" height="12" rx="2"/><rect x="42" y="70" width="8" height="12" rx="2"/><rect x="276" y="74" width="8" height="12" rx="2"/><rect x="296" y="74" width="8" height="12" rx="2"/></g><circle cx="165" cy="5" r="4" fill="#E6D49A"/></svg>';
const MENU = {
  Admin:[['dashboard-admin.html','home','Beranda'],['kelola-santri.html','users','Santri'],['input-setoran.html','plus','Catat','fab'],['laporan.html','chart','Laporan'],['pemberitahuan.html','bell','Notifikasi']],
  Ustadz:[['dashboard-ustadz.html','home','Beranda'],['mutabaah.html','book','Mutabaah'],['input-setoran.html','plus','Catat','fab'],['laporan.html','chart','Laporan'],['pemberitahuan.html','bell','Notifikasi']],
  Santri:[['dashboard-santri.html','home','Beranda'],['mutabaah.html','book','Mutabaah'],['profil-santri.html','user','Profil'],['pemberitahuan.html','bell','Notifikasi']]
};
let permintaanBadgePemberitahuan = 0;

function renderNav(aktif) {
  const s = ambilSesi(); const el = document.getElementById('nav');
  if (!s || !el) return;
  const brand = '<div class="sidebar-brand"><img src="icon-192.png" alt=""><span class="sidebar-brand-copy"><strong>SITAS</strong><small>Pondok Pesantren Darussalam Cigunder</small></span></div>';
  el.innerHTML = brand + (MENU[s.role] || []).map(m => {
    const badge = s.role === 'Santri' && m[0] === 'pemberitahuan.html'
      ? '<span class="nav-badge" id="badge-pemberitahuan" role="status" aria-live="polite"></span>'
      : '';
    const kelas = (m[0] === aktif ? 'on' : '') + (m[3] === 'fab' ? ' fab-item' : '');
    return '<a href="'+m[0]+'" class="'+kelas.trim()+'" aria-label="'+m[2]+'"'+(m[0] === aktif ? ' aria-current="page"' : '')+'><span class="pill">'+ic(m[1], m[3] === 'fab' ? 26 : 22)+badge+'</span><span class="lbl">'+m[2]+'</span></a>';
  }).join('');
  if (s.role === 'Santri') perbaruiBadgePemberitahuan(s);
}

function kunciPemberitahuanDilihat(sesi) {
  return 'pemberitahuan_dilihat_' + sesi.authUserId;
}

function tandaiPemberitahuanDilihat(sesi) {
  if (!sesi || sesi.role !== 'Santri') return;

  permintaanBadgePemberitahuan += 1;
  const badge = document.getElementById('badge-pemberitahuan');
  if (badge) {
    badge.textContent = '0';
    badge.title = '0 pemberitahuan belum dilihat';
    badge.setAttribute('aria-label', badge.title);
    badge.style.display = 'none';
  }
  const dot = document.getElementById('hk-dot');
  if (dot) dot.hidden = true;
}

async function perbaruiBadgePemberitahuan(sesi) {
  const badge = document.getElementById('badge-pemberitahuan');
  if (!badge || !sesi || sesi.role !== 'Santri') return;

  const permintaan = ++permintaanBadgePemberitahuan;
  const key = kunciPemberitahuanDilihat(sesi);
  let terakhirDilihat = localStorage.getItem(key);
  if (terakhirDilihat && !Number.isFinite(Date.parse(terakhirDilihat))) {
    localStorage.removeItem(key);
    terakhirDilihat = null;
  }
  let query = supabaseClient.from('pemberitahuan').select('id', { count: 'exact', head: true });
  // dibuat_pada di database berketelitian mikrodetik, sedangkan cap waktu di perangkat dibulatkan ke milidetik.
  // Tanpa tambahan 1 ms, pemberitahuan terbaru selalu dianggap belum dilihat (badge macet di 1).
  if (terakhirDilihat) query = query.gt('dibuat_pada', new Date(Date.parse(terakhirDilihat) + 1).toISOString());
  const { count, error } = await query;
  if (permintaan !== permintaanBadgePemberitahuan) return;

  const dot = document.getElementById('hk-dot');
  if (error) {
    console.error('Gagal menghitung pemberitahuan yang belum dilihat:', error.message);
    badge.textContent = '!';
    badge.title = 'Pemberitahuan belum dapat diperiksa';
    badge.setAttribute('aria-label', 'Pemberitahuan belum dapat diperiksa');
    badge.style.display = 'flex';
    if (dot) dot.hidden = false;
    return;
  }

  const belumDilihat = count || 0;
  badge.textContent = String(belumDilihat);
  badge.title = belumDilihat + ' pemberitahuan belum dilihat';
  badge.setAttribute('aria-label', badge.title);
  badge.style.display = belumDilihat ? 'flex' : 'none';
  if (dot) dot.hidden = belumDilihat === 0;
}
function hiasHalaman() {
  // gerak masuk halaman hanya sekali; dilepas agar pembaruan data tidak mengulang animasi
  document.body.classList.add('masuk'); setTimeout(() => document.body.classList.remove('masuk'), 1300);
  document.querySelectorAll('[data-sky]').forEach(e => e.insertAdjacentHTML('afterbegin', SKYLINE));
  document.querySelectorAll('[data-logo]').forEach(e => e.outerHTML = '<div class="logo-mark" aria-hidden="true"><img src="icon-192.png" alt=""></div>');
  document.querySelectorAll('[data-ic]').forEach(e => e.innerHTML = ic(e.dataset.ic, +e.dataset.s || 18) + e.innerHTML);
  profilHeader();
  if (document.getElementById('nav')) { tampilSplash(); tawarkanPasang(); mulaiSinkronLatarBelakang(); }
}

// ===== Lambang aplikasi =====
function logoSvg(s) {
  return '<svg width="'+s+'" height="'+s+'" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4c10 8 20 13 20 28 0 11-9 20-20 20S12 43 12 32C12 17 22 12 32 4z" fill="#0B5A5E"/><path d="M32 4l1.6 5h-3.2z" fill="#E6D49A"/><path d="M19 33c4.5-2.3 9-2.3 13 .9 4-3.2 8.5-3.2 13-.9v13c-4.500-2.300-9-2.300-13 .9-4-3.200-8.500-3.200-13-.9z" fill="#FBF6E8"/><path d="M32 34v13" stroke="#0B5A5E" stroke-width="1.5"/></svg>';
}

// ===== Dialog =====
function tampilDialog(isi) {
  const lama = document.getElementById('dlg-layer'); if (lama) lama.remove();
  const el = document.createElement('div');
  el.id = 'dlg-layer'; el.className = 'dlg-layer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = '<div class="dlg">' + isi + '</div>';
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-tutup]')) el.remove(); });
  document.body.appendChild(el);
  return el;
}
function konfirmasiKeluar() {
  const el = tampilDialog('<div class="dlg-ic">' + ic('out', 30) + '</div><h3>Keluar dari Akun?</h3><p>Apakah Anda yakin ingin keluar dari akun ini?</p><div class="dlg-act two"><button type="button" class="dlg-batal" data-tutup>Batal</button><button type="button" class="dlg-keluar" id="dlg-keluar">' + ic('out', 18) + 'Keluar</button></div>');
  el.querySelector('#dlg-keluar').addEventListener('click', () => { logout(); });
}

// ===== Header beranda (krem-emas): avatar, nama, lonceng, lencana peran dan status =====
function profilHeader() {
  const hero = document.querySelector('.hero');
  const h1 = document.getElementById('nama-user');
  if (!hero || !h1 || hero.classList.contains('hero-k')) return;
  let sesi = null; try { sesi = ambilSesi(); } catch (e) {}
  const eyebrow = hero.querySelector('.eyebrow'), sub = hero.querySelector('.hero-sub'), sync = hero.querySelector('.sync');
  const peran = sesi && sesi.role ? sesi.role : '';
  const teksNama = () => { const t = h1.textContent.trim(); return t && t !== '\u2014' ? t : (sesi && sesi.nama ? sesi.nama : 'TD'); };
  hero.classList.add('hero-k');
  const logo = hero.querySelector('[data-logo], .logo-mark'); if (logo) logo.remove();
  const hin = hero.querySelector('.hero-in');
  const top = document.createElement('div'); top.className = 'hk-top';
  const identityHtml = hero.hasAttribute('data-dashboard-logo')
    ? '<img class="hk-logo" src="icon-192.png" alt="Logo SITAS">'
    : '<div class="hk-av" id="hk-av" aria-hidden="true">' + esc(inisial(teksNama())) + '</div>';
  top.innerHTML = identityHtml + '<div class="hk-nama"></div>'
    + '<a class="hk-bell" href="pemberitahuan.html" aria-label="Pemberitahuan">' + ic('bell', 22) + '<span class="hk-dot" id="hk-dot" hidden></span></a>';
  const nm = top.querySelector('.hk-nama'); if (eyebrow) nm.appendChild(eyebrow); nm.appendChild(h1);
  hero.insertBefore(top, hero.firstChild);
  const bawah = document.createElement('div'); bawah.className = 'hk-bot';
  if (sync) {
    const tgl = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });
    if (peran) bawah.innerHTML = '<span class="hk-chip">' + esc(peran) + '</span>';
    bawah.appendChild(sync);
    nm.insertAdjacentHTML('beforeend', '<div class="hk-tgl">' + esc(tgl) + '</div>');
    if (sub) sub.style.display = 'none';
  } else if (sub) { bawah.appendChild(sub); }
  hero.appendChild(bawah);
  if (hin && !hin.children.length) hin.remove();
  const avatar = document.getElementById('hk-av');
  if (avatar) new MutationObserver(() => { avatar.textContent = inisial(teksNama()); }).observe(h1, { childList: true, characterData: true, subtree: true });
  // titik merah di lonceng kalau ada pemberitahuan baru (membaca lencana di menu bawah, jika ada)
  const dot = () => { const b = document.querySelector('.nav-badge'); const d = document.getElementById('hk-dot'); if (d) d.hidden = !(b && b.textContent.trim() && b.textContent.trim() !== '0'); };
  setTimeout(dot, 800); setTimeout(dot, 2500);
  // Ustadz/Admin tidak punya lencana di menu: hitung sendiri pemberitahuan yang belum dilihat
  (async () => {
    try {
      const sesi = await ambilSesi();
      if (!sesi || sesi.role === 'Santri') return;
      const key = kunciPemberitahuanDilihat(sesi);
      const terakhir = localStorage.getItem(key);
      let q = supabaseClient.from('pemberitahuan').select('id', { count: 'exact', head: true });
      if (terakhir && Number.isFinite(Date.parse(terakhir))) q = q.gt('dibuat_pada', terakhir);
      const { count, error } = await q;
      const d = document.getElementById('hk-dot');
      if (d && !error) d.hidden = !count;
    } catch (e) {}
  })();
}

// ===== Layar pembuka (sekali per sesi browser) =====
function tampilSplash() {
  try { if (sessionStorage.getItem('splash_tampil')) return; sessionStorage.setItem('splash_tampil', '1'); } catch (e) { return; }
  if (document.getElementById('splash')) return;
  const el = document.createElement('div'); el.id = 'splash'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="sp-arch"><svg viewBox="0 0 200 300" preserveAspectRatio="none"><path d="M6 300V150C6 100 56 88 100 22C144 88 194 100 194 150V300" fill="rgba(255,253,248,.55)" stroke="#C9A44C" stroke-width="2"/></svg>'
    + '<div class="sp-in"><img class="sp-logo" src="icon-512.png" alt=""><h1>SITAS</h1><p>Pondok Pesantren Darussalam Cigunder</p><div class="sp-bar"><i></i></div><small>Memuat aplikasi...</small></div></div>';
  document.body.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, 1300);
}

// ===== Ajakan "Tambahkan ke Layar Utama" =====
let promptPasang = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptPasang = e;
  const tombol = document.getElementById('dlg-pasang'); if (tombol) tombol.textContent = 'Pasang Sekarang';
});
window.addEventListener('appinstalled', () => { promptPasang = null; });
function tawarkanPasang() {
  if (!document.getElementById('nama-user')) return;               // hanya di beranda
  const mandiri = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  let sudah = false; try { sudah = Date.now() - Number(localStorage.getItem('pwa_info_dilihat') || 0) < 86400000; } catch (e) {}
  if (mandiri || sudah) return;
  setTimeout(() => {
    const el = tampilDialog('<button type="button" class="dlg-x" data-tutup aria-label="Tutup">' + ic('plus', 18) + '</button>'
      + '<div class="dlg-app"><img src="icon-192.png" alt="Ikon SITAS"></div>'
      + '<h3>Tambahkan ke Layar Utama</h3><p>Agar lebih mudah diakses, Anda bisa menyimpan aplikasi ini ke layar utama ponsel Anda.</p>'
      + '<ol class="dlg-steps"><li><b>1</b>Ketuk menu di browser</li><li><b>2</b>Pilih “Tambahkan ke Layar Utama”</li><li><b>3</b>Ikon aplikasi akan muncul di beranda</li></ol>'
      + '<div class="dlg-act"><button type="button" class="btn dlg-ok" id="dlg-pasang">' + (promptPasang ? 'Pasang Sekarang' : 'Mengerti') + '</button></div>');
    try { localStorage.setItem('pwa_info_dilihat', String(Date.now())); } catch (e) {}
    el.querySelector('#dlg-pasang').addEventListener('click', () => { if (promptPasang) { promptPasang.prompt(); } el.remove(); });
  }, 2200);
}
// status sinkronisasi di header (membaca antrean lokal yang sudah ada; tidak mengubahnya)
function teksSinkron() {
  const sesi = ambilSesi();
  let n = 0;
  if (sesi && sesi.ustadzId) {
    try {
      const antrean = JSON.parse(localStorage.getItem(keyAntrianAkun(sesi)) || '[]');
      if (!Array.isArray(antrean)) throw new Error('Invalid local queue.');
      n = antrean.length;
    } catch (e) {
      return 'Antrean lokal tidak dapat dibaca';
    }
  }
  if (!navigator.onLine) return 'Offline · ' + n + ' setoran menunggu dikirim';
  return n > 0 ? 'Online · ' + n + ' setoran menunggu dikirim' : 'Online · semua data tersinkron';
}
document.addEventListener('DOMContentLoaded', hiasHalaman);

// Menyiapkan daftar santri untuk pencatatan offline: setiap kali Admin atau Ustadz membuka
// halaman saat online, daftar nama santri disimpan di perangkat (tidak perlu membuka form setoran dulu).
async function siapkanDaftarSantriOffline() {
  try {
    if (!navigator.onLine || typeof ambilSesi !== 'function' || typeof supabaseClient === 'undefined') return;
    const sesi = ambilSesi();
    if (!sesi || !['Admin', 'Ustadz'].includes(sesi.role)) return;
    const hasil = await supabaseClient.from('santri').select('id, kode, nama').order('nama');
    if (!hasil.error && Array.isArray(hasil.data) && hasil.data.length) {
      localStorage.setItem('daftar_santri_cache', JSON.stringify(hasil.data));
    }
  } catch (e) {}
}
document.addEventListener('DOMContentLoaded', () => setTimeout(siapkanDaftarSantriOffline, 1500));

function nomorWa(nomor) {
    let angka = String(nomor || '').replace(/\D/g, '');
    if (angka.startsWith('0')) angka = '62' + angka.slice(1);
    else if (angka.startsWith('8')) angka = '62' + angka;
    return /^\d{8,15}$/.test(angka) ? angka : '';
}

function tautanWa(nomor, pesanWa, label) {
    const angka = nomorWa(nomor);
    if (!angka) return '';
    return '<a class="chip" target="_blank" rel="noopener noreferrer" href="https://wa.me/' + angka + '?text=' + encodeURIComponent(pesanWa) + '">' + label + '</a>';
}
// Samakan tampilan grafik dengan tema
if (typeof Chart !== 'undefined') { Chart.defaults.font.family = "'Plus Jakarta Sans',system-ui,sans-serif"; Chart.defaults.color = '#4A6666'; }

// ===== Pemberitahuan singkat (toast) =====
function tampilToast(teks, jenis) {
  let wadah = document.getElementById('toast-wadah');
  if (!wadah) {
    wadah = document.createElement('div'); wadah.id = 'toast-wadah';
    wadah.setAttribute('role', 'status'); wadah.setAttribute('aria-live', 'polite');
    document.body.appendChild(wadah);
  }
  const t = document.createElement('div'); t.className = 'toast ' + (jenis || ''); t.textContent = teks;
  wadah.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, jenis === 'peringatan' ? 12000 : 6000);
}

// ===== Sinkron draft offline di semua halaman Admin/Ustadz =====
function beritahuHasilSinkron(h) {
  if (!h || h.dilewati || h.kosong) return;
  const bagian = [];
  if (h.terkirim) bagian.push(h.terkirim + ' setoran offline berhasil dikirim');
  if (h.duplikat) bagian.push(h.duplikat + ' dilewati karena santri itu sudah punya setoran Ziyadah/Murajaah yang sama di server (lihat halaman Draft)');
  const menunggu = (h.sisa || 0) - (h.ditahan || 0);
  if (menunggu > 0 && h.galat) bagian.push(menunggu + ' belum terkirim: ' + (typeof pesanServerRamah === 'function' ? pesanServerRamah(h.galat) : h.galat));
  if (h.ditahan) bagian.push(h.ditahan + ' draft ditahan karena berulang kali ditolak server (buka halaman Draft untuk memeriksa atau membuangnya)');
  if (!bagian.length) return;
  const teks = bagian.join('. ') + '.';
  // pemberitahuan yang sama tidak diulang tiap 30 detik
  if (teks === window.__toastSinkronTerakhir && !(h.terkirim || h.duplikat)) return;
  window.__toastSinkronTerakhir = teks;
  tampilToast(teks, (h.sisa || h.duplikat) ? 'peringatan' : 'sukses');
}
function mulaiSinkronLatarBelakang() {
  if (window.__sinkronLatarBelakang) return;
  if (typeof sinkronAntrianBersama !== 'function' || typeof ambilSesi !== 'function') return;
  const s = ambilSesi();
  if (!s || !['Admin', 'Ustadz'].includes(s.role)) return;
  window.__sinkronLatarBelakang = true;
  const jalan = async () => { try { beritahuHasilSinkron(await sinkronAntrianBersama()); } catch (e) {} };
  window.addEventListener('online', jalan);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') jalan(); });
  setInterval(jalan, 30000);
  jalan();
}
