-- MIGRATION V6
-- Mendukung rentang hafalan lintas beberapa surah.
-- Contoh: Al-Baqarah ayat 250 -> Ali Imran ayat 10.
-- Tidak menghapus data lama.

BEGIN;

ALTER TABLE setoran ADD COLUMN IF NOT EXISTS surah_selesai VARCHAR(50);

-- Data lama dianggap satu surah: surah akhir = surah awal.
UPDATE setoran
SET surah_selesai = surah
WHERE surah_selesai IS NULL;

-- Untuk data baru, ujung rentang wajib dicatat bersama ujung awal.
-- NOT VALID menjaga data lama yang belum lengkap tetap aman.
ALTER TABLE setoran
  ADD CONSTRAINT setoran_surah_selesai_wajib
  CHECK (surah_selesai IS NOT NULL AND btrim(surah_selesai) <> '') NOT VALID;

-- Catatan tetap satu-satunya field yang boleh kosong.
ALTER TABLE setoran ALTER COLUMN catatan DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_setoran_surah_selesai ON setoran(surah_selesai);

COMMIT;
