-- Schema Database Sistem Informasi Tahfidz Santri (Versi 2 — mengikuti revisi pesantren)
-- 4 tabel: santri, ustadz, setoran, jadwal
-- Jalankan di Supabase SQL Editor

-- ============================================
-- 1. TABEL SANTRI (tanpa NIS, ID otomatis)
-- ============================================
CREATE TABLE santri (
    id SERIAL PRIMARY KEY,
    kode VARCHAR(10) GENERATED ALWAYS AS ('SAN-' || LPAD(id::text, 4, '0')) STORED,
    nama VARCHAR(100) NOT NULL,
    kelompok VARCHAR(10) CHECK (kelompok IN ('Sore', 'Malam')) NOT NULL,
    kelas VARCHAR(50),
    halaqoh VARCHAR(50),
    status VARCHAR(20) DEFAULT 'Aktif',
    username VARCHAR(50) UNIQUE, -- nullable, diisi kalau santri dibuatkan akun
    password VARCHAR(255)        -- hash, nullable
);

-- ============================================
-- 2. TABEL USTADZ (termasuk Admin, dibedakan kolom level)
-- ============================================
CREATE TABLE ustadz (
    id SERIAL PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    level VARCHAR(10) CHECK (level IN ('Admin', 'Ustadz')) DEFAULT 'Ustadz'
);

-- ============================================
-- 3. TABEL SETORAN (gabungan Ziyadah, Murajaah, Ujian Setengah Juz,
--    Tasmi, Sambung Ayat, Tebak Ayat — dibedakan kolom "jenis")
-- ============================================
CREATE TABLE setoran (
    id SERIAL PRIMARY KEY,
    tanggal DATE NOT NULL,
    id_santri INT NOT NULL REFERENCES santri(id),
    jenis VARCHAR(30) CHECK (jenis IN (
        'Ziyadah', 'Murajaah', 'Ujian Setengah Juz', 'Tasmi', 'Sambung Ayat', 'Tebak Ayat'
    )) NOT NULL,
    juz INT,
    surah VARCHAR(50),
    surah_selesai VARCHAR(50),
    ayat_mulai INT,
    ayat_selesai INT,
    predikat VARCHAR(10) CHECK (predikat IN ('Lulus', 'Ulang')) NOT NULL,
    catatan TEXT,
    id_ustadz INT NOT NULL REFERENCES ustadz(id),
    dibuat_pada TIMESTAMP DEFAULT NOW()
);

-- Cegah duplikat HANYA untuk Ziyadah & Murajaah (satu santri, satu jenis, satu tanggal)
-- Ujian/Tasmi/Sambung-Tebak Ayat TIDAK kena aturan ini karena bisa diulang di tanggal manapun
-- sampai lulus, dan setiap percobaan harus tetap tercatat sebagai baris historis terpisah.
CREATE UNIQUE INDEX unik_setoran_harian
ON setoran (id_santri, jenis, tanggal)
WHERE jenis IN ('Ziyadah', 'Murajaah');

-- ============================================
-- 4. TABEL JADWAL (versi sederhana, tanpa deteksi konflik otomatis)
-- ============================================
CREATE TABLE jadwal (
    id SERIAL PRIMARY KEY,
    nama_kegiatan VARCHAR(100) NOT NULL,
    kelompok VARCHAR(10) CHECK (kelompok IN ('Sore', 'Malam')),
    halaqoh VARCHAR(50), -- nullable: kalau diisi, jadwal khusus halaqoh itu saja
    keterangan TEXT       -- bebas, misal "Senin-Rabu-Jumat jam 15.30"
);

-- ============================================
-- Akun Admin pertama (WAJIB diganti passwordnya setelah sistem jalan)
-- Password di bawah masih placeholder teks biasa -- akan di-hash lewat JS
-- sebelum benar-benar dipakai (lihat langkah setup berikutnya)
-- ============================================
INSERT INTO ustadz (nama, username, password, level)
VALUES ('Admin Utama', 'admin', 'GANTI_DENGAN_HASH_BCRYPT', 'Admin');
