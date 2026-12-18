-- MIGRATION V16: hapus halaqoh dari data santri.
-- Jalankan setelah aplikasi dan Edge Function baru sudah dideploy.
-- Pastikan pengguna sudah memuat ulang aplikasi versi terbaru sebelum menjalankannya.

BEGIN;

LOCK TABLE public.santri IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
    ada_view_laporan BOOLEAN := to_regclass('public.view_laporan_setoran') IS NOT NULL;
    ada_view_rekap BOOLEAN := to_regclass('public.view_rekap_santri') IS NOT NULL;
    definisi_view_laporan TEXT;
    definisi_view_rekap TEXT;
BEGIN
    IF ada_view_laporan THEN
        definisi_view_laporan :=
            pg_get_viewdef('public.view_laporan_setoran'::regclass, TRUE);
        definisi_view_laporan := regexp_replace(
            definisi_view_laporan,
            ',[[:space:]]*([[:alnum:]_]+\.)?"?halaqoh"?([[:space:]]+AS[[:space:]]+"?[[:alnum:]_]+"?)?',
            '',
            'gi'
        );
        definisi_view_laporan := regexp_replace(
            definisi_view_laporan,
            '((SELECT|GROUP BY)[[:space:]]+)([[:alnum:]_]+\.)?"?halaqoh"?([[:space:]]+AS[[:space:]]+"?[[:alnum:]_]+"?)?[[:space:]]*,[[:space:]]*',
            '\1',
            'gi'
        );
        EXECUTE 'DROP VIEW public.view_laporan_setoran';
    END IF;

    IF ada_view_rekap THEN
        definisi_view_rekap :=
            pg_get_viewdef('public.view_rekap_santri'::regclass, TRUE);
        definisi_view_rekap := regexp_replace(
            definisi_view_rekap,
            ',[[:space:]]*([[:alnum:]_]+\.)?"?halaqoh"?([[:space:]]+AS[[:space:]]+"?[[:alnum:]_]+"?)?',
            '',
            'gi'
        );
        definisi_view_rekap := regexp_replace(
            definisi_view_rekap,
            '((SELECT|GROUP BY)[[:space:]]+)([[:alnum:]_]+\.)?"?halaqoh"?([[:space:]]+AS[[:space:]]+"?[[:alnum:]_]+"?)?[[:space:]]*,[[:space:]]*',
            '\1',
            'gi'
        );
        EXECUTE 'DROP VIEW public.view_rekap_santri';
    END IF;

    EXECUTE 'ALTER TABLE public.santri DROP COLUMN IF EXISTS halaqoh';

    IF ada_view_laporan THEN
        EXECUTE 'CREATE VIEW public.view_laporan_setoran AS ' ||
            definisi_view_laporan;
        EXECUTE 'REVOKE ALL ON TABLE public.view_laporan_setoran FROM PUBLIC, anon, authenticated';
    END IF;

    IF ada_view_rekap THEN
        EXECUTE 'CREATE VIEW public.view_rekap_santri AS ' ||
            definisi_view_rekap;
        EXECUTE 'REVOKE ALL ON TABLE public.view_rekap_santri FROM PUBLIC, anon, authenticated';
    END IF;
END;
$$;

COMMIT;
