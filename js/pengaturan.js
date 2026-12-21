
// ============================================
// PENGATURAN PERINGATAN SANTRI
// ============================================

const BATAS_BAWAAN = {
    peringatan: 7,
    merah: 30
};


// ============================================
// MEMUAT BATAS PERINGATAN
// ============================================

async function muatBatas() {

    const batas = {
        Ziyadah: { ...BATAS_BAWAAN },
        Murajaah: { ...BATAS_BAWAAN },
        tersedia: false,
        kesalahan: null
    };

    try {

        const { data, error } = await supabaseClient
            .from('pengaturan')
            .select('jenis, batas_peringatan, batas_merah');

        if (error) {
            batas.kesalahan = error;
            console.error('Gagal memuat pengaturan:', error);
        } else {

            batas.tersedia = true;

            (data || []).forEach(r => {

                if (batas[r.jenis]) {

                    batas[r.jenis] = {
                        peringatan: Number(r.batas_peringatan) || 7,
                        merah: Number(r.batas_merah) || 30
                    };

                }

            });

        }

    } catch (e) {

        batas.kesalahan = e;
        console.error('Gagal memuat pengaturan:', e);

    }

    return batas;
}


// ============================================
// MEMUAT DATA SANTRI YANG PERLU PERHATIAN
// ============================================

// Tanggal setoran terakhir per santri dan jenis. Cara cepat: fungsi database terakhir_setoran() (migration_v19)
// yang menghitung di server, sehingga tidak perlu menarik seluruh riwayat setiap dashboard dibuka.
// Bila fungsi itu belum dipasang, kembali ke cara lama (semua baris, berhalaman).
let RPC_TERAKHIR_ADA = null;
async function ambilTerakhirSetoran() {
    if (RPC_TERAKHIR_ADA !== false) {
        const rpc = await supabaseClient.rpc('terakhir_setoran');
        if (!rpc.error && Array.isArray(rpc.data)) { RPC_TERAKHIR_ADA = true; return { data: rpc.data, error: null }; }
        if (rpc.error && rpc.error.code && /^(PGRST202|42883)$/.test(rpc.error.code)) RPC_TERAKHIR_ADA = false; // fungsi belum ada
    }
    return ambilSemuaBaris(() => supabaseClient.from('setoran').select('id_santri, jenis, tanggal').in('jenis', ['Ziyadah', 'Murajaah']));
}

async function muatTanda() {

    const [batas, hasilSantri, hasilSetoran] = await Promise.all([

        muatBatas(),

        supabaseClient
            .from('santri')
            .select(`
                id,
                kode,
                nama,
                status,
                dibuat_pada,
                wa_santri,
                wa_wali
            `)
            .eq('status', 'Aktif'),

        ambilTerakhirSetoran()

    ]);

    if (hasilSantri.error) {
        throw hasilSantri.error;
    }

    if (hasilSetoran.error) {
        throw hasilSetoran.error;
    }

    const santri = hasilSantri.data || [];
    const setoran = hasilSetoran.data || [];

    // Menentukan tanggal setoran terakhir
    const terakhir = {};

    setoran.forEach(x => {

        const k = x.id_santri + '|' + x.jenis;

        if (!terakhir[k] || x.tanggal > terakhir[k]) {
            terakhir[k] = x.tanggal;
        }

    });


    // Menghitung selisih hari
    const hariIni = new Date();

    hariIni.setHours(0, 0, 0, 0);

    const selisih = t => {

        const tanggal = new Date(
            String(t).slice(0, 10) + 'T00:00:00'
        );

        return Math.floor(
            (hariIni - tanggal) / 86400000
        );

    };


    const peringkat = {
        merah: 2,
        peringatan: 1
    };

    const daftar = [];


    // Memeriksa seluruh santri
    santri.forEach(sn => {

        let terburuk = null;

        ['Ziyadah', 'Murajaah'].forEach(j => {

            const k = sn.id + '|' + j;

            const t = terakhir[k] || sn.dibuat_pada;

            if (!t) return;

            const hari = selisih(t);

            const b = batas[j];

            const level =
                hari >= b.merah
                    ? 'merah'
                    : hari >= b.peringatan
                        ? 'peringatan'
                        : null;

            if (!level || hari < 0) return;

            const kini = {
                jenis: j,
                hari: hari,
                level: level,
                belumPernah: !terakhir[k]
            };

            // Mengambil peringatan yang paling berat
            if (
                !terburuk ||
                peringkat[level] > peringkat[terburuk.level] ||
                (
                    peringkat[level] === peringkat[terburuk.level] &&
                    hari > terburuk.hari
                )
            ) {

                terburuk = kini;

            }

        });


        // =====================================
        // BAGIAN PENTING YANG HILANG DI KODE LAMA
        // =====================================

        if (terburuk) {

            daftar.push({

                id: sn.id,
                kode: sn.kode,
                nama: sn.nama,

                wa_santri: sn.wa_santri || '',
                wa_wali: sn.wa_wali || '',

                ...terburuk

            });

        }

    });


    // Urutkan berdasarkan tingkat peringatan
    daftar.sort((a, b) => {

        return (
            peringkat[b.level] - peringkat[a.level]
        ) || (
            b.hari - a.hari
        );

    });


    return {
        daftar: daftar,
        batas: batas
    };

}


// ============================================
// PEMETAAN TANDA PERINGATAN
// ============================================

function petaTanda(daftar) {

    const m = {};

    daftar.forEach(d => {

        m[d.kode] = d;

    });

    return m;

}


// ============================================
// TEKS TANDA PERINGATAN
// ============================================

function teksTanda(d) {

    return d.belumPernah

        ? 'Belum pernah ' + d.jenis +
          ' (' + d.hari + ' hari)'

        : d.jenis +
          ' terakhir ' + d.hari + ' hari lalu';

}


// ============================================
// PESAN WHATSAPP PERINGATAN
// ============================================

function pesanPeringatan(d) {

    const kalimat = d.belumPernah

        ? 'belum pernah menyetor ' + d.jenis

        : 'sudah ' + d.hari +
          ' hari belum menyetor ' + d.jenis;


    return `Assalamu'alaikum warahmatullahi wabarakatuh.

Yth. Bapak/Ibu Wali Santri,

Kami dari Pondok Pesantren Darussalam Cigunder ingin menyampaikan bahwa ananda ${d.nama} ${kalimat}.

Mohon bantuan Bapak/Ibu untuk mengingatkan ananda agar lebih rutin menyetorkan hafalannya.

Terima kasih atas perhatian dan kerja samanya.

Jazakumullahu khairan.

Wassalamu'alaikum warahmatullahi wabarakatuh.`;

}


// tautanWa() dan nomorWa() ada di js/ui.js (satu-satunya definisi)

// ============================================
// TOMBOL PERINGATAN WHATSAPP
// ============================================

function tombolPeringatan(d) {

    const nomor = d.wa_wali || d.wa_santri;

    return tautanWa(nomor, pesanPeringatan(d), 'Pesan WA') ||
        '<span style="color:#999;font-size:12px">Nomor WA kosong</span>';

}
