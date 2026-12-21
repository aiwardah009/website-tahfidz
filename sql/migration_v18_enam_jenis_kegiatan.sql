-- MIGRATION V18: izinkan 6 jenis kegiatan pada tabel setoran.
--
-- Jenis yang diizinkan:
--   Ziyadah, Murajaah, Ujian Setengah Juz, Tasmi, Sambung Ayat, Tebak Ayat
--
-- Latar belakang: migration_v4.sql membatasi jenis hanya 4 (Sambung Ayat dan
-- Tebak Ayat digabung ke Tasmi), padahal form Catat Setoran, laporan, mutabaah,
-- dan dashboard memakai 6 jenis. Akibatnya setoran Sambung Ayat / Tebak Ayat
-- ditolak database. Migrasi ini mengembalikan aturan menjadi 6 jenis.
--
-- Jalankan setelah migration_v17_hapus_jadwal_legacy.sql.
-- Aman dijalankan berulang kali. Hanya aturan daftar jenis yang diganti;
-- aturan lain pada tabel setoran (juz, ayat, tanggal, dan sebagainya) tidak disentuh.
--
-- CATATAN: setoran Sambung Ayat / Tebak Ayat yang dulu sudah diubah menjadi
-- Tasmi oleh migration_v4.sql tidak dapat dikembalikan otomatis, karena tidak
-- ada jejak jenis aslinya.

BEGIN;

-- 1) Pastikan tidak ada baris dengan jenis di luar 6 jenis ini.
--    Bila ada, migrasi berhenti dengan pesan yang jelas dan tidak mengubah apa pun.
DO $$
DECLARE
    jenis_asing TEXT;
BEGIN
    SELECT string_agg(DISTINCT COALESCE(jenis, '(kosong)'), ', ')
      INTO jenis_asing
      FROM public.setoran
     WHERE jenis IS NULL
        OR jenis NOT IN ('Ziyadah', 'Murajaah', 'Ujian Setengah Juz',
                         'Tasmi', 'Sambung Ayat', 'Tebak Ayat');

    IF jenis_asing IS NOT NULL THEN
        RAISE EXCEPTION
            'Ada setoran dengan jenis di luar 6 jenis yang diizinkan: %. Periksa dan perbaiki datanya dulu.',
            jenis_asing;
    END IF;
END
$$;

-- 2) Hapus aturan daftar jenis yang lama (nama bawaan maupun nama lain).
--    Hanya aturan yang memuat daftar jenis (Ziyadah dan Murajaah) yang dihapus,
--    sehingga aturan lain yang sekadar menyebut kata "jenis" tetap aman.
DO $$
DECLARE
    aturan RECORD;
BEGIN
    FOR aturan IN
        SELECT conname
          FROM pg_constraint
         WHERE conrelid = 'public.setoran'::regclass
           AND contype = 'c'
           AND (
                conname = 'setoran_jenis_check'
                OR (pg_get_constraintdef(oid) LIKE '%Ziyadah%'
                    AND pg_get_constraintdef(oid) LIKE '%Murajaah%')
           )
    LOOP
        EXECUTE format('ALTER TABLE public.setoran DROP CONSTRAINT %I', aturan.conname);
    END LOOP;
END
$$;

-- 3) Pasang aturan baru dengan 6 jenis.
ALTER TABLE public.setoran
    ADD CONSTRAINT setoran_jenis_check
    CHECK (jenis IN ('Ziyadah', 'Murajaah', 'Ujian Setengah Juz',
                     'Tasmi', 'Sambung Ayat', 'Tebak Ayat'));

COMMIT;
