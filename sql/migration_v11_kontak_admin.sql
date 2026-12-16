-- Kontak Admin untuk tombol "Lupa password?" di halaman login.
-- Nomor ini sengaja bisa dibaca tanpa login (hanya nomor WhatsApp admin, bukan data santri).
-- Jalankan setelah migration_v10_nomor_wa.sql.

BEGIN;

CREATE TABLE IF NOT EXISTS public.kontak_admin (
    id          SMALLINT PRIMARY KEY CHECK (id = 1),
    nama        VARCHAR(100),
    wa_admin    VARCHAR(15) CHECK (wa_admin IS NULL OR wa_admin ~ '^[0-9]{8,15}$'),
    updated_by  INTEGER,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.kontak_admin ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.kontak_admin FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.kontak_admin TO anon, authenticated;
GRANT INSERT, UPDATE ON public.kontak_admin TO authenticated;

DROP POLICY IF EXISTS kontak_admin_select_semua ON public.kontak_admin;
CREATE POLICY kontak_admin_select_semua
    ON public.kontak_admin FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS kontak_admin_insert_by_admin ON public.kontak_admin;
CREATE POLICY kontak_admin_insert_by_admin
    ON public.kontak_admin FOR INSERT TO authenticated
    WITH CHECK (private.current_app_role() = 'Admin');

DROP POLICY IF EXISTS kontak_admin_update_by_admin ON public.kontak_admin;
CREATE POLICY kontak_admin_update_by_admin
    ON public.kontak_admin FOR UPDATE TO authenticated
    USING (private.current_app_role() = 'Admin')
    WITH CHECK (private.current_app_role() = 'Admin');

INSERT INTO public.kontak_admin (id, nama) VALUES (1, 'Admin Pesantren')
ON CONFLICT (id) DO NOTHING;

COMMIT;
