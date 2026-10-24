// pengaturan.js — data untuk fitur "lama tidak setoran": membaca batas hari (tabel pengaturan)
// dan menghitung santri yang perlu perhatian. Bila tabel belum ada (migrasi belum dijalankan),
// dipakai nilai bawaan 7 dan 30 hari.
const BATAS_BAWAAN = { peringatan: 7, merah: 30 };
async function muatBatas() {
    const batas = { Ziyadah: { ...BATAS_BAWAAN }, Murajaah: { ...BATAS_BAWAAN }, tersedia: false };
    try {
        const { data, error } = await supabaseClient.from('pengaturan').select('jenis, batas_peringatan, batas_merah');
        if (!error && data && data.length) {
            batas.tersedia = true;
            data.forEach(r => { if (batas[r.jenis]) batas[r.jenis] = { peringatan: r.batas_peringatan, merah: r.batas_merah }; });
        }
    } catch (e) { /* pakai nilai bawaan */ }
    return batas;
}
// Hasil: { daftar: [{id, kode, nama, jenis, hari, level('merah'|'peringatan'), belumPernah}], batas }
async function muatTanda() {
    const [batas, santri, setoran] = await Promise.all([
        muatBatas(),
        supabaseClient.from('santri').select('*').eq('status', 'Aktif'),
        supabaseClient.from('setoran').select('id_santri, jenis, tanggal').in('jenis', ['Ziyadah', 'Murajaah'])
    ]);
    const terakhir = {};
    (setoran.data || []).forEach(x => { const k = x.id_santri + '|' + x.jenis; if (!terakhir[k] || x.tanggal > terakhir[k]) terakhir[k] = x.tanggal; });
    const hariIni = new Date(); hariIni.setHours(0, 0, 0, 0);
    const selisih = t => Math.floor((hariIni - new Date(String(t).slice(0, 10) + 'T00:00:00')) / 86400000);
    const peringkat = { merah: 2, peringatan: 1 };
    const daftar = [];
    (santri.data || []).forEach(sn => {
        let terburuk = null;
        ['Ziyadah', 'Murajaah'].forEach(j => {
            const t = terakhir[sn.id + '|' + j] || sn.dibuat_pada; if (!t) return;
            const hari = selisih(t), b = batas[j];
            const level = hari >= b.merah ? 'merah' : hari >= b.peringatan ? 'peringatan' : null;
            if (!level) return;
            const kini = { jenis: j, hari, level, belumPernah: !terakhir[sn.id + '|' + j] };
            if (!terburuk || peringkat[level] > peringkat[terburuk.level] || (peringkat[level] === peringkat[terburuk.level] && hari > terburuk.hari)) terburuk = kini;
        });
        if (terburuk) daftar.push({ id: sn.id, kode: sn.kode, nama: sn.nama, ...terburuk });
    });
    daftar.sort((a, b) => (peringkat[b.level] - peringkat[a.level]) || (b.hari - a.hari));
    return { daftar, batas };
}
function petaTanda(daftar) { const m = {}; daftar.forEach(d => m[d.kode] = d); return m; }
function teksTanda(d) { return d.belumPernah ? 'Belum pernah ' + d.jenis + ' (' + d.hari + ' hari)' : d.jenis + ' terakhir ' + d.hari + ' hari lalu'; }
