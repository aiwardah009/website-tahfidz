-- MIGRATION V15: siapkan kolom halaqoh santri agar aplikasi baru tidak wajib mengisinya.
-- Jalankan sebelum deploy aplikasi dan Edge Function yang tidak lagi memakai halaqoh santri.
-- Aman dijalankan berulang kali dan aman bila kolom sudah tidak ada.

BEGIN;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'santri'
          AND column_name = 'halaqoh'
    ) THEN
        ALTER TABLE public.santri
            ALTER COLUMN halaqoh DROP NOT NULL;
    END IF;
END;
$$;

COMMIT;
