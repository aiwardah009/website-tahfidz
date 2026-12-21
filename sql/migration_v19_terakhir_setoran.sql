-- MIGRATION V19: fungsi agregasi "setoran terakhir" dan indeks pendukung.
--
-- Dashboard dan daftar "perlu perhatian" hanya membutuhkan TANGGAL SETORAN TERAKHIR per santri
-- (Ziyadah dan Murajaah). Sebelumnya aplikasi menarik seluruh riwayat setoran setiap dashboard
-- dibuka, sehingga makin lambat tiap bulan dan terpotong di 1000 baris. Fungsi ini menghitungnya
-- di database dan hanya mengembalikan satu baris per santri dan jenis.
--
-- Jalankan setelah migration_v18_enam_jenis_kegiatan.sql. Aman dijalankan berulang kali.
-- Bila migrasi ini belum dijalankan, aplikasi tetap berjalan dengan cara lama (berhalaman, lebih lambat).
--
-- SECURITY INVOKER: aturan RLS tetap berlaku. Admin/Ustadz melihat semua santri,
-- Santri hanya melihat datanya sendiri.

BEGIN;

CREATE INDEX IF NOT EXISTS setoran_santri_jenis_tanggal_idx
    ON public.setoran (id_santri, jenis, tanggal DESC);

CREATE INDEX IF NOT EXISTS setoran_tanggal_idx
    ON public.setoran (tanggal);

CREATE OR REPLACE FUNCTION public.terakhir_setoran()
RETURNS TABLE (id_santri integer, jenis text, tanggal date)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT s.id_santri::integer, s.jenis::text, MAX(s.tanggal)::date
      FROM public.setoran AS s
     WHERE s.jenis IN ('Ziyadah', 'Murajaah')
     GROUP BY s.id_santri, s.jenis
$$;

REVOKE ALL ON FUNCTION public.terakhir_setoran() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.terakhir_setoran() TO authenticated;

COMMIT;
