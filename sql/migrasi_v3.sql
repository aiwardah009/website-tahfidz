-- Migrasi v3: fitur "lama tidak setoran", notifikasi jadwal baru, dan pembaruan otomatis.
-- AMAN dijalankan berulang kali. Tidak menghapus atau mengubah data yang sudah ada.
-- Jalankan di Supabase > SQL Editor.

-- 1) Tanggal pendaftaran santri (dipakai untuk menghitung santri yang belum pernah setoran)
--    Santri yang sudah ada akan diberi tanggal migrasi ini.
ALTER TABLE santri ADD COLUMN IF NOT EXISTS dibuat_pada TIMESTAMPTZ DEFAULT NOW();

-- 2) Jadwal: kapan dibuat/diubah dan siapa pembuatnya (dipakai untuk notifikasi "jadwal baru")
ALTER TABLE jadwal ADD COLUMN IF NOT EXISTS dibuat_pada TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE jadwal ADD COLUMN IF NOT EXISTS diubah_pada TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE jadwal ADD COLUMN IF NOT EXISTS id_pembuat INT REFERENCES ustadz(id) ON DELETE SET NULL;

-- 3) Pengaturan batas hari "lama tidak setoran" (diatur Admin, terpisah untuk Ziyadah dan Murajaah)
CREATE TABLE IF NOT EXISTS pengaturan (
    id SERIAL PRIMARY KEY,
    jenis VARCHAR(10) UNIQUE NOT NULL CHECK (jenis IN ('Ziyadah', 'Murajaah')),
    batas_peringatan INT NOT NULL DEFAULT 7 CHECK (batas_peringatan >= 1),
    batas_merah INT NOT NULL DEFAULT 30 CHECK (batas_merah >= 1),
    updated_by INT REFERENCES ustadz(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (batas_merah > batas_peringatan)
);
INSERT INTO pengaturan (jenis, batas_peringatan, batas_merah)
VALUES ('Ziyadah', 7, 30), ('Murajaah', 7, 30)
ON CONFLICT (jenis) DO NOTHING;

-- 4) Pembaruan otomatis (Supabase Realtime) untuk setoran dan jadwal
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'setoran') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.setoran;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'jadwal') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.jadwal;
    END IF;
  END IF;
END $$;
-- Catatan: seperti tabel lain, tabel pengaturan dibiarkan tanpa RLS (lihat README bagian keamanan).
