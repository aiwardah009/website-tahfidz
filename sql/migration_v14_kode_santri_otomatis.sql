-- MIGRATION V14: isi kode santri yang kosong dan buat otomatis untuk santri baru.
-- Jalankan setelah migration_v13_santri_nonaktif_sesi.sql. Aman dijalankan berulang kali.

BEGIN;

LOCK TABLE public.santri IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.santri AS target
        JOIN public.santri AS existing
          ON existing.kode = 'SAN-' || LPAD(
              target.id::text,
              GREATEST(4, LENGTH(target.id::text)),
              '0'
          )
         AND existing.id <> target.id
        WHERE target.kode IS NULL OR BTRIM(target.kode) = ''
    ) THEN
        RAISE EXCEPTION
            'Kode SAN-xxxx tidak dapat dibuat karena sudah dipakai oleh santri lain.';
    END IF;
END;
$$;

UPDATE public.santri
SET kode = 'SAN-' || LPAD(id::text, GREATEST(4, LENGTH(id::text)), '0')
WHERE kode IS NULL OR BTRIM(kode) = '';

CREATE OR REPLACE FUNCTION public.isi_kode_santri_otomatis()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.kode IS NULL OR BTRIM(NEW.kode) = '' THEN
        NEW.kode := 'SAN-' || LPAD(
            NEW.id::text,
            GREATEST(4, LENGTH(NEW.id::text)),
            '0'
        );
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_isi_kode_santri_otomatis ON public.santri;
CREATE TRIGGER trg_isi_kode_santri_otomatis
    BEFORE INSERT OR UPDATE ON public.santri
    FOR EACH ROW
    EXECUTE FUNCTION public.isi_kode_santri_otomatis();

COMMIT;
