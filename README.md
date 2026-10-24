# Sistem Informasi Tahfidz Santri (v2 — JavaScript + Supabase)

## Setup dari Nol

1. Jalankan `sql/drop_tabel_lama.sql` lalu `sql/schema_v2.sql` di Supabase SQL Editor
2. Isi `js/supabase-client.js` dengan `SUPABASE_URL` dan `SUPABASE_ANON_KEY`
   (Supabase > Project Settings > API — **beda** dari kredensial `pg_connect` versi PHP)
3. Buka `generate-hash.html` di browser (bisa langsung double-click file, tidak perlu server),
   ketik password Admin yang diinginkan, copy perintah SQL yang muncul, jalankan di Supabase
4. **Hapus `generate-hash.html`** setelah dipakai
5. Taruh semua file di `D:\laragon\www\sistem-tahfidz-v2\`, nyalakan Apache
6. Buka `localhost/sistem-tahfidz-v2/index.html`, login pakai `admin` + password yang sudah di-set

## Daftar File

| File | Fungsi |
|---|---|
| `index.html` | Login |
| `dashboard-admin.html`, `dashboard-ustadz.html`, `dashboard-santri.html` | Dashboard per role |
| `kelola-ustadz.html` | Admin: tambah/nonaktifkan akun Ustadz |
| `kelola-santri.html` | Admin: tambah santri, buat/reset akun |
| `input-setoran.html` | Input 6 jenis kegiatan (Ziyadah, Murajaah, Ujian Setengah Juz, Tasmi, Sambung Ayat, Tebak Ayat) + offline queue |
| `draft-belum-tersinkron.html` | Lihat & sinkron manual draft offline |
| `mutabaah.html` | Rekap gabungan (beda tampilan per role) |
| `profil-santri.html` | Profil + grafik + posisi terakhir |
| `laporan.html` | Ringkasan periode + export (print-to-PDF, khusus Admin) |
| `jadwal.html` | Lihat jadwal (semua role), kelola (Admin) |
| `generate-hash.html` | **Sekali pakai**, hapus setelah dipakai |
| `js/supabase-client.js`, `js/auth.js` | Koneksi & autentikasi custom |
| `manifest.json`, `sw.js` | PWA |

## ⚠️ Hal Penting yang Harus Dibaca (Jujur, Jangan Dilewatkan)

### 1. Keamanan Data — Perlu Dipahami Konsekuensinya

Karena sistem ini **murni berjalan di browser** (tidak ada server backend sama sekali, host-nya statis di GitHub Pages), **semua operasi database** (login, input, dll) dilakukan lewat **anon key** Supabase yang sifatnya publik (ada di kode JavaScript, bisa dilihat siapa saja lewat "View Source").

Karena autentikasi dibuat custom (bukan Supabase Auth, supaya Admin bisa buat akun langsung), **RLS (Row Level Security) tidak bisa diatur berdasarkan peran pengguna** seperti biasanya — sebab Postgres tidak tahu siapa yang sedang login (itu hanya diketahui oleh JavaScript di browser, bukan oleh database).

**Konsekuensinya:** tabel-tabel dibiarkan **tanpa RLS** (sama seperti sebelumnya), yang berarti **secara teknis** siapa pun yang tahu `SUPABASE_URL` dan `SUPABASE_ANON_KEY` (yang memang publik di kode) bisa saja mengakses API Supabase secara langsung (lewat Postman dll), melewati tampilan web ini sama sekali.

**Untuk skala PPL, ini risiko yang umum diterima** pada banyak proyek mahasiswa serupa — tapi perlu disampaikan secara jujur kalau ditanya dosen: *"Keamanan akses diterapkan di level aplikasi (cek role sebelum render halaman), bukan di level RLS database, karena autentikasi dibuat custom sesuai kebutuhan agar Admin bisa membuat akun langsung tanpa Service Role Key di frontend."* Ini trade-off yang disadari, bukan kelalaian.

**Kalau ingin lebih aman** (pengembangan lanjutan): butuh backend kecil (misalnya Supabase Edge Function) yang jadi perantara, sehingga anon key tidak langsung menyentuh tabel. Ini di luar skup PPL 2 bulan.

### 2. Fitur Real-Time
Belum diaktifkan di `profil-santri.html` — perlu tambahan kode `supabase.channel()` setelah kredensial & RLS siap. Bisa menyusul di tahap pengembangan berikutnya.

### 3. Export PDF
Pakai print-to-PDF browser, bukan library PDF khusus.

### 4. Ikon PWA
Masih ikon sederhana "TS", boleh diganti.

## Perubahan tampilan (redesain)
Tampilan disamakan dengan desain di kanvas. Yang diubah hanya frontend: `css_frontend.css`, `js/ui.js` (baru, pembantu tampilan), semua halaman `.html`, ikon, `manifest.json` (warna) dan nama cache di `sw.js`.
Tidak diubah: `js/supabase-client.js`, `js/auth.js`, `sql/schema_v2.sql`, `generate-hash.html`, dan seluruh query ke database.
Perubahan logika tampilan yang perlu diketahui:
- Dashboard Admin/Ustadz: query ke tabel `users` dihapus (tabel itu tidak ada di schema; yang ada `ustadz`). Predikat dihitung sebagai `Lulus`/`Ulang` (sebelumnya A-E, tidak cocok dengan schema).
- Laporan: tampilan mengikuti desain (total, Lulus, Ulang, ringkasan per santri, hasil ujian). Tombol ekspor hanya muncul untuk Admin.
- Catat Setoran: kolom Surah/Ayat disembunyikan untuk Tasmi, Sambung Ayat, dan Tebak Ayat.
- Halaqoh disembunyikan dari tampilan (kolom di database tetap ada).

## Fitur sesuai desain yang butuh database (migrasi v3)
Jalankan **sekali** `sql/migrasi_v3.sql` di Supabase > SQL Editor (aman diulang, tidak menghapus data). Isinya: tabel `pengaturan` (batas hari Ziyadah/Murajaah), kolom `santri.dibuat_pada`, `jadwal.dibuat_pada/diubah_pada/id_pembuat`, dan Supabase Realtime untuk `setoran` dan `jadwal`.
Sebelum migrasi dijalankan, aplikasi tetap berjalan: batas memakai nilai bawaan 7 dan 30 hari, dan notifikasi jadwal baru belum muncul.
Fitur: halaman Pengaturan (Admin), daftar "Perlu perhatian" dan tanda merah, notifikasi untuk Santri, paraf ustadz di buku mutabaah, syarat/progres/percobaan di form ujian, filter periode di beranda, filter kelompok di laporan, dan penyegaran otomatis.
