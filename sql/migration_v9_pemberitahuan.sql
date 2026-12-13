-- Pemberitahuan santri dan kontak WhatsApp.
-- Jalankan setelah migration_v8_auth_security.sql.

BEGIN;

ALTER TABLE public.santri
    ADD COLUMN IF NOT EXISTS wa_santri TEXT,
    ADD COLUMN IF NOT EXISTS wa_wali TEXT;

CREATE TABLE IF NOT EXISTS public.pemberitahuan (
    id BIGSERIAL PRIMARY KEY,
    judul VARCHAR(120) NOT NULL,
    isi TEXT NOT NULL,
    target_kelompok VARCHAR(20) CHECK (target_kelompok IN ('Sore', 'Malam')),
    target_santri_id INT REFERENCES public.santri(id) ON DELETE CASCADE,
    id_pembuat INT NOT NULL REFERENCES public.ustadz(id) ON DELETE RESTRICT,
    dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (target_santri_id IS NULL OR target_kelompok IS NULL)
);

CREATE INDEX IF NOT EXISTS pemberitahuan_target_santri_idx
    ON public.pemberitahuan (target_santri_id, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS pemberitahuan_target_kelompok_idx
    ON public.pemberitahuan (target_kelompok, dibuat_pada DESC);

ALTER TABLE public.pemberitahuan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pemberitahuan FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.pemberitahuan TO authenticated;
GRANT INSERT (judul, isi, target_kelompok, target_santri_id, id_pembuat)
    ON public.pemberitahuan TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.pemberitahuan_id_seq TO authenticated;
GRANT SELECT (wa_santri, wa_wali) ON public.santri TO authenticated;

CREATE POLICY pemberitahuan_select_by_role
    ON public.pemberitahuan FOR SELECT TO authenticated
    USING (
        private.current_app_role() IN ('Admin', 'Ustadz')
        OR (
            private.current_app_role() = 'Santri'
            AND (
                target_santri_id = private.current_santri_id()
                OR (
                    target_santri_id IS NULL
                    AND (
                        target_kelompok IS NULL
                        OR EXISTS (
                            SELECT 1
                            FROM public.santri AS penerima
                            WHERE penerima.id = private.current_santri_id()
                              AND penerima.kelompok = pemberitahuan.target_kelompok
                        )
                    )
                )
            )
        )
    );

CREATE POLICY pemberitahuan_insert_staff
    ON public.pemberitahuan FOR INSERT TO authenticated
    WITH CHECK (
        private.current_app_role() IN ('Admin', 'Ustadz')
        AND id_pembuat = private.current_ustadz_id()
    );

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_publication
        WHERE pubname = 'supabase_realtime'
    ) AND NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'pemberitahuan'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.pemberitahuan;
    END IF;
END
$$;

COMMIT;
