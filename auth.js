// auth.js
// Autentikasi custom (bukan Supabase Auth) — cek manual ke tabel santri/ustadz.
// Sesi disimpan di localStorage, berlaku 14 hari.

const MASA_SESI_HARI = 14;

// Library bcryptjs (dimuat lewat CDN) terdaftar sebagai global "dcodeIO.bcrypt",
// bukan "bcrypt" langsung. Alias ini dibuat aman (tidak error) di halaman yang
// tidak memuat CDN bcryptjs sama sekali (misal halaman yang cuma butuh requireRole).
const bcrypt = (typeof dcodeIO !== 'undefined') ? dcodeIO.bcrypt : null;

// ---------- LOGIN ----------
async function login(username, password) {
    // 1. Cek dulu di tabel ustadz (mencakup Admin & Ustadz)
    const { data: ustadzRows } = await supabaseClient
        .from('ustadz')
        .select('id, nama, password, level')
        .eq('username', username)
        .limit(1);

    if (ustadzRows && ustadzRows.length > 0) {
        const row = ustadzRows[0];
        const cocok = await bcrypt.compare(password, row.password);
        if (cocok) {
            simpanSesi({ id: row.id, nama: row.nama, role: row.level });
            return { sukses: true, role: row.level };
        }
    }

    // 2. Kalau tidak ketemu/tidak cocok, cek di tabel santri
    const { data: santriRows } = await supabaseClient
        .from('santri')
        .select('id, nama, password')
        .eq('username', username)
        .limit(1);

    if (santriRows && santriRows.length > 0) {
        const row = santriRows[0];
        if (row.password) {
            const cocok = await bcrypt.compare(password, row.password);
            if (cocok) {
                simpanSesi({ id: row.id, nama: row.nama, role: 'Santri' });
                return { sukses: true, role: 'Santri' };
            }
        }
    }

    return { sukses: false, pesan: 'Username atau password salah.' };
}

// ---------- SESI (localStorage, berlaku 14 hari) ----------
function simpanSesi(user) {
    const kadaluarsa = Date.now() + MASA_SESI_HARI * 24 * 60 * 60 * 1000;
    localStorage.setItem('sesi_tahfidz', JSON.stringify({ ...user, kadaluarsa }));
}

function ambilSesi() {
    const data = localStorage.getItem('sesi_tahfidz');
    if (!data) return null;

    const sesi = JSON.parse(data);
    if (Date.now() > sesi.kadaluarsa) {
        localStorage.removeItem('sesi_tahfidz');
        return null;
    }
    return sesi;
}

function logout() {
    localStorage.removeItem('sesi_tahfidz');
    window.location.replace('index.html');
}

// ---------- PENGAMAN HALAMAN ----------
// Panggil di setiap halaman dashboard: requireRole('Admin') atau requireRole(['Ustadz','Admin'])
function requireRole(roleYangDiizinkan) {
    const sesi = ambilSesi();
    if (!sesi) {
        window.location.href = 'index.html';
        return null;
    }
    const daftar = Array.isArray(roleYangDiizinkan) ? roleYangDiizinkan : [roleYangDiizinkan];
    if (!daftar.includes(sesi.role)) {
        document.body.innerHTML = '<p style="text-align:center; margin-top:40px;">Anda tidak memiliki akses ke halaman ini.</p>';
        return null;
    }
    return sesi;
}

// ---------- BANTU HASH PASSWORD (dipakai saat Admin buat akun baru) ----------
async function hashPassword(passwordPolos) {
    return await bcrypt.hash(passwordPolos, 10);
}
