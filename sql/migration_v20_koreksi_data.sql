-- MIGRATION V20: koreksi data dengan jejak audit.
--
-- Menambahkan:
--   1) Tabel jejak_audit: catatan siapa mengubah/menghapus apa, kapan, dan mengapa.
--   2) Fungsi ubah_setoran(...)   : koreksi setoran (Admin kapan saja; Ustadz hanya setoran
--                                   miliknya sendiri dalam 24 jam setelah dicatat).
--   3) Fungsi hapus_setoran(...)  : hapus setoran dengan aturan hak akses yang sama.
--   4) Fungsi ubah_santri(...)    : ubah nama, kelas, kelompok, dan status santri (khusus Admin).
--
-- Tabel setoran dan santri TETAP tidak bisa diubah langsung dari aplikasi (tidak ada GRANT
-- UPDATE/DELETE); semua koreksi wajib lewat fungsi di bawah, sehingga selalu terekam.
-- Setiap koreksi wajib menyertakan alasan.
--
-- Jalankan setelah migration_v19_terakhir_setoran.sql. Aman dijalankan berulang kali.

BEGIN;

-- ---------------------------------------------------------------------------------------
-- 1) Jejak audit
-- ---------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.jejak_audit (
    id              BIGSERIAL PRIMARY KEY,
    waktu           TIMESTAMPTZ NOT NULL DEFAULT now(),
    tabel           TEXT NOT NULL,
    id_baris        BIGINT,
    aksi            TEXT NOT NULL,
    data_lama       JSONB,
    data_baru       JSONB,
    alasan          TEXT,
    oleh_user       UUID,
    oleh_ustadz_id  INTEGER,
    oleh_nama       TEXT
);

CREATE INDEX IF NOT EXISTS jejak_audit_waktu_idx ON public.jejak_audit (waktu DESC);
CREATE INDEX IF NOT EXISTS jejak_audit_tabel_idx ON public.jejak_audit (tabel, id_baris);

ALTER TABLE public.jejak_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.jejak_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.jejak_audit TO authenticated;
GRANT ALL ON public.jejak_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.jejak_audit_id_seq TO service_role;

DROP POLICY IF EXISTS jejak_audit_select_admin ON public.jejak_audit;
CREATE POLICY jejak_audit_select_admin ON public.jejak_audit
    FOR SELECT TO authenticated
    USING (private.current_app_role() = 'Admin');

-- ---------------------------------------------------------------------------------------
-- 2) Koreksi setoran
-- ---------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ubah_setoran(p_id integer, p_perubahan jsonb, p_alasan text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role   text    := private.current_app_role();
    v_ustadz integer := private.current_ustadz_id();
    v_lama   public.setoran%ROWTYPE;
    v_baru   public.setoran%ROWTYPE;
    v_kunci  text;
    v_boleh  text[] := ARRAY['id_santri', 'jenis', 'tanggal', 'juz', 'surah', 'surah_selesai',
                             'ayat_mulai', 'ayat_selesai', 'predikat', 'catatan'];
BEGIN
    IF v_role IS NULL OR v_role NOT IN ('Admin', 'Ustadz') THEN
        RAISE EXCEPTION 'Anda tidak berhak mengoreksi setoran.' USING ERRCODE = '42501';
    END IF;
    IF p_alasan IS NULL OR btrim(p_alasan) = '' THEN
        RAISE EXCEPTION 'Alasan koreksi wajib diisi.' USING ERRCODE = '22023';
    END IF;
    IF p_perubahan IS NULL OR jsonb_typeof(p_perubahan) <> 'object' OR p_perubahan = '{}'::jsonb THEN
        RAISE EXCEPTION 'Tidak ada perubahan yang dikirim.' USING ERRCODE = '22023';
    END IF;
    FOR v_kunci IN SELECT jsonb_object_keys(p_perubahan) LOOP
        IF NOT (v_kunci = ANY (v_boleh)) THEN
            RAISE EXCEPTION 'Kolom % tidak boleh diubah.', v_kunci USING ERRCODE = '22023';
        END IF;
    END LOOP;

    SELECT * INTO v_lama FROM public.setoran WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Setoran tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_role = 'Ustadz' AND NOT (v_lama.id_ustadz = v_ustadz
                                  AND v_lama.dibuat_pada >= now() - interval '24 hours') THEN
        RAISE EXCEPTION 'Ustadz hanya dapat mengoreksi setoran miliknya dalam 24 jam setelah dicatat. Hubungi Admin.'
            USING ERRCODE = '42501';
    END IF;

    v_baru := jsonb_populate_record(v_lama, p_perubahan);

    UPDATE public.setoran
       SET id_santri     = v_baru.id_santri,
           jenis         = v_baru.jenis,
           tanggal       = v_baru.tanggal,
           juz           = v_baru.juz,
           surah         = v_baru.surah,
           surah_selesai = v_baru.surah_selesai,
           ayat_mulai    = v_baru.ayat_mulai,
           ayat_selesai  = v_baru.ayat_selesai,
           predikat      = v_baru.predikat,
           catatan       = v_baru.catatan
     WHERE id = p_id;

    INSERT INTO public.jejak_audit (tabel, id_baris, aksi, data_lama, data_baru, alasan, oleh_user, oleh_ustadz_id, oleh_nama)
    VALUES ('setoran', p_id, 'ubah', to_jsonb(v_lama), to_jsonb(v_baru), btrim(p_alasan), auth.uid(), v_ustadz,
            (SELECT u.nama FROM public.ustadz u WHERE u.id = v_ustadz));
END;
$$;

CREATE OR REPLACE FUNCTION public.hapus_setoran(p_id integer, p_alasan text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role   text    := private.current_app_role();
    v_ustadz integer := private.current_ustadz_id();
    v_lama   public.setoran%ROWTYPE;
BEGIN
    IF v_role IS NULL OR v_role NOT IN ('Admin', 'Ustadz') THEN
        RAISE EXCEPTION 'Anda tidak berhak menghapus setoran.' USING ERRCODE = '42501';
    END IF;
    IF p_alasan IS NULL OR btrim(p_alasan) = '' THEN
        RAISE EXCEPTION 'Alasan penghapusan wajib diisi.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_lama FROM public.setoran WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Setoran tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_role = 'Ustadz' AND NOT (v_lama.id_ustadz = v_ustadz
                                  AND v_lama.dibuat_pada >= now() - interval '24 hours') THEN
        RAISE EXCEPTION 'Ustadz hanya dapat menghapus setoran miliknya dalam 24 jam setelah dicatat. Hubungi Admin.'
            USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.setoran WHERE id = p_id;

    INSERT INTO public.jejak_audit (tabel, id_baris, aksi, data_lama, data_baru, alasan, oleh_user, oleh_ustadz_id, oleh_nama)
    VALUES ('setoran', p_id, 'hapus', to_jsonb(v_lama), NULL, btrim(p_alasan), auth.uid(), v_ustadz,
            (SELECT u.nama FROM public.ustadz u WHERE u.id = v_ustadz));
END;
$$;

-- ---------------------------------------------------------------------------------------
-- 3) Ubah data santri (khusus Admin). Hanya kolom aman yang dicatat di jejak audit.
-- ---------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ubah_santri(p_id integer, p_nama text, p_kelas text, p_kelompok text, p_status text, p_alasan text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role   text    := private.current_app_role();
    v_ustadz integer := private.current_ustadz_id();
    v_lama   public.santri%ROWTYPE;
    v_nama   text := btrim(coalesce(p_nama, ''));
    v_kelas  text := nullif(btrim(coalesce(p_kelas, '')), '');
BEGIN
    IF v_role IS DISTINCT FROM 'Admin' THEN
        RAISE EXCEPTION 'Hanya Admin yang dapat mengubah data santri.' USING ERRCODE = '42501';
    END IF;
    IF p_alasan IS NULL OR btrim(p_alasan) = '' THEN
        RAISE EXCEPTION 'Alasan perubahan wajib diisi.' USING ERRCODE = '22023';
    END IF;
    IF v_nama = '' OR char_length(v_nama) > 100 THEN
        RAISE EXCEPTION 'Nama santri wajib diisi (maksimal 100 karakter).' USING ERRCODE = '22023';
    END IF;
    IF v_kelas IS NOT NULL AND char_length(v_kelas) > 50 THEN
        RAISE EXCEPTION 'Kelas maksimal 50 karakter.' USING ERRCODE = '22023';
    END IF;
    IF p_kelompok IS NULL OR p_kelompok NOT IN ('Sore', 'Malam') THEN
        RAISE EXCEPTION 'Kelompok harus Sore atau Malam.' USING ERRCODE = '22023';
    END IF;
    IF p_status IS NULL OR p_status NOT IN ('Aktif', 'Nonaktif', 'Lulus', 'Pindah') THEN
        RAISE EXCEPTION 'Status harus Aktif, Nonaktif, Lulus, atau Pindah.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_lama FROM public.santri WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Santri tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.santri
       SET nama = v_nama, kelas = v_kelas, kelompok = p_kelompok, status = p_status
     WHERE id = p_id;

    INSERT INTO public.jejak_audit (tabel, id_baris, aksi, data_lama, data_baru, alasan, oleh_user, oleh_ustadz_id, oleh_nama)
    VALUES ('santri', p_id, 'ubah',
            jsonb_build_object('nama', v_lama.nama, 'kelas', v_lama.kelas, 'kelompok', v_lama.kelompok, 'status', v_lama.status),
            jsonb_build_object('nama', v_nama, 'kelas', v_kelas, 'kelompok', p_kelompok, 'status', p_status),
            btrim(p_alasan), auth.uid(), v_ustadz,
            (SELECT u.nama FROM public.ustadz u WHERE u.id = v_ustadz));
END;
$$;

REVOKE ALL ON FUNCTION public.ubah_setoran(integer, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hapus_setoran(integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ubah_santri(integer, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ubah_setoran(integer, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hapus_setoran(integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ubah_santri(integer, text, text, text, text, text) TO authenticated;

COMMIT;
