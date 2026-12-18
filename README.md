# SITAS - Sistem Informasi Tahfidz Santri

## Setup dari Nol

Jalankan file SQL di Supabase SQL Editor **berurutan**. Jangan menjalankan `database_final.sql` / `schema_v2.sql` saja, karena kebijakan RLS-nya masih terbuka dan baru diganti oleh migration v8.

1. `sql/database_final.sql` (atau skema awal), lalu `migration_v4` sampai `migration_v7` sesuai urutan nomor
2. `sql/migration_v8_auth_security.sql` (RLS, role, pembatasan login)
3. `sql/migration_v9_pemberitahuan.sql` (pemberitahuan dan kolom WhatsApp)
4. `sql/migration_v10_nomor_wa.sql` (nomor WhatsApp menjadi VARCHAR(15), hanya angka)
5. `sql/migration_v11_kontak_admin.sql` (nomor WhatsApp admin)
6. `sql/migration_v12_pengaturan_permissions.sql` (izin simpan pengaturan notifikasi)
7. `sql/migration_v13_santri_nonaktif_sesi.sql` (pencabutan sesi santri nonaktif)
8. `sql/migration_v14_kode_santri_otomatis.sql` (mengisi kode lama dan membuat kode otomatis, misalnya `SAN-0001`)
9. `sql/migration_v15_persiapan_hapus_halaqoh_santri.sql` (membuat halaqoh santri opsional selama transisi)
10. Deploy Edge Function `supabase/functions/manage-accounts` (`supabase functions deploy manage-accounts`), lalu publikasikan frontend terbaru
11. Setelah aplikasi dan Edge Function terbaru aktif dan pengguna memuat ulang aplikasi, jalankan `sql/migration_v16_hapus_halaqoh_santri.sql`, lalu `sql/migration_v17_hapus_jadwal_legacy.sql`
12. Isi `js/supabase-client.js` dengan `SUPABASE_URL` dan `SUPABASE_ANON_KEY`
13. Buka `index.html` dan login dengan akun Admin

Catatan offline: buka semua halaman sekali saat online agar service worker menyimpan halaman dan library CDN ke cache.

## Daftar File

| File | Fungsi |
|---|---|
| `index.html` | Login |
| `dashboard-admin.html`, `dashboard-ustadz.html`, `dashboard-santri.html` | Dashboard per role |
| `kelola-ustadz.html` | Admin: tambah akun, reset password, dan nonaktifkan akun Ustadz/Admin |
| `kelola-santri.html` | Admin: tambah santri/akun, reset akun, dan mengelola nomor WhatsApp santri/wali |
| `ubah-password.html` | Semua role: ubah password akun sendiri setelah memasukkan password lama |
| `input-setoran.html` | Input 6 jenis kegiatan (Ziyadah, Murajaah, Ujian Setengah Juz, Tasmi, Sambung Ayat, Tebak Ayat) + offline queue |
| `draft-belum-tersinkron.html` | Lihat & sinkron manual draft offline |
| `mutabaah.html` | Rekap gabungan (beda tampilan per role) |
| `profil-santri.html` | Profil + grafik + posisi terakhir |
| `laporan.html` | Ringkasan hafalan seluruh riwayat/periode, peringkat aktivitas santri, hasil ujian + export (print-to-PDF, khusus Admin) |
| `pemberitahuan.html` | Admin/Ustadz membuat pengumuman untuk semua santri, kelompok, atau satu santri; santri melihat pengumuman sesuai akun |
| `js/supabase-client.js`, `js/auth.js` | Koneksi Supabase dan autentikasi Supabase Auth |
| `supabase/functions/manage-accounts/index.ts` | Login migrasi akun lama dan pengelolaan akun Admin di server |
| `manifest.json`, `sw.js` | PWA |

## Migrasi Keamanan Supabase Auth (v8)

**Jangan jalankan migrasi ini sebelum meninjau akun Admin lama dan men-deploy Edge Function.** File migrasi hanya menyiapkan struktur dan kebijakan; aplikasi tidak menjalankannya otomatis.
Jadwalkan langkah deploy dan migrasi berdekatan: login baru berfungsi setelah struktur v8 tersedia. `sql/database_final.sql` adalah skrip setup awal yang menjatuhkan tabel dan membuat policy lama yang permisif; jangan jalankan ulang pada database berisi data atau setelah migrasi v8.

1. Buat backup database dan verifikasi daftar akun `ustadz` yang benar-benar Admin melalui sumber tepercaya. Kebijakan database lama terlalu terbuka, sehingga jangan menganggap nilai `level` Admin lama otomatis tepercaya.
2. Deploy `supabase/functions/manage-accounts/index.ts` sebagai Edge Function `manage-accounts` dengan verifikasi Admin di dalam fungsi:

   ```powershell
   supabase functions deploy manage-accounts --no-verify-jwt
   ```

   Opsi `--no-verify-jwt` diperlukan karena fungsi juga menangani pertukaran login awal akun lama. Semua tindakan Admin tetap memvalidasi JWT dan role aktif di fungsi.
3. Aktifkan provider Email/Password Supabase Auth dan nonaktifkan pendaftaran publik. Akun dibuat hanya melalui fungsi Admin.
4. Set secret Edge Function berisi **hanya** nama pengguna Admin lama yang sudah diverifikasi, dipisahkan koma:

   ```powershell
   supabase secrets set BOOTSTRAP_ADMIN_USERNAMES="admin,admin-lain"
   ```

   Ganti contoh di atas dengan akun yang telah diverifikasi. Jangan menaruh service-role key di kode, file konfigurasi frontend, atau repository; Edge Function menggunakan secret server Supabase.
5. Tinjau dan jalankan **sekali** `sql/migration_v8_auth_security.sql` melalui Supabase SQL Editor. Migrasi menghapus kebijakan lama yang permisif, menyembunyikan hash password, membuat pemetaan role server, dan menerapkan RLS untuk tabel aplikasi.
6. Setiap pengguna lama harus login dengan password lama satu kali agar akun Supabase Auth dibuat. Hash password lama di tabel akan dikosongkan setelah migrasi akun berhasil. Akun yang belum pernah memiliki username/password login perlu dibuatkan akses oleh Admin.
7. Setelah migrasi, uji per role: Admin dapat mengubah password sendiri dan mengelola akun; Ustadz dapat mengubah password sendiri tetapi tidak mengelola akun; Santri dapat mengubah password sendiri dan hanya membaca data setoran miliknya. Uji pula bahwa role tidak bisa mengakses tindakan/row di luar izinnya. Setelah semua Admin lama berhasil migrasi, hapus secret `BOOTSTRAP_ADMIN_USERNAMES` bila tidak lagi diperlukan.

Pengguna login menggunakan username dan password yang sudah dimiliki. Pembuatan dan reset akun oleh Admin dilakukan melalui Edge Function. Hak akses database ditentukan oleh JWT Supabase Auth dan `app_profiles` yang hanya dapat dikelola oleh service role; nilai role dari browser/localStorage tidak dipakai untuk otorisasi.

Sebelum langkah migrasi v8 selesai, database tetap memakai konfigurasi lama dan **masih rentan**. Jangan menganggap perubahan frontend saja sudah mengamankan database.

### Fitur dan batasan lain

### Export PDF
Pakai print-to-PDF browser, bukan library PDF khusus.

### Ikon PWA
Masih ikon sederhana "TS", boleh diganti.

## Perubahan tampilan (redesain)
Tampilan disamakan dengan desain di kanvas. Yang diubah hanya frontend: `css_frontend.css`, `js/ui.js` (baru, pembantu tampilan), semua halaman `.html`, ikon, `manifest.json` (warna) dan nama cache di `sw.js`.
Perubahan keamanan autentikasi/otorisasi dicatat terpisah dalam migrasi v8 dan Edge Function; jangan menjalankan migrasi database sebelum meninjau petunjuknya di atas.
Perubahan logika tampilan yang perlu diketahui:
- Dashboard Admin/Ustadz: query ke tabel `users` dihapus (tabel itu tidak ada di schema; yang ada `ustadz`). Predikat dihitung sebagai `Lulus`/`Ulang` (sebelumnya A-E, tidak cocok dengan schema).
- Laporan: tampilan mengikuti desain (total, Lulus, Ulang, ringkasan per santri, hasil ujian). Tombol ekspor hanya muncul untuk Admin.
- Catat Setoran: kolom Surah/Ayat disembunyikan untuk Tasmi, Sambung Ayat, dan Tebak Ayat.
- Halaqoh dihapus dari data santri dan aplikasi.

## Fitur sesuai desain yang butuh database (migrasi v3)
Jalankan **sekali** `sql/migrasi_v3.sql` di Supabase > SQL Editor (aman diulang, tidak menghapus data). Isinya: tabel `pengaturan` (batas hari Ziyadah/Murajaah) dan Supabase Realtime untuk `setoran`.
Fitur: halaman Pengaturan (Admin), daftar "Perlu perhatian" dan tanda merah, pemberitahuan untuk Santri, paraf ustadz di buku mutabaah, syarat/progres/percobaan di form ujian, filter periode di beranda, filter kelompok di laporan, dan penyegaran otomatis.

## Pemberitahuan dan WhatsApp (v9)
Setelah migrasi autentikasi v8 selesai, jalankan `sql/migration_v9_pemberitahuan.sql` sekali. Migrasi ini menambahkan tabel pemberitahuan dengan RLS agar santri hanya dapat membaca pengumuman untuk dirinya, kelompoknya, atau semua santri. Admin dan Ustadz dapat membuat pengumuman dengan salah satu sasaran tersebut. Nomor WhatsApp santri dan wali dapat ditambahkan atau diperbarui di **Data Santri**.

Deploy ulang Edge Function `manage-accounts` setelah memperbarui kodenya agar pembuatan santri menyimpan nomor kontak dan Admin dapat memperbarui kontak. Tombol WhatsApp membuka pesan siap-kirim di WhatsApp; pengiriman tetap dikonfirmasi oleh pengguna dan tidak otomatis. Pemberitahuan tampil di akun santri saat aplikasi dibuka/tersambung, bukan push notification saat aplikasi tertutup.

Setiap pengguna (Admin, Ustadz, dan Santri) dapat mengganti password akunnya sendiri dari dashboard melalui menu **Ubah Password**. Admin hanya mengatur password awal ketika membuat akun; pengguna perlu mengganti password awal tersebut agar tidak lagi diketahui oleh pembuat akun.

Admin dapat mengatur password sementara saat melakukan reset akun. Sampaikan password sementara secara pribadi kepada pengguna dan minta mereka segera menggantinya.
