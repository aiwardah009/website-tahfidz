-- Revisi Sistem Tahfidz v3
-- Menambahkan tanggal & waktu jadwal agar dapat ditampilkan sebagai pengingat/notifikasi.
ALTER TABLE jadwal ADD COLUMN IF NOT EXISTS tanggal DATE;
ALTER TABLE jadwal ADD COLUMN IF NOT EXISTS waktu TIME;

-- Data jadwal lama tetap dipertahankan. Isi tanggal/waktu untuk jadwal lama melalui halaman Jadwal.
