-- MIGRATION V7
-- Ujian Setengah Juz mencatat rentang surah tanpa rentang ayat.
-- Kolom surah dan surah_selesai menyimpan surah awal dan akhir.

BEGIN;

ALTER TABLE setoran
  DROP CONSTRAINT IF EXISTS setoran_ayat_mulai_wajib,
  DROP CONSTRAINT IF EXISTS setoran_ayat_selesai_wajib;

ALTER TABLE setoran
  ADD CONSTRAINT setoran_ayat_mulai_wajib
  CHECK (jenis = 'Ujian Setengah Juz' OR (ayat_mulai IS NOT NULL AND ayat_mulai >= 1)) NOT VALID,
  ADD CONSTRAINT setoran_ayat_selesai_wajib
  CHECK (jenis = 'Ujian Setengah Juz' OR (ayat_selesai IS NOT NULL AND ayat_selesai >= 1)) NOT VALID;

COMMIT;
