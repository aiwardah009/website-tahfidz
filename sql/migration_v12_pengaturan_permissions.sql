-- MIGRATION V12: perbaikan hak akses pengaturan dan validasi data setoran.
-- Jalankan setelah migration_v11_kontak_admin.sql. Aman dijalankan berulang kali.
-- Isi file ini menggantikan versi lama yang kosong.

BEGIN;

-- 1) Hak akses tabel pengaturan: semua pengguna login boleh membaca,
--    hanya Admin yang boleh menambah atau mengubah (dijaga kebijakan RLS di bawah).
GRANT SELECT, INSERT, UPDATE ON public.pengaturan TO authenticated;

DO $$
DECLARE
    nama_urutan TEXT;
BEGIN
    nama_urutan := pg_get_serial_sequence('public.pengaturan', 'id');
    IF nama_urutan IS NOT NULL THEN
        EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO authenticated', nama_urutan);
    END IF;
END
$$;

DROP POLICY IF EXISTS pengaturan_select_authenticated ON public.pengaturan;
CREATE POLICY pengaturan_select_authenticated
    ON public.pengaturan FOR SELECT TO authenticated
    USING (private.current_app_role() IN ('Admin', 'Ustadz', 'Santri'));

DROP POLICY IF EXISTS pengaturan_insert_by_admin ON public.pengaturan;
CREATE POLICY pengaturan_insert_by_admin
    ON public.pengaturan FOR INSERT TO authenticated
    WITH CHECK (
        private.current_app_role() = 'Admin'
        AND updated_by = private.current_ustadz_id()
    );

DROP POLICY IF EXISTS pengaturan_update_by_admin ON public.pengaturan;
CREATE POLICY pengaturan_update_by_admin
    ON public.pengaturan FOR UPDATE TO authenticated
    USING (private.current_app_role() = 'Admin')
    WITH CHECK (
        private.current_app_role() = 'Admin'
        AND updated_by = private.current_ustadz_id()
    );

-- 2) Validasi data setoran di database (NOT VALID: data lama tidak diperiksa ulang,
--    data baru wajib memenuhi aturan).
ALTER TABLE public.setoran
    DROP CONSTRAINT IF EXISTS setoran_juz_rentang,
    DROP CONSTRAINT IF EXISTS setoran_ayat_urut;

ALTER TABLE public.setoran
    ADD CONSTRAINT setoran_juz_rentang
        CHECK (juz IS NULL OR juz BETWEEN 1 AND 30) NOT VALID,
    ADD CONSTRAINT setoran_ayat_urut
        CHECK (
            ayat_mulai IS NULL OR ayat_selesai IS NULL
            OR surah IS DISTINCT FROM surah_selesai
            OR ayat_selesai >= ayat_mulai
        ) NOT VALID;

-- 3) Tanggal setoran tidak boleh melewati hari ini (zona waktu WIB).
DROP POLICY IF EXISTS setoran_insert_by_ustadz ON public.setoran;
CREATE POLICY setoran_insert_by_ustadz
    ON public.setoran FOR INSERT TO authenticated
    WITH CHECK (
        private.current_app_role() IN ('Admin', 'Ustadz')
        AND id_ustadz = private.current_ustadz_id()
        AND tanggal <= (now() AT TIME ZONE 'Asia/Jakarta')::date
    );

COMMIT;
