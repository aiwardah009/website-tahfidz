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

function simpanAntrianAkun(sesi, antrian) {
    if (!Array.isArray(antrian)) throw new Error('Format draft lokal tidak valid.');
    localStorage.setItem(keyAntrianAkun(sesi), JSON.stringify(antrian));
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
    localStorage.setItem(kunciPin(sesi.authUserId), JSON.stringify({ salt, hash, salah: 0 }));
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
