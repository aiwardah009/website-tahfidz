-- Nomor WhatsApp: dari TEXT menjadi VARCHAR(15), hanya angka (8-15 digit).
-- Jalankan setelah migration_v9_pemberitahuan.sql.
-- Catatan: kolom tetap bertipe teks (bukan INT/REAL) agar angka 0 di depan tidak hilang.

BEGIN;

-- 1) Bersihkan data lama: buang spasi, tanda +, -, ( ) dan karakter non-angka.
UPDATE public.santri
SET wa_santri = NULLIF(regexp_replace(COALESCE(wa_santri, ''), '\D', '', 'g'), ''),
    wa_wali   = NULLIF(regexp_replace(COALESCE(wa_wali, ''),   '\D', '', 'g'), '');

-- 2) Ubah tipe kolom.
ALTER TABLE public.santri
    ALTER COLUMN wa_santri TYPE VARCHAR(15),
    ALTER COLUMN wa_wali   TYPE VARCHAR(15);

-- 3) Batasi format: NULL atau 8-15 digit angka.
ALTER TABLE public.santri
    DROP CONSTRAINT IF EXISTS santri_wa_santri_format,
    DROP CONSTRAINT IF EXISTS santri_wa_wali_format;
ALTER TABLE public.santri
    ADD CONSTRAINT santri_wa_santri_format CHECK (wa_santri IS NULL OR wa_santri ~ '^[0-9]{8,15}$'),
    ADD CONSTRAINT santri_wa_wali_format   CHECK (wa_wali   IS NULL OR wa_wali   ~ '^[0-9]{8,15}$');

COMMIT;
