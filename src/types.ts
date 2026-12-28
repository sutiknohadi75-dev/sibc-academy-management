import {
  getDynamicAcademicYears,
  getDynamicPaymentYears,
} from './utils/wibTime';

export type StaffRole = 'Admin' | 'Coach';
export type UserRole = 'Umum' | StaffRole;

export type NavPage =
  | 'overview'
  | 'coach-input'
  | 'ku-evaluation'
  | 'barcode-attendance'
  | 'database'
  | 'tuition'
  | 'archive'
  | 'report-card'
  | 'gallery'
  | 'coach-schedule'
  | 'personnel';

export interface Personnel {
  id: string;
  nama: string;
  role: StaffRole;
  barcode_code: string;
  created_at: string;
}

export interface AuthSession {
  role: UserRole;
  personnel: Personnel | null;
}

export type Gender = 'Putra' | 'Putri';

export type AgeGroup =
  | 'SIBA U8 PA'
  | 'SIBA U8 PI'
  | 'SIBA U10 PA'
  | 'SIBA U10 PI'
  | 'SIBA U12 PA'
  | 'SIBA U12 PI'
  | 'SIBA U14 PA'
  | 'SIBA U14 PI'
  | 'SIBA U16 PA'
  | 'SIBA U16 PI';

export const AGE_GROUPS: AgeGroup[] = [
  'SIBA U8 PA',
  'SIBA U8 PI',
  'SIBA U10 PA',
  'SIBA U10 PI',
  'SIBA U12 PA',
  'SIBA U12 PI',
  'SIBA U14 PA',
  'SIBA U14 PI',
  'SIBA U16 PA',
  'SIBA U16 PI',
];

export type StudentStatus = 'Aktif' | 'Draft/Placeholder';

export interface Student {
  id: string;
  nomor_id: string; // 8-digit unique text e.g. '09000101'
  nomor_punggung: string; // 4-digit text e.g. '0001'
  nama: string;
  tahun_kelahiran: number;
  umur: number;
  gender: Gender;
  kelompok: AgeGroup | string;
  kelompok_awal: string;
  status_aktif: StudentStatus;
  catatan_data?: string;
}

export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type Semester = 'GANJIL' | 'GENAP';

export const QUARTERS: Quarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
export const ACADEMIC_YEARS: string[] = getDynamicAcademicYears();

export type SkillLevel =
  | 'BEGINNER'
  | 'BASIC'
  | 'INTERMEDIATE'
  | 'ADVANCE'
  | 'EXPERT';

export type SkillParamKey =
  | 'pass_technik'
  | 'pass_power'
  | 'pass_accuracy'
  | 'dribble_speed'
  | 'dribble_skills'
  | 'shoot_basic'
  | 'shoot_layup'
  | 'shoot_under_basket'
  | 'ability_agility'
  | 'ability_speed'
  | 'ability_jump'
  | 'ability_acceleration'
  | 'ability_power'
  | 'mentality_attitude'
  | 'mentality_discipline';

export interface EvaluationScores {
  pass_technik: number;
  pass_power: number;
  pass_accuracy: number;
  dribble_speed: number;
  dribble_skills: number;
  shoot_basic: number;
  shoot_layup: number;
  shoot_under_basket: number;
  ability_agility: number;
  ability_speed: number;
  ability_jump: number;
  ability_acceleration: number;
  ability_power: number;
  mentality_attitude: number;
  mentality_discipline: number;
}

export interface Evaluation extends EvaluationScores {
  id: string;
  unique_key: string; // `${nomor_id}_${tahun_ajaran}_${quarter}`
  nomor_id: string;
  tahun_ajaran: string;
  quarter: Quarter;
  semester: Semester;
  jumlah_hadir: number;
  jumlah_jadwal: number;
  keterlambatan: number;
  coach_name: string;
  catatan_coach: string;
  tinggi_cm: number;
  berat_kg: number;
  updated_at: string;
}

export type DocumentType =
  | 'Akta Kelahiran'
  | 'Kartu Keluarga'
  | 'Sertifikat Lomba'
  | 'Raport Tahunan';

export const DOCUMENT_TYPES: DocumentType[] = [
  'Akta Kelahiran',
  'Kartu Keluarga',
  'Sertifikat Lomba',
  'Raport Tahunan',
];

export interface StudentDocument {
  id: string;
  nomor_id: string;
  jenis_dokumen: DocumentType;
  judul_dokumen: string;
  tahun_ajaran: string;
  tanggal_upload: string;
  file_url: string;
  keterangan: string;
}

export type MediaType = 'Foto' | 'Video';
export type EventCategory = 'Latihan Rutin' | 'Sparring' | 'Turnamen' | 'Event';
export type ParticipationEventCategory = 'Turnamen' | 'Sparring' | 'Event';

export const EVENT_CATEGORIES: EventCategory[] = [
  'Latihan Rutin',
  'Sparring',
  'Turnamen',
  'Event',
];

export const PARTICIPATION_EVENT_CATEGORIES: ParticipationEventCategory[] = [
  'Turnamen',
  'Sparring',
  'Event',
];

export type StudentPhotoMap = Record<string, string>;

export interface MediaItem {
  id: string;
  judul: string;
  tipe: MediaType;
  kelompok: string;
  kategori_event: EventCategory;
  tanggal_upload: string;
  uploader: string;
  url: string;
  thumbnail_url?: string;
  durasi?: string;
}

export type DayOfWeek =
  | 'Senin'
  | 'Selasa'
  | 'Rabu'
  | 'Kamis'
  | 'Jumat'
  | 'Sabtu'
  | 'Minggu';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

export interface TrainingSchedule {
  id: string;
  hari: DayOfWeek;
  waktu_masuk: string;
  waktu_pulang: string;
  kelompok: string;
  jumlah_coach: number;
  lokasi?: string;
  coach_names?: string[];
}

export type PaymentMethod = 'Transfer' | 'QRIS' | 'Tunai';

export const PAYMENT_METHODS: PaymentMethod[] = ['Transfer', 'QRIS', 'Tunai'];

export const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const PAYMENT_YEARS: number[] = getDynamicPaymentYears();

export const DEFAULT_MONTHLY_FEE = 150000;

export interface TuitionPayment {
  id: string;
  unique_key: string; // `${nomor_id}_${tahun}_${bulan}`
  nomor_id: string;
  bulan: number; // 1-12
  tahun: number;
  nominal: number;
  status: 'Lunas';
  metode: PaymentMethod;
  tanggal_bayar: string; // YYYY-MM-DD (WIB)
  waktu_bayar_wib?: string; // HH:mm:ss WIB
  updated_at?: string; // ISO timestamp
  catatan: string;
  updated_by?: string;
}

export type AttendanceStatus = 'Hadir Tepat Waktu' | 'Terlambat' | 'Izin';

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Hadir Tepat Waktu',
  'Terlambat',
  'Izin',
];

export interface AttendanceLog {
  id: string;
  tanggal: string; // YYYY-MM-DD
  waktu_wib: string; // HH:mm:ss WIB
  nomor_id: string;
  nama_siswa: string;
  kelompok: string;
  status: AttendanceStatus;
  pencatat: string;
  created_at: string;
}

export type GalleryTab = 'gallery' | 'events' | 'schedule';

export interface NavigationIntent {
  page: NavPage;
  studentNomorId?: string;
  documentId?: string;
  tahunAjaran?: string;
  quarter?: Quarter;
  galleryTab?: GalleryTab;
}
