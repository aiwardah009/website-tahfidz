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
  ok:'<path d="M5 12l5 5 9-10"/>'
};
function ic(n, s) { s = s || 20; return '<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+IKON[n]+'</svg>'; }
function esc(t) { return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function inisial(nama) { const p = String(nama || '?').trim().split(/\s+/); return (p[0][0] + (p.length > 1 ? p[p.length-1][0] : '')).toUpperCase(); }
const NAMA_BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function tglPanjang(d) { return new Intl.DateTimeFormat('id-ID', { weekday:'long', day:'numeric', month:'short', year:'numeric' }).format(d || new Date()); }
const SKYLINE = '<svg class="sky" viewBox="0 0 330 100" width="330" height="100" aria-hidden="true"><g fill="rgba(255,255,255,.14)"><rect x="10" y="58" width="58" height="42" rx="3"/><rect x="262" y="64" width="58" height="36" rx="3"/><path d="M118 100V66a47 47 0 0 1 94 0v34z"/><rect x="161" y="8" width="8" height="14" rx="2"/><rect x="84" y="28" width="10" height="72"/><path d="M82 28l7-15 7 15z"/><rect x="236" y="28" width="10" height="72"/><path d="M234 28l7-15 7 15z"/><rect x="100" y="86" width="130" height="14"/></g><g fill="rgba(255,255,255,.26)"><rect x="150" y="76" width="30" height="24" rx="15 15 0 0"/><rect x="24" y="70" width="8" height="12" rx="2"/><rect x="42" y="70" width="8" height="12" rx="2"/><rect x="276" y="74" width="8" height="12" rx="2"/><rect x="296" y="74" width="8" height="12" rx="2"/></g><circle cx="165" cy="5" r="4" fill="#EBCB83"/></svg>';
const MENU = {
  Admin:[['dashboard-admin.html','home','Beranda'],['kelola-santri.html','users','Santri'],['laporan.html','chart','Laporan'],['jadwal.html','cal','Jadwal'],['pengaturan.html','set','Pengaturan']],
  Ustadz:[['dashboard-ustadz.html','home','Beranda'],['input-setoran.html','plus','Setoran'],['mutabaah.html','book','Mutabaah'],['laporan.html','chart','Laporan'],['jadwal.html','cal','Jadwal']],
  Santri:[['dashboard-santri.html','home','Beranda'],['mutabaah.html','book','Mutabaah'],['jadwal.html','cal','Jadwal']]
};
function renderNav(aktif) {
  const s = ambilSesi(); const el = document.getElementById('nav');
  if (!s || !el) return;
  el.innerHTML = (MENU[s.role] || []).map(m => '<a href="'+m[0]+'" class="'+(m[0] === aktif ? 'on' : '')+'"><span class="pill">'+ic(m[1])+'</span>'+m[2]+'</a>').join('');
}
function hiasHalaman() {
  document.querySelectorAll('[data-sky]').forEach(e => e.insertAdjacentHTML('afterbegin', SKYLINE));
  document.querySelectorAll('[data-logo]').forEach(e => e.outerHTML = '<div class="logo-mark" aria-hidden="true">TD</div>');
  document.querySelectorAll('[data-ic]').forEach(e => e.innerHTML = ic(e.dataset.ic, +e.dataset.s || 18) + e.innerHTML);
}
// status sinkronisasi di header (membaca antrean lokal yang sudah ada; tidak mengubahnya)
function teksSinkron() {
  let n = 0; try { n = JSON.parse(localStorage.getItem('antrian_setoran') || '[]').length; } catch (e) {}
  if (!navigator.onLine) return 'Offline · ' + n + ' setoran menunggu dikirim';
  return n > 0 ? 'Online · ' + n + ' setoran menunggu dikirim' : 'Online · semua data tersinkron';
}
document.addEventListener('DOMContentLoaded', hiasHalaman);
