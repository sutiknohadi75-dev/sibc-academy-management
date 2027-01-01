-- ============================================================================
-- SGBA / SIBC ACADEMY — COMPREHENSIVE SUPABASE POSTGRESQL + REALTIME SCHEMA
-- Versi Terbaru (Idempotent: Aman dijalankan ulang tanpa menghapus data lama)
-- Jalankan seluruh script ini di Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 0. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Trigger Helper untuk auto-update kolom updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. TABEL UTAMA (13 TABEL LENGKAP)
-- ============================================================================

-- 2.1. Database Siswa (students)
CREATE TABLE IF NOT EXISTS public.students (
  id TEXT PRIMARY KEY,
  nomor_id TEXT NOT NULL UNIQUE,
  nomor_punggung TEXT NOT NULL DEFAULT '',
  nama TEXT NOT NULL,
  tahun_kelahiran INTEGER NOT NULL DEFAULT 2012,
  umur INTEGER NOT NULL DEFAULT 10,
  gender TEXT NOT NULL DEFAULT 'Putra' CHECK (gender IN ('Putra', 'Putri')),
  kelompok TEXT NOT NULL,
  kelompok_awal TEXT NOT NULL DEFAULT '',
  status_aktif TEXT NOT NULL DEFAULT 'Aktif' CHECK (status_aktif IN ('Aktif', 'Tidak Aktif', 'Draft/Placeholder')),
  posisi TEXT,
  tinggi_cm NUMERIC,
  berat_kg NUMERIC,
  no_whatsapp TEXT,
  catatan_data TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS no_urut INTEGER;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS tanggal_lahir TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS kelas TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS nama_jersey TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS size_jersey TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS ku_manual TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS posisi TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS tinggi_cm NUMERIC;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS berat_kg NUMERIC;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS no_whatsapp TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS catatan_data TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Migrasi aman constraint status_aktif agar mendukung 'Aktif' & 'Tidak Aktif' tanpa menghapus data lama
DO $$
BEGIN
  ALTER TABLE public.students DROP CONSTRAINT IF EXISTS students_status_aktif_check;
  ALTER TABLE public.students
    ADD CONSTRAINT students_status_aktif_check
    CHECK (status_aktif IN ('Aktif', 'Tidak Aktif', 'Draft/Placeholder'));
  UPDATE public.students
    SET status_aktif = 'Tidak Aktif'
    WHERE status_aktif = 'Draft/Placeholder';
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_students_kelompok ON public.students (kelompok);
CREATE INDEX IF NOT EXISTS idx_students_kelas ON public.students (kelas);
CREATE INDEX IF NOT EXISTS idx_students_status ON public.students (status_aktif);

-- 2.2. Foto Profil Siswa (student_photos)
CREATE TABLE IF NOT EXISTS public.student_photos (
  nomor_id TEXT PRIMARY KEY,
  photo_url TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.3. Evaluasi & Raport Siswa per Quarter (evaluations)
CREATE TABLE IF NOT EXISTS public.evaluations (
  id TEXT PRIMARY KEY,
  unique_key TEXT NOT NULL UNIQUE,
  nomor_id TEXT NOT NULL,
  tahun_ajaran TEXT NOT NULL,
  quarter TEXT NOT NULL CHECK (quarter IN ('Q1', 'Q2', 'Q3', 'Q4')),
  semester TEXT NOT NULL CHECK (semester IN ('GANJIL', 'GENAP')),
  pass_technik SMALLINT NOT NULL DEFAULT 5,
  pass_power SMALLINT NOT NULL DEFAULT 5,
  pass_accuracy SMALLINT NOT NULL DEFAULT 5,
  dribble_speed SMALLINT NOT NULL DEFAULT 5,
  dribble_skills SMALLINT NOT NULL DEFAULT 5,
  shoot_basic SMALLINT NOT NULL DEFAULT 5,
  shoot_layup SMALLINT NOT NULL DEFAULT 5,
  shoot_under_basket SMALLINT NOT NULL DEFAULT 5,
  ability_agility SMALLINT NOT NULL DEFAULT 5,
  ability_speed SMALLINT NOT NULL DEFAULT 5,
  ability_jump SMALLINT NOT NULL DEFAULT 5,
  ability_acceleration SMALLINT NOT NULL DEFAULT 5,
  ability_power SMALLINT NOT NULL DEFAULT 5,
  mentality_attitude SMALLINT NOT NULL DEFAULT 5,
  mentality_discipline SMALLINT NOT NULL DEFAULT 5,
  jumlah_hadir INTEGER NOT NULL DEFAULT 0,
  jumlah_jadwal INTEGER NOT NULL DEFAULT 12,
  keterlambatan INTEGER NOT NULL DEFAULT 0,
  coach_name TEXT NOT NULL DEFAULT '',
  catatan_coach TEXT NOT NULL DEFAULT '',
  tinggi_cm NUMERIC NOT NULL DEFAULT 0,
  berat_kg NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evaluations_nomor_id ON public.evaluations (nomor_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_period ON public.evaluations (tahun_ajaran, quarter);

-- 2.4. Arsip Dokumen Siswa (student_documents)
CREATE TABLE IF NOT EXISTS public.student_documents (
  id TEXT PRIMARY KEY,
  nomor_id TEXT NOT NULL,
  jenis_dokumen TEXT NOT NULL,
  judul_dokumen TEXT NOT NULL,
  tahun_ajaran TEXT NOT NULL,
  tanggal_upload TEXT NOT NULL,
  file_url TEXT NOT NULL,
  keterangan TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_documents_nomor_id ON public.student_documents (nomor_id);

-- 2.5. Galeri Foto, Video & Dokumentasi Event (media_gallery)
CREATE TABLE IF NOT EXISTS public.media_gallery (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  judul TEXT NOT NULL,
  tipe TEXT NOT NULL DEFAULT 'Foto' CHECK (tipe IN ('Foto', 'Video')),
  kelompok TEXT NOT NULL DEFAULT 'SIBA U14 PA',
  kategori_event TEXT NOT NULL DEFAULT 'Latihan Rutin',
  tanggal_upload TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD'),
  uploader TEXT NOT NULL DEFAULT 'Admin SGBA',
  url TEXT NOT NULL,
  thumbnail_url TEXT,
  durasi TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.media_gallery ADD COLUMN IF NOT EXISTS kategori_event TEXT NOT NULL DEFAULT 'Latihan Rutin';
ALTER TABLE public.media_gallery ADD COLUMN IF NOT EXISTS tanggal_upload TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD');
ALTER TABLE public.media_gallery ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;
ALTER TABLE public.media_gallery ADD COLUMN IF NOT EXISTS durasi TEXT;
ALTER TABLE public.media_gallery ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_media_gallery_created_at ON public.media_gallery (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_gallery_kategori ON public.media_gallery (kategori_event);

-- 2.6. Jadwal Latihan & Pelatih (training_schedules)
CREATE TABLE IF NOT EXISTS public.training_schedules (
  id TEXT PRIMARY KEY,
  hari TEXT NOT NULL,
  waktu_masuk TEXT NOT NULL,
  waktu_pulang TEXT NOT NULL,
  kelompok TEXT NOT NULL,
  jumlah_coach INTEGER NOT NULL DEFAULT 1,
  lokasi TEXT,
  coach_names TEXT[] NOT NULL DEFAULT '{}',
  schedule_mode TEXT NOT NULL DEFAULT 'weekly' CHECK (schedule_mode IN ('weekly', 'once')),
  tanggal_khusus TEXT,
  catatan_perubahan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.training_schedules ADD COLUMN IF NOT EXISTS lokasi TEXT;
ALTER TABLE public.training_schedules ADD COLUMN IF NOT EXISTS coach_names TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.training_schedules ADD COLUMN IF NOT EXISTS schedule_mode TEXT NOT NULL DEFAULT 'weekly';
ALTER TABLE public.training_schedules ADD COLUMN IF NOT EXISTS tanggal_khusus TEXT;
ALTER TABLE public.training_schedules ADD COLUMN IF NOT EXISTS catatan_perubahan TEXT;
ALTER TABLE public.training_schedules ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 2.7. Personil & Barcode Login Admin/Coach (personnel)
CREATE TABLE IF NOT EXISTS public.personnel (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Admin', 'Coach')),
  barcode_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.personnel ADD COLUMN IF NOT EXISTS tanggal_lahir TEXT;
ALTER TABLE public.personnel ADD COLUMN IF NOT EXISTS no_telepon TEXT;

-- 2.8. Pembayaran Iuran Bulanan Siswa (tuition_payments)
CREATE TABLE IF NOT EXISTS public.tuition_payments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  unique_key TEXT NOT NULL UNIQUE,
  nomor_id TEXT NOT NULL,
  bulan SMALLINT NOT NULL CHECK (bulan BETWEEN 1 AND 12),
  tahun INTEGER NOT NULL,
  nominal INTEGER NOT NULL DEFAULT 150000,
  status TEXT NOT NULL DEFAULT 'Lunas',
  metode TEXT NOT NULL DEFAULT 'Transfer' CHECK (metode IN ('Transfer', 'QRIS', 'Tunai')),
  tanggal_bayar TEXT NOT NULL,
  waktu_bayar_wib TEXT,
  catatan TEXT NOT NULL DEFAULT '',
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tuition_payments ADD COLUMN IF NOT EXISTS waktu_bayar_wib TEXT;
ALTER TABLE public.tuition_payments ADD COLUMN IF NOT EXISTS updated_by TEXT;
ALTER TABLE public.tuition_payments ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.tuition_payments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_tuition_payments_period ON public.tuition_payments (tahun, bulan);
CREATE INDEX IF NOT EXISTS idx_tuition_payments_nomor_id ON public.tuition_payments (nomor_id);

-- 2.9. Log Absensi & Izin Harian Siswa (attendance_logs)
CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id TEXT PRIMARY KEY,
  tanggal TEXT NOT NULL,
  waktu_wib TEXT NOT NULL,
  nomor_id TEXT NOT NULL,
  nama_siswa TEXT NOT NULL,
  kelompok TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Hadir Tepat Waktu', 'Terlambat', 'Sakit', 'Izin')),
  pencatat TEXT NOT NULL,
  alasan_izin TEXT,
  catatan_izin TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.attendance_logs ADD COLUMN IF NOT EXISTS alasan_izin TEXT;
ALTER TABLE public.attendance_logs ADD COLUMN IF NOT EXISTS catatan_izin TEXT;
ALTER TABLE public.attendance_logs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Migrasi aman constraint status absensi agar mendukung 'Sakit' tanpa menghapus data lama
DO $$
BEGIN
  ALTER TABLE public.attendance_logs DROP CONSTRAINT IF EXISTS attendance_logs_status_check;
  ALTER TABLE public.attendance_logs
    ADD CONSTRAINT attendance_logs_status_check
    CHECK (status IN ('Hadir Tepat Waktu', 'Terlambat', 'Sakit', 'Izin'));
  UPDATE public.attendance_logs
    SET status = 'Sakit', alasan_izin = NULL
    WHERE status = 'Izin' AND alasan_izin = 'Sakit [Absensi]';
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_attendance_logs_tanggal ON public.attendance_logs (tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_nomor_id ON public.attendance_logs (nomor_id);

-- 2.10. Profil & Tarif Pelatih (coach_profiles)
CREATE TABLE IF NOT EXISTS public.coach_profiles (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  no_telepon TEXT NOT NULL DEFAULT '',
  fee_per_coming INTEGER NOT NULL DEFAULT 60000,
  barcode_code TEXT NOT NULL UNIQUE,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.coach_profiles ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE public.coach_profiles ADD COLUMN IF NOT EXISTS tanggal_lahir TEXT;
ALTER TABLE public.coach_profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 2.11. Log Absensi Kehadiran Pelatih (coach_attendance_logs)
CREATE TABLE IF NOT EXISTS public.coach_attendance_logs (
  id TEXT PRIMARY KEY,
  coach_id TEXT NOT NULL,
  coach_name TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  waktu_wib TEXT NOT NULL,
  kelompok TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Hadir', 'Izin', 'Tidak Hadir')),
  catatan TEXT,
  pencatat TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coach_attendance_tanggal ON public.coach_attendance_logs (tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_coach_attendance_coach ON public.coach_attendance_logs (coach_id);

-- 2.12. Rekap & Pembayaran Payroll Pelatih (coach_payroll)
CREATE TABLE IF NOT EXISTS public.coach_payroll (
  id TEXT PRIMARY KEY,
  unique_key TEXT NOT NULL UNIQUE,
  coach_id TEXT NOT NULL,
  coach_name TEXT NOT NULL,
  bulan SMALLINT NOT NULL CHECK (bulan BETWEEN 1 AND 12),
  tahun INTEGER NOT NULL,
  jumlah_hadir INTEGER NOT NULL DEFAULT 0,
  fee_per_coming INTEGER NOT NULL DEFAULT 60000,
  total_gaji INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Belum Dibayar' CHECK (status IN ('Lunas', 'Belum Dibayar')),
  tanggal_bayar TEXT,
  referensi_transfer TEXT,
  catatan TEXT,
  kategori TEXT NOT NULL DEFAULT 'rutin',
  judul_kegiatan TEXT,
  tanggal_kegiatan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.coach_payroll ADD COLUMN IF NOT EXISTS kategori TEXT NOT NULL DEFAULT 'rutin';
ALTER TABLE public.coach_payroll ADD COLUMN IF NOT EXISTS judul_kegiatan TEXT;
ALTER TABLE public.coach_payroll ADD COLUMN IF NOT EXISTS tanggal_kegiatan TEXT;

CREATE INDEX IF NOT EXISTS idx_coach_payroll_period ON public.coach_payroll (tahun, bulan);
CREATE INDEX IF NOT EXISTS idx_coach_payroll_coach ON public.coach_payroll (coach_id);
CREATE INDEX IF NOT EXISTS idx_coach_payroll_kategori ON public.coach_payroll (kategori);

-- 2.13. Pengaturan Aplikasi (app_settings: parameter raport & konfigurasi WA auto)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. TRIGGER UPDATED_AT & REPLICA IDENTITY FULL + REALTIME PUBLICATION
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
  all_tables TEXT[] := ARRAY[
    'students',
    'student_photos',
    'evaluations',
    'student_documents',
    'media_gallery',
    'training_schedules',
    'personnel',
    'tuition_payments',
    'attendance_logs',
    'coach_profiles',
    'coach_attendance_logs',
    'coach_payroll',
    'app_settings'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables
  LOOP
    -- Auto-update updated_at trigger
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );

    -- Replica Identity FULL agar event UPDATE & DELETE realtime mengirim payload lengkap
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL;', tbl);

    -- Aktifkan RLS + Policy akses aplikasi (anon & authenticated)
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "sgba_full_access_%I" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "sgba_full_access_%I" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);',
      tbl,
      tbl
    );

    -- Daftarkan ke publikasi supabase_realtime secara idempotent
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
      END IF;
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- 4. SUPABASE STORAGE BUCKET & POLICY (sibc-media)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('sibc-media', 'sibc-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "sgba_media_public_select" ON storage.objects;
CREATE POLICY "sgba_media_public_select"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'sibc-media');

DROP POLICY IF EXISTS "sgba_media_public_insert" ON storage.objects;
CREATE POLICY "sgba_media_public_insert"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'sibc-media');

DROP POLICY IF EXISTS "sgba_media_public_update" ON storage.objects;
CREATE POLICY "sgba_media_public_update"
  ON storage.objects FOR UPDATE
  TO anon, authenticated
  USING (bucket_id = 'sibc-media')
  WITH CHECK (bucket_id = 'sibc-media');

DROP POLICY IF EXISTS "sgba_media_public_delete" ON storage.objects;
CREATE POLICY "sgba_media_public_delete"
  ON storage.objects FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'sibc-media');

-- ============================================================================
-- 5. VERIFIKASI TABEL REALTIME (opsional, tampil di Results panel)
-- ============================================================================
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
ORDER BY tablename;
