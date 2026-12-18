-- MIGRATION V17: hapus tabel jadwal lama yang tidak dipakai aplikasi.
-- Aman dijalankan berulang kali. Berhenti jika tabel masih berisi data.

BEGIN;

DO $$
DECLARE
    ada_data BOOLEAN;
BEGIN
    IF to_regclass('public.jadwal') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.jadwal)'
            INTO ada_data;

        IF ada_data THEN
            RAISE EXCEPTION
                'Tabel jadwal masih berisi data. Ekspor atau tinjau datanya sebelum menghapus tabel.';
        END IF;

        EXECUTE 'DROP TABLE public.jadwal';
    END IF;
END;
$$;

COMMIT;
