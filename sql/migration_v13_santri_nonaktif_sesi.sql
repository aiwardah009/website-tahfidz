-- MIGRATION V13: santri Tidak Aktif tidak bisa lagi memakai aplikasi,
-- dan sesi login dapat dicabut dari server.
-- Jalankan setelah migration_v12_pengaturan_permissions.sql. Aman dijalankan berulang kali.
-- Setelah menjalankan file ini, deploy ulang Edge Function manage-accounts.

BEGIN;

-- 1) Fungsi peran: akun santri hanya dianggap valid bila status santri = 'Aktif'.
--    Semua kebijakan RLS memakai fungsi ini, jadi santri Tidak Aktif otomatis
--    tidak bisa membaca apa pun, walaupun token loginnya masih berlaku.
CREATE OR REPLACE FUNCTION private.current_app_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.app_role
    FROM public.app_profiles AS p
    LEFT JOIN public.santri AS s ON s.id = p.santri_id
    WHERE p.user_id = auth.uid()
      AND p.is_active
      AND (p.santri_id IS NULL OR s.status = 'Aktif')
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
    JOIN public.santri AS s ON s.id = p.santri_id
    WHERE p.user_id = auth.uid()
      AND p.is_active
      AND s.status = 'Aktif'
$$;

-- 2) Fungsi untuk mencabut semua sesi login satu akun (hanya dipanggil Edge Function).
CREATE OR REPLACE FUNCTION public.revoke_user_sessions(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    DELETE FROM auth.sessions WHERE user_id = p_user_id;
END
$$;

REVOKE ALL ON FUNCTION public.revoke_user_sessions(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_user_sessions(UUID) TO service_role;

-- 3) Saat status santri diubah menjadi bukan 'Aktif' (misalnya lewat Table Editor),
--    semua sesi login santri itu otomatis dicabut.
CREATE OR REPLACE FUNCTION public.cabut_sesi_santri_nonaktif()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM 'Aktif' THEN
        DELETE FROM auth.sessions
        WHERE user_id IN (SELECT user_id FROM public.app_profiles WHERE santri_id = NEW.id);
    END IF;
    RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.cabut_sesi_santri_nonaktif() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_cabut_sesi_santri_nonaktif ON public.santri;
CREATE TRIGGER trg_cabut_sesi_santri_nonaktif
    AFTER UPDATE OF status ON public.santri
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION public.cabut_sesi_santri_nonaktif();

COMMIT;
