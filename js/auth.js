// Authentication uses Supabase Auth. Authorization is enforced by RLS;
// the role shown to the interface comes from the signed access-token claims.

let SESI_CACHE = null;

function bacaToken(token) {
    try {
        const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const payload = encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=');
        const json = decodeURIComponent(Array.from(atob(payload), c =>
            '%' + c.charCodeAt(0).toString(16).padStart(2, '0')
        ).join(''));
        const claims = JSON.parse(json);
        const metadata = claims.app_metadata || {};
        const role = metadata.app_role;
        if (!claims.sub || !['Admin', 'Ustadz', 'Santri'].includes(role)) return null;
        const santriId = Number(metadata.santri_id) || null;
        const ustadzId = Number(metadata.ustadz_id) || null;
        return {
            authUserId: claims.sub,
            id: role === 'Santri' ? santriId : ustadzId,
            santriId,
            ustadzId,
            role,
            nama: metadata.display_name || '',
            email: claims.email || ''
        };
    } catch (error) {
        return null;
    }
}

// ===== Masa sesi (login berlaku 14 hari, bisa dipakai offline) dan PIN opsional =====
const MASA_SESI_MS = 14 * 24 * 60 * 60 * 1000;
const KUNCI_WAKTU_LOGIN = 'tahfidz_login_at';
const MAKS_SALAH_PIN = 5;

// Tanggal hari ini menurut jam perangkat (bukan UTC), supaya setoran setelah Subuh tidak tercatat kemarin.
function tanggalLokal(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Data lokal yang memuat daftar nama santri harus ikut dibersihkan saat keluar dari akun.
const KUNCI_CACHE_SANTRI = 'daftar_santri_cache';
function bersihkanCacheLokal() {
    try { localStorage.removeItem(KUNCI_CACHE_SANTRI); } catch (e) {}
}

function catatWaktuLogin() {
    try { localStorage.setItem(KUNCI_WAKTU_LOGIN, String(Date.now())); } catch (e) {}
}

function sesiKedaluwarsa() {
    try {
        const t = Number(localStorage.getItem(KUNCI_WAKTU_LOGIN));
        if (!t) { catatWaktuLogin(); return false; } // sesi lama: mulai hitung dari sekarang
        return Date.now() - t > MASA_SESI_MS;
    } catch (e) { return false; }
}

function bersihkanSesiLokal() {
    SESI_CACHE = null;
    try {
        const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
        localStorage.removeItem('sb-' + ref + '-auth-token');
        localStorage.removeItem(KUNCI_WAKTU_LOGIN);
        sessionStorage.removeItem('pin_terbuka');
    } catch (e) {}
    bersihkanCacheLokal();
    try { supabaseClient.auth.signOut({ scope: 'local' }); } catch (e) {}
}

function ambilSesi() {
    if (SESI_CACHE) return SESI_CACHE;
    const ref = new URL(SUPABASE_URL).hostname.split('.')[0];
    const stored = localStorage.getItem('sb-' + ref + '-auth-token');
    if (!stored) return null;
    if (sesiKedaluwarsa()) { bersihkanSesiLokal(); return null; }
    try {
        const session = JSON.parse(stored);
        const accessToken = session.access_token || (session.currentSession && session.currentSession.access_token);
        return accessToken ? bacaToken(accessToken) : null;
    } catch (error) {
        return null;
    }
}

function teksPesan(nilai) {
    if (nilai === null || nilai === undefined) return '';
    if (typeof nilai === 'string') return nilai;
    if (typeof nilai === 'object') {
        const kandidat = nilai.message || nilai.msg || nilai.error_description || nilai.error || nilai.hint;
        if (kandidat && kandidat !== nilai) return teksPesan(kandidat);
        try { return JSON.stringify(nilai); } catch (e) { return String(nilai); }
    }
    return String(nilai);
}

async function pesanFungsi(error) {
    if (error && error.context && typeof error.context.json === 'function') {
        try {
            const detail = await error.context.json();
            const teks = teksPesan(detail);
            if (teks) return teks;
        } catch (responseError) {
            return teksPesan(error.message) || 'Permintaan gagal.';
        }
    }
    return teksPesan(error && error.message) || 'Permintaan gagal.';
}

async function login(username, password) {
    SESI_CACHE = null;
    if (typeof password !== 'string' || password.length > 128) {
        return { sukses: false, pesan: 'Username atau password salah.' };
    }
    const { data: migration, error: migrationError } = await supabaseClient.functions.invoke('manage-accounts', {
        body: { action: 'legacy-login', username, password }
    });
    if (migrationError || !migration || (!migration.email && !Array.isArray(migration.emails))) {
        return {
            sukses: false,
            pesan: migration && migration.error
                ? teksPesan(migration.error)
                : migrationError ? await pesanFungsi(migrationError) : 'Username atau password salah.'
        };
    }

    const emails = migration.emails || [migration.email];
    let data = null;
    for (const email of emails) {
        const result = await supabaseClient.auth.signInWithPassword({ email, password });
        if (!result.error) {
            data = result.data;
            break;
        }
    }
    if (!data || !data.session) return { sukses: false, pesan: 'Username atau password salah.' };

    SESI_CACHE = bacaToken(data.session.access_token);
    if (!SESI_CACHE) {
        await supabaseClient.auth.signOut();
        return { sukses: false, pesan: 'Sesi login tidak valid. Silakan coba lagi.' };
    }
    catatWaktuLogin();
    sessionStorage.setItem('pin_terbuka', '1');
    return { sukses: true, role: SESI_CACHE.role };
}

async function logout() {
    const sesiLogout = ambilSesi();
    const { error } = await supabaseClient.auth.signOut({ scope: 'local' });
    if (error) throw error;
    hapusPin(sesiLogout && sesiLogout.authUserId);
    SESI_CACHE = null;
    try { localStorage.removeItem(KUNCI_WAKTU_LOGIN); sessionStorage.removeItem('pin_terbuka'); } catch (e) {}
    bersihkanCacheLokal();
    window.location.replace('index.html');
}

function requireRole(roleYangDiizinkan) {
    const sesi = ambilSesi();
    if (!sesi) {
        window.location.href = 'index.html';
        return null;
    }
    if (pinAktif(sesi) && sessionStorage.getItem('pin_terbuka') !== '1') {
        window.location.replace('kunci.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search));
        return null;
    }
    const daftar = Array.isArray(roleYangDiizinkan) ? roleYangDiizinkan : [roleYangDiizinkan];
    if (!daftar.includes(sesi.role)) {
        document.body.textContent = 'Anda tidak memiliki akses ke halaman ini.';
        return null;
    }
    return sesi;
}

function keyAntrianAkun(sesi) {
    return 'antrian_setoran_' + sesi.authUserId;
}

function ambilAntrianAkun(sesi) {
    const key = keyAntrianAkun(sesi);
    const tersimpan = localStorage.getItem(key);
    if (tersimpan !== null) {
        const antrian = JSON.parse(tersimpan);
        if (!Array.isArray(antrian)) throw new Error('Format draft lokal tidak valid.');
        return antrian;
    }

    const legacyRaw = localStorage.getItem('antrian_setoran');
    if (!legacyRaw || !sesi.ustadzId) return [];
    const legacy = JSON.parse(legacyRaw);
    if (!Array.isArray(legacy)) throw new Error('Format draft lokal tidak valid.');

    const milikAkun = legacy.filter(item => item && Number(item.id_ustadz) === Number(sesi.ustadzId));
    if (!milikAkun.length) return [];
    localStorage.setItem(key, JSON.stringify(milikAkun));

    const milikPenggunaLain = legacy.filter(item => !item || Number(item.id_ustadz) !== Number(sesi.ustadzId));
    if (milikPenggunaLain.length) localStorage.setItem('antrian_setoran', JSON.stringify(milikPenggunaLain));
    else localStorage.removeItem('antrian_setoran');
    return milikAkun;
}

function buatIdDraft() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
function simpanAntrianAkun(sesi, antrian) {
    if (!Array.isArray(antrian)) throw new Error('Format draft lokal tidak valid.');
    // setiap draft diberi nomor pengenal (_id) agar bisa dibuang satu per satu
    antrian.forEach(d => { if (d && typeof d === 'object' && !d._id) d._id = buatIdDraft(); });
    localStorage.setItem(keyAntrianAkun(sesi), JSON.stringify(antrian));
}
// Membuang satu draft. Mengembalikan false bila sinkron sedang berjalan (agar draft tidak "hidup kembali").
function buangDraftAkun(sesi, id) {
    if (sedangSinkronBersama) return false;
    simpanAntrianAkun(sesi, ambilAntrianAkun(sesi).filter(d => d._id !== id));
    return true;
}

// Menyimpan sisa draft setelah sinkron tanpa menghapus draft baru yang ditambahkan selama proses berjalan.
function gabungSisaAntrian(sesi, jumlahAwal, sisa) {
    let terbaru = [];
    try { terbaru = ambilAntrianAkun(sesi); } catch (e) { terbaru = []; }
    simpanAntrianAkun(sesi, sisa.concat(terbaru.slice(jumlahAwal)));
}

function galatDuplikat(error) {
    return !!error && (error.code === '23505' || /duplicate key|unik_setoran_harian/i.test(error.message || ''));
}

// ===== PIN opsional (kunci lokal di perangkat) =====
function kunciPin(uid) { return 'tahfidz_pin_' + uid; }

function bacaPin(sesi) {
    try { return JSON.parse(localStorage.getItem(kunciPin(sesi.authUserId)) || 'null'); } catch (e) { return null; }
}

function pinAktif(sesi) {
    return !!(sesi && bacaPin(sesi));
}

function hapusPin(uid) {
    try { if (uid) localStorage.removeItem(kunciPin(uid)); } catch (e) {}
}

async function hashPin(pin, salt) {
    const data = new TextEncoder().encode(salt + ':' + pin);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function formatPinValid(pin) { return /^\d{4,6}$/.test(String(pin)); }

async function aturPin(sesi, pin) {
    if (!formatPinValid(pin)) throw new Error('PIN harus 4 sampai 6 angka.');
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b => b.toString(16).padStart(2, '0')).join('');
    const hash = await hashPin(pin, salt);
    localStorage.setItem(kunciPin(sesi.authUserId), JSON.stringify({ salt, hash, salah: 0, panjang: String(pin).length }));
    sessionStorage.setItem('pin_terbuka', '1');
}

// Mengembalikan { ok, sisa, terkunci }. Setelah 5 kali salah, PIN dihapus dan login ulang diwajibkan.
async function cekPin(sesi, pin) {
    const data = bacaPin(sesi);
    if (!data) return { ok: true, sisa: MAKS_SALAH_PIN, terkunci: false };
    const hash = await hashPin(pin, data.salt);
    if (hash === data.hash) {
        data.salah = 0;
        localStorage.setItem(kunciPin(sesi.authUserId), JSON.stringify(data));
        sessionStorage.setItem('pin_terbuka', '1');
        return { ok: true, sisa: MAKS_SALAH_PIN, terkunci: false };
    }
    data.salah = (data.salah || 0) + 1;
    if (data.salah >= MAKS_SALAH_PIN) {
        hapusPin(sesi.authUserId);
        bersihkanSesiLokal();
        return { ok: false, sisa: 0, terkunci: true };
    }
    localStorage.setItem(kunciPin(sesi.authUserId), JSON.stringify(data));
    return { ok: false, sisa: MAKS_SALAH_PIN - data.salah, terkunci: false };
}

// ===== Sinkron antrean offline (dipakai semua halaman Admin/Ustadz) =====
// Sebelumnya hanya halaman Catat Setoran dan Draft yang mengirim antrean, sehingga draft tetap
// menunggu bila pengguna kembali online di halaman lain (dashboard, mutabaah, dan sebagainya).
// Galat sementara (jaringan putus, server sibuk, sesi perlu diperbarui) layak dicoba ulang.
// Penolakan (aturan database, hak akses) percuma dicoba ulang sebelum datanya diperbaiki.
function galatSementara(error) {
    if (!error) return false;
    const pesan = String(error.message || '');
    if (/failed to fetch|networkerror|network request failed|load failed|internet connection|timeout|timed out|jwt|token/i.test(pesan)) return true;
    return !error.code; // tanpa kode database = bukan penolakan dari PostgREST
}
function pesanServerRamah(pesan) {
    const p = String(pesan || '');
    if (/setoran_jenis_check/.test(p)) return 'jenis kegiatan ini belum diizinkan database (jalankan migration_v18).';
    if (/setoran_juz_rentang|setoran_juz_wajib/.test(p)) return 'juz harus diisi angka 1 sampai 30.';
    if (/setoran_ayat_urut/.test(p)) return 'ayat selesai tidak boleh lebih kecil dari ayat mulai pada surah yang sama.';
    if (/setoran_ayat_(mulai|selesai)_wajib/.test(p)) return 'ayat mulai dan ayat selesai wajib diisi (minimal 1).';
    if (/setoran_surah/.test(p)) return 'nama surah wajib diisi.';
    if (/setoran_tanggal/.test(p)) return 'tanggal tidak boleh melewati hari ini.';
    if (/row-level security|42501|permission denied/i.test(p)) return 'akun ini tidak berhak menyimpan setoran (akun mungkin dinonaktifkan). Coba login ulang atau hubungi Admin.';
    return p || 'permintaan ditolak server.';
}

async function simpanSetoranKeServer(payload) {
    // Cek duplikat hanya untuk Ziyadah/Murajaah
    if (['Ziyadah', 'Murajaah'].includes(payload.jenis)) {
        const { data: cek, error: errorCek } = await supabaseClient.from('setoran').select('id')
            .eq('id_santri', payload.id_santri).eq('jenis', payload.jenis).eq('tanggal', payload.tanggal);
        if (errorCek) return { sukses: false, alasan: 'error', pesan: errorCek.message, jaringan: galatSementara(errorCek) };
        if (cek && cek.length > 0) return { sukses: false, alasan: 'duplicate' };
    }
    const { error } = await supabaseClient.from('setoran').insert(payload);
    if (error && galatDuplikat(error)) return { sukses: false, alasan: 'duplicate' };
    return error ? { sukses: false, alasan: 'error', pesan: error.message, jaringan: galatSementara(error) } : { sukses: true };
}

// Draft yang dilewati karena sudah ada setoran yang sama di server disimpan di sini,
// supaya tidak hilang diam-diam dan bisa dilihat di halaman Draft.
function kunciDraftDilewati(sesi) { return 'draft_dilewati_' + sesi.authUserId; }
function bacaDraftDilewati(sesi) {
    try { const d = JSON.parse(localStorage.getItem(kunciDraftDilewati(sesi)) || '[]'); return Array.isArray(d) ? d : []; }
    catch (e) { return []; }
}
function catatDraftDilewati(sesi, items) {
    const waktu = new Date().toISOString();
    const baru = bacaDraftDilewati(sesi).concat(items.map(i => ({ ...i, dilewati_pada: waktu }))).slice(-50);
    try { localStorage.setItem(kunciDraftDilewati(sesi), JSON.stringify(baru)); } catch (e) {}
}
function hapusDraftDilewati(sesi) { try { localStorage.removeItem(kunciDraftDilewati(sesi)); } catch (e) {} }

const BATAS_PERCOBAAN_DRAFT = 5;
function catatKegagalanDraft(item, pesan, sementara) {
    item._galat = pesan || 'Ditolak server.'; item._terakhir = new Date().toISOString();
    if (!sementara) item._percobaan = (item._percobaan || 0) + 1; // hanya penolakan server yang dihitung
}
async function jalankanSinkronAntrian(sesi, opsi = {}) {
    const hasil = { terkirim: 0, duplikat: 0, sisa: 0, ditahan: 0, galat: '' };
    let antrian;
    try { antrian = ambilAntrianAkun(sesi); }
    catch (e) { hasil.galat = 'Draft tidak dapat dibaca: ' + e.message; return hasil; }
    if (antrian.length === 0) return { ...hasil, kosong: true };

    const sisa = [], dilewati = [];
    for (const item of antrian) {
        // Draft yang berulang kali ditolak server tidak dicoba lagi otomatis (tidak membebani server).
        // Tombol "Coba Sinkron Sekarang" di halaman Draft tetap mencobanya (opsi.paksa).
        if (!opsi.paksa && (item._percobaan || 0) >= BATAS_PERCOBAAN_DRAFT) { sisa.push(item); hasil.ditahan++; continue; }
        const bersih = {};
        Object.keys(item).filter(k => !k.startsWith('_')).forEach(k => { bersih[k] = item[k]; }); // buang catatan internal (_id, _galat, ...)
        try {
            const h = await simpanSetoranKeServer({ ...bersih, surah_selesai: bersih.surah_selesai || bersih.surah || null });
            if (h.sukses) hasil.terkirim++;
            else if (h.alasan === 'duplicate') dilewati.push(item);
            else { catatKegagalanDraft(item, h.pesan, h.jaringan); sisa.push(item); hasil.galat = h.pesan || hasil.galat; }
        } catch (e) {
            catatKegagalanDraft(item, e.message, true); sisa.push(item); hasil.galat = e.message || 'Terjadi kesalahan saat menghubungi server.';
        }
    }
    gabungSisaAntrian(sesi, antrian.length, sisa);
    if (dilewati.length) catatDraftDilewati(sesi, dilewati);
    hasil.duplikat = dilewati.length; hasil.sisa = sisa.length;
    if (hasil.terkirim || hasil.duplikat) {
        window.dispatchEvent(new CustomEvent('antrian-tersinkron', { detail: hasil }));
    }
    return hasil;
}

// Satu pintu sinkron untuk semua halaman. Aman dipanggil bersamaan: hanya satu yang berjalan
// (penjaga di halaman ini, ditambah kunci antar-tab bila peramban mendukung Web Locks).
let sedangSinkronBersama = false;
async function sinkronAntrianBersama(opsi = {}) {
    const sesi = ambilSesi();
    if (!sesi || !sesi.ustadzId || !['Admin', 'Ustadz'].includes(sesi.role)) return { dilewati: true };
    if (sedangSinkronBersama || !navigator.onLine) return { dilewati: true };
    sedangSinkronBersama = true;
    try {
        if (navigator.locks && navigator.locks.request) {
            return await navigator.locks.request('sinkron-antrian-' + sesi.authUserId, { ifAvailable: true }, async kunci => {
                if (!kunci) return { dilewati: true };
                return await jalankanSinkronAntrian(sesi, opsi);
            });
        }
        return await jalankanSinkronAntrian(sesi, opsi);
    } finally {
        sedangSinkronBersama = false;
    }
}

// ===== Mengambil SEMUA baris dari sebuah query =====
// PostgREST membatasi satu permintaan sampai 1000 baris (pengaturan max-rows). Tanpa pengambilan
// berhalaman, angka dashboard dan daftar menjadi terpotong diam-diam setelah data bertambah.
// Pemakaian: await ambilSemuaBaris(() => supabaseClient.from('setoran').select('...').gte(...))
async function ambilSemuaBaris(buatQuery, ukuran = 1000) {
    const hasil = [];
    for (let dari = 0; ; dari += ukuran) {
        // urutan berdasarkan id menjamin halaman tidak tumpang tindih
        const { data, error } = await buatQuery().order('id', { ascending: true }).range(dari, dari + ukuran - 1);
        if (error) return { data: null, error };
        hasil.push(...(data || []));
        if (!data || data.length < ukuran) break;
    }
    return { data: hasil, error: null };
}
