-- MIGRATION V4 - tidak menghapus data/tabel lama
BEGIN;

-- CATATAN: pembatasan 4 jenis di file ini DIGANTIKAN oleh migration_v18_enam_jenis_kegiatan.sql
-- (aplikasi memakai 6 jenis: Sambung Ayat dan Tebak Ayat berdiri sendiri).
-- Satukan kategori Sambung Ayat dan Tebak Ayat menjadi Tasmi.
UPDATE setoran SET jenis = 'Tasmi' WHERE jenis IN ('Sambung Ayat', 'Tebak Ayat');

-- Ganti constraint jenis tanpa menghapus baris data.
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='setoran'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%jenis%'
  LOOP EXECUTE format('ALTER TABLE setoran DROP CONSTRAINT %I', c); END LOOP;
END $$;

ALTER TABLE setoran ADD CONSTRAINT setoran_jenis_check CHECK (jenis IN ('Ziyadah','Murajaah','Ujian Setengah Juz','Tasmi'));

ALTER TABLE santri ADD COLUMN IF NOT EXISTS password_diubah_pada TIMESTAMP;
ALTER TABLE ustadz ADD COLUMN IF NOT EXISTS password_diubah_pada TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_setoran_santri ON setoran(id_santri);
CREATE INDEX IF NOT EXISTS idx_setoran_tanggal ON setoran(tanggal);
CREATE INDEX IF NOT EXISTS idx_setoran_jenis ON setoran(jenis);
COMMIT;
