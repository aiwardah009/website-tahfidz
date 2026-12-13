-- MIGRATION V5 (REVISI) - Hanya CATATAN yang opsional
-- Field utama setoran tetap wajib diisi. Tidak menghapus data lama.
BEGIN;

-- Pastikan field utama wajib untuk data BARU/yang diubah.
-- NOT VALID memungkinkan data lama yang masih NULL tetap tersimpan.
ALTER TABLE setoran
  ADD CONSTRAINT setoran_juz_wajib CHECK (juz IS NOT NULL) NOT VALID,
  ADD CONSTRAINT setoran_surah_wajib CHECK (surah IS NOT NULL AND btrim(surah) <> '') NOT VALID,
  ADD CONSTRAINT setoran_ayat_mulai_wajib CHECK (ayat_mulai IS NOT NULL) NOT VALID,
  ADD CONSTRAINT setoran_ayat_selesai_wajib CHECK (ayat_selesai IS NOT NULL) NOT VALID;

-- Catatan sengaja tetap boleh NULL/kosong.
ALTER TABLE setoran ALTER COLUMN catatan DROP NOT NULL;

COMMIT;
