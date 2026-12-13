-- ============================================================
-- DATABASE FINAL SISTEM TAHFIDZ V6
-- Reset total + struktur final + RLS kompatibel custom login
-- ============================================================

BEGIN;

DROP TABLE IF EXISTS setoran CASCADE;
DROP TABLE IF EXISTS jadwal CASCADE;
DROP TABLE IF EXISTS santri CASCADE;
DROP TABLE IF EXISTS ustadz CASCADE;

CREATE TABLE santri (
    id SERIAL PRIMARY KEY,
    kode VARCHAR(20) UNIQUE,
    nama VARCHAR(100) NOT NULL,
    kelompok VARCHAR(20) NOT NULL CHECK (kelompok IN ('Sore','Malam')),
    kelas VARCHAR(50) NOT NULL,
    halaqoh VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif','Tidak Aktif')),
    username VARCHAR(50) UNIQUE,
    password VARCHAR(255),
    password_diubah_pada TIMESTAMP,
    dibuat_pada TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE ustadz (
    id SERIAL PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    level VARCHAR(20) NOT NULL DEFAULT 'Ustadz' CHECK (level IN ('Admin','Ustadz')),
    password_diubah_pada TIMESTAMP,
    dibuat_pada TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE setoran (
    id SERIAL PRIMARY KEY,
    tanggal DATE NOT NULL,
    id_santri INT NOT NULL REFERENCES santri(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    jenis VARCHAR(30) NOT NULL CHECK (jenis IN ('Ziyadah','Murajaah','Ujian Setengah Juz','Tasmi')),
    juz INT NOT NULL CHECK (juz BETWEEN 1 AND 30),
    surah VARCHAR(100) NOT NULL,
    ayat_mulai INT NOT NULL CHECK (ayat_mulai >= 1),
    surah_selesai VARCHAR(100) NOT NULL,
    ayat_akhir INT NOT NULL CHECK (ayat_akhir >= 1),
    predikat VARCHAR(30) NOT NULL,
    catatan TEXT,
    id_ustadz INT NOT NULL REFERENCES ustadz(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    dibuat_pada TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_setoran_tanggal ON setoran(tanggal);
CREATE INDEX idx_setoran_santri ON setoran(id_santri);
CREATE INDEX idx_setoran_jenis ON setoran(jenis);
CREATE INDEX idx_setoran_ustadz ON setoran(id_ustadz);
CREATE INDEX idx_setoran_juz ON setoran(juz);
CREATE TABLE jadwal (
    id SERIAL PRIMARY KEY,
    nama_kegiatan VARCHAR(100) NOT NULL,
    kelompok VARCHAR(20) NOT NULL CHECK (kelompok IN ('Sore','Malam')),
    halaqoh VARCHAR(50) NOT NULL,
    keterangan TEXT,
    tanggal DATE NOT NULL,
    waktu TIME NOT NULL,
    dibuat_pada TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_jadwal_tanggal ON jadwal(tanggal);
CREATE INDEX idx_jadwal_kelompok ON jadwal(kelompok);
CREATE INDEX idx_jadwal_halaqoh ON jadwal(halaqoh);

INSERT INTO ustadz (nama, username, password, level)
VALUES ('Admin Utama', 'admin', 'GANTI_DENGAN_HASH_BCRYPT_60_CHAR', 'Admin');

CREATE OR REPLACE VIEW view_laporan_setoran AS
SELECT s.id,s.tanggal,s.id_santri,san.kode AS kode_santri,san.nama AS nama_santri,
       san.kelompok,san.kelas,san.halaqoh,s.jenis,s.juz,s.surah AS surah_mulai,
       s.ayat_mulai,s.surah_selesai,s.ayat_akhir,s.predikat,s.catatan,
       s.id_ustadz,u.nama AS nama_ustadz,s.dibuat_pada
FROM setoran s JOIN santri san ON san.id=s.id_santri JOIN ustadz u ON u.id=s.id_ustadz;

CREATE OR REPLACE VIEW view_rekap_jenis_setoran AS
SELECT jenis, COUNT(*) AS jumlah FROM setoran GROUP BY jenis ORDER BY jenis;

CREATE OR REPLACE VIEW view_rekap_santri AS
SELECT san.id,san.kode,san.nama,san.kelompok,san.kelas,san.halaqoh,san.status,
       COUNT(s.id) AS total_pencatatan,
       COUNT(*) FILTER (WHERE s.jenis='Ziyadah') AS total_ziyadah,
       COUNT(*) FILTER (WHERE s.jenis='Murajaah') AS total_murajaah,
       COUNT(*) FILTER (WHERE s.jenis='Ujian Setengah Juz') AS total_ujian,
       COUNT(*) FILTER (WHERE s.jenis='Tasmi') AS total_tasmi,
       COUNT(*) FILTER (WHERE s.predikat='Lulus') AS total_lulus,
       COUNT(*) FILTER (WHERE s.predikat='Ulang') AS total_ulang
FROM santri san LEFT JOIN setoran s ON s.id_santri=san.id
GROUP BY san.id,san.kode,san.nama,san.kelompok,san.kelas,san.halaqoh,san.status;

-- RLS: aplikasi V6 masih menggunakan custom login/localStorage,
-- bukan Supabase Auth. Karena itu auth.uid() belum bisa dipakai.
ALTER TABLE santri ENABLE ROW LEVEL SECURITY;
ALTER TABLE ustadz ENABLE ROW LEVEL SECURITY;
ALTER TABLE setoran ENABLE ROW LEVEL SECURITY;
ALTER TABLE jadwal ENABLE ROW LEVEL SECURITY;

CREATE POLICY "santri_select" ON santri FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY "santri_insert" ON santri FOR INSERT TO anon,authenticated WITH CHECK (true);
CREATE POLICY "santri_update" ON santri FOR UPDATE TO anon,authenticated USING (true) WITH CHECK (true);
CREATE POLICY "ustadz_select" ON ustadz FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY "ustadz_insert" ON ustadz FOR INSERT TO anon,authenticated WITH CHECK (true);
CREATE POLICY "ustadz_update" ON ustadz FOR UPDATE TO anon,authenticated USING (true) WITH CHECK (true);
CREATE POLICY "ustadz_delete" ON ustadz FOR DELETE TO anon,authenticated USING (true);
CREATE POLICY "setoran_select" ON setoran FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY "setoran_insert" ON setoran FOR INSERT TO anon,authenticated WITH CHECK (true);
CREATE POLICY "setoran_update" ON setoran FOR UPDATE TO anon,authenticated USING (true) WITH CHECK (true);
CREATE POLICY "setoran_delete" ON setoran FOR DELETE TO anon,authenticated USING (true);
CREATE POLICY "jadwal_select" ON jadwal FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY "jadwal_insert" ON jadwal FOR INSERT TO anon,authenticated WITH CHECK (true);
CREATE POLICY "jadwal_update" ON jadwal FOR UPDATE TO anon,authenticated USING (true) WITH CHECK (true);
CREATE POLICY "jadwal_delete" ON jadwal FOR DELETE TO anon,authenticated USING (true);

COMMIT;
