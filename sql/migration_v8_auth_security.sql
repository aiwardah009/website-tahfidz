-- MIGRATION V8: Supabase Auth, server-controlled roles, and least-privilege RLS.
-- Review legacy Admin rows first. Set BOOTSTRAP_ADMIN_USERNAMES in the Edge
-- Function secrets to a comma-separated allowlist of verified Admin usernames.
-- Do not run this migration until the Edge Function is deployed and configured.
-- This file is intentionally not executed by the application.

BEGIN;

ALTER TABLE public.santri
    ADD COLUMN IF NOT EXISTS dibuat_pada TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.jadwal
    ADD COLUMN IF NOT EXISTS dibuat_pada TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS diubah_pada TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS tanggal DATE,
    ADD COLUMN IF NOT EXISTS waktu TIME,
    ADD COLUMN IF NOT EXISTS id_pembuat INT REFERENCES public.ustadz(id) ON DELETE SET NULL;

ALTER TABLE public.jadwal
    ALTER COLUMN tanggal SET DEFAULT CURRENT_DATE,
    ALTER COLUMN waktu SET DEFAULT LOCALTIME;

ALTER TABLE public.ustadz
    ALTER COLUMN password DROP NOT NULL;

-- Support both historical schemas that named this column ayat_akhir and
-- current application queries that use ayat_selesai.
ALTER TABLE public.setoran
    ADD COLUMN IF NOT EXISTS ayat_selesai INT;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'setoran'
          AND column_name = 'ayat_akhir'
    ) THEN
        EXECUTE 'UPDATE public.setoran
                 SET ayat_selesai = ayat_akhir
                 WHERE ayat_selesai IS NULL';
    END IF;
END
$$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'setoran'
          AND column_name = 'ayat_akhir'
    ) THEN
        EXECUTE 'ALTER TABLE public.setoran ALTER COLUMN ayat_akhir DROP NOT NULL';
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.app_profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    auth_email TEXT NOT NULL UNIQUE,
    app_role TEXT NOT NULL CHECK (app_role IN ('Admin', 'Ustadz', 'Santri')),
    santri_id INT UNIQUE REFERENCES public.santri(id) ON DELETE CASCADE,
    ustadz_id INT UNIQUE REFERENCES public.ustadz(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT app_profiles_account_link_check CHECK (
        (app_role = 'Santri' AND santri_id IS NOT NULL AND ustadz_id IS NULL)
        OR
        (app_role IN ('Admin', 'Ustadz') AND ustadz_id IS NOT NULL AND santri_id IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS app_profiles_username_idx
    ON public.app_profiles (LOWER(username));
CREATE INDEX IF NOT EXISTS app_profiles_ustadz_id_idx
    ON public.app_profiles (ustadz_id);

CREATE TABLE IF NOT EXISTS public.pengaturan (
    id SERIAL PRIMARY KEY,
    jenis VARCHAR(10) UNIQUE NOT NULL CHECK (jenis IN ('Ziyadah', 'Murajaah')),
    batas_peringatan INT NOT NULL DEFAULT 7 CHECK (batas_peringatan >= 1),
    batas_merah INT NOT NULL DEFAULT 30 CHECK (batas_merah >= 1),
    updated_by INT REFERENCES public.ustadz(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (batas_merah > batas_peringatan)
);

CREATE TABLE IF NOT EXISTS public.legacy_login_attempts (
    id BIGSERIAL PRIMARY KEY,
    username_hash TEXT NOT NULL,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS legacy_login_attempts_window_idx
    ON public.legacy_login_attempts (username_hash, attempted_at);
CREATE INDEX IF NOT EXISTS legacy_login_attempts_cleanup_idx
    ON public.legacy_login_attempts (attempted_at);

INSERT INTO public.pengaturan (jenis, batas_peringatan, batas_merah)
VALUES ('Ziyadah', 7, 30), ('Murajaah', 7, 30)
ON CONFLICT (jenis) DO NOTHING;

CREATE OR REPLACE FUNCTION public.reserve_legacy_login_attempt(p_username_hash TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    attempt_count INT;
BEGIN
    IF p_username_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Invalid username hash';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_username_hash, 0));
    DELETE FROM public.legacy_login_attempts
    WHERE attempted_at < pg_catalog.now() - INTERVAL '1 day';

    SELECT COUNT(*) INTO attempt_count
    FROM public.legacy_login_attempts
    WHERE username_hash = p_username_hash
      AND attempted_at >= pg_catalog.now() - INTERVAL '15 minutes';

    IF attempt_count >= 5 THEN
        RETURN FALSE;
    END IF;

    INSERT INTO public.legacy_login_attempts (username_hash) VALUES (p_username_hash);
    RETURN TRUE;
END
$$;

CREATE OR REPLACE FUNCTION public.clear_legacy_login_attempts(p_username_hash TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF p_username_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Invalid username hash';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_username_hash, 0));
    DELETE FROM public.legacy_login_attempts
    WHERE username_hash = p_username_hash;
END
$$;

REVOKE ALL ON FUNCTION public.reserve_legacy_login_attempt(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clear_legacy_login_attempts(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_legacy_login_attempt(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.clear_legacy_login_attempts(TEXT) TO service_role;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.current_app_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.app_role
    FROM public.app_profiles AS p
    WHERE p.user_id = auth.uid()
      AND p.is_active
$$;

CREATE OR REPLACE FUNCTION private.current_santri_id()
RETURNS INT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.santri_id
    FROM public.app_profiles AS p
    WHERE p.user_id = auth.uid()
      AND p.is_active
$$;

CREATE OR REPLACE FUNCTION private.current_ustadz_id()
RETURNS INT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.ustadz_id
    FROM public.app_profiles AS p
    WHERE p.user_id = auth.uid()
      AND p.is_active
$$;

REVOKE ALL ON FUNCTION private.current_app_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_santri_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_ustadz_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_app_role() TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_santri_id() TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_ustadz_id() TO authenticated;

-- Remove any earlier permissive policy: PostgreSQL combines permissive policies
-- with OR, so adding restrictive policies without removing old ones is unsafe.
DO $$
DECLARE
    policy_row RECORD;
BEGIN
    FOR policy_row IN
        SELECT schemaname, tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN (
              'santri', 'ustadz', 'setoran', 'jadwal', 'pengaturan',
              'app_profiles', 'legacy_login_attempts'
          )
    LOOP
        EXECUTE format(
            'DROP POLICY %I ON %I.%I',
            policy_row.policyname,
            policy_row.schemaname,
            policy_row.tablename
        );
    END LOOP;
END
$$;

ALTER TABLE public.santri ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ustadz ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.setoran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jadwal ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengaturan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legacy_login_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.santri, public.ustadz, public.setoran,
    public.jadwal, public.pengaturan, public.app_profiles FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.legacy_login_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.app_profiles, public.legacy_login_attempts TO service_role;
GRANT ALL ON TABLE public.santri, public.ustadz TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.legacy_login_attempts_id_seq TO service_role;
REVOKE ALL ON TABLE public.santri, public.ustadz, public.setoran,
    public.jadwal, public.pengaturan, public.app_profiles FROM authenticated;

DO $$
DECLARE
    view_name TEXT;
BEGIN
    FOREACH view_name IN ARRAY ARRAY[
        'view_laporan_setoran',
        'view_rekap_jenis_setoran',
        'view_rekap_santri'
    ]
    LOOP
        IF to_regclass('public.' || view_name) IS NOT NULL THEN
            EXECUTE format(
                'REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',
                view_name
            );
        END IF;
    END LOOP;
END
$$;

GRANT SELECT (id, kode, nama, kelompok, kelas, halaqoh, status, dibuat_pada)
    ON public.santri TO authenticated;
GRANT SELECT (id, nama)
    ON public.ustadz TO authenticated;
GRANT SELECT, INSERT
    ON public.setoran TO authenticated;
GRANT SELECT
    ON public.jadwal TO authenticated;
GRANT INSERT (nama_kegiatan, kelompok, halaqoh, keterangan, tanggal, waktu, id_pembuat)
    ON public.jadwal TO authenticated;
GRANT SELECT
    ON public.pengaturan TO authenticated;
GRANT INSERT (jenis, batas_peringatan, batas_merah, updated_by, updated_at),
    UPDATE (batas_peringatan, batas_merah, updated_by, updated_at)
    ON public.pengaturan TO authenticated;
GRANT SELECT (user_id, username, app_role, santri_id, ustadz_id, is_active, created_at)
    ON public.app_profiles TO authenticated;

DO $$
DECLARE
    table_name TEXT;
    sequence_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'santri',
        'ustadz',
        'setoran',
        'jadwal',
        'pengaturan'
    ]
    LOOP
        sequence_name := pg_get_serial_sequence('public.' || table_name, 'id');
        IF sequence_name IS NOT NULL THEN
            EXECUTE format(
                'REVOKE ALL ON SEQUENCE %s FROM PUBLIC, anon, authenticated',
                sequence_name
            );
            IF table_name IN ('setoran', 'jadwal', 'pengaturan') THEN
                EXECUTE format(
                    'GRANT USAGE, SELECT ON SEQUENCE %s TO authenticated',
                    sequence_name
                );
            END IF;
            IF table_name IN ('santri', 'ustadz') THEN
                EXECUTE format(
                    'GRANT USAGE, SELECT ON SEQUENCE %s TO service_role',
                    sequence_name
                );
            END IF;
        END IF;
    END LOOP;
END
$$;

CREATE POLICY santri_select_by_role
    ON public.santri FOR SELECT TO authenticated
    USING (
        private.current_app_role() IN ('Admin', 'Ustadz')
        OR id = private.current_santri_id()
    );

CREATE POLICY ustadz_select_authenticated
    ON public.ustadz FOR SELECT TO authenticated
    USING (private.current_app_role() IN ('Admin', 'Ustadz', 'Santri'));

CREATE POLICY app_profiles_select_self_or_admin
    ON public.app_profiles FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR private.current_app_role() = 'Admin');

CREATE POLICY setoran_select_by_role
    ON public.setoran FOR SELECT TO authenticated
    USING (
        private.current_app_role() IN ('Admin', 'Ustadz')
        OR id_santri = private.current_santri_id()
    );

CREATE POLICY setoran_insert_by_ustadz
    ON public.setoran FOR INSERT TO authenticated
    WITH CHECK (
        private.current_app_role() IN ('Admin', 'Ustadz')
        AND id_ustadz = private.current_ustadz_id()
    );

CREATE POLICY jadwal_select_authenticated
    ON public.jadwal FOR SELECT TO authenticated
    USING (private.current_app_role() IN ('Admin', 'Ustadz', 'Santri'));

CREATE POLICY jadwal_insert_by_admin
    ON public.jadwal FOR INSERT TO authenticated
    WITH CHECK (
        private.current_app_role() = 'Admin'
        AND id_pembuat = private.current_ustadz_id()
    );

CREATE POLICY pengaturan_select_authenticated
    ON public.pengaturan FOR SELECT TO authenticated
    USING (private.current_app_role() IN ('Admin', 'Ustadz', 'Santri'));

CREATE POLICY pengaturan_insert_by_admin
    ON public.pengaturan FOR INSERT TO authenticated
    WITH CHECK (
        private.current_app_role() = 'Admin'
        AND updated_by = private.current_ustadz_id()
    );

CREATE POLICY pengaturan_update_by_admin
    ON public.pengaturan FOR UPDATE TO authenticated
    USING (private.current_app_role() = 'Admin')
    WITH CHECK (
        private.current_app_role() = 'Admin'
        AND updated_by = private.current_ustadz_id()
    );

COMMIT;
