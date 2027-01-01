import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowUpCircle,
  Camera,
  Download,
  FileArchive,
  FileSpreadsheet,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Gender,
  NavigationIntent,
  PlayerPosition,
  Student,
  StudentDocument,
  StudentPhotoMap,
  StudentStatus,
  UserRole,
} from '../types';
import {
  AGE_GROUPS,
  normalizeStudentStatus,
  PLAYER_POSITIONS,
  STUDENT_CLASSES,
} from '../types';
import {
  AUTO_KU_OPTIONS,
  calculateAgeOnDate,
  computeAge,
  formatBirthDateDisplay,
  formatDynamicAge,
  getAutoKU,
  getAutoKuCategoryFromAge,
  getAutoKUFromBirthDate,
  getEffectiveKuInfo,
  getNextAgeGroup,
  getStudentInitials,
  isReadyForPromotion,
  NEXT_YEAR,
  normalizeBirthDateIso,
  parseBirthDateParts,
  resolveBirthYear,
} from '../utils/calculations';
import { downloadStudentBarcodesPdf } from '../utils/pdfExport';
import { getCurrentYearWib } from '../utils/wibTime';
import { StudentBarcode } from './StudentBarcode';
import { StudentIdCardModal } from './StudentIdCardModal';

interface DatabasePageProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  documents: StudentDocument[];
  role: UserRole;
  onAddStudent: (student: Student) => void;
  onUpdateStudent: (student: Student) => void;
  onDeleteStudent: (id: string) => void;
  onSaveStudentPhoto: (nomorId: string, photoDataUrl: string | null) => void;
  onImportStudents: (imported: Student[]) => void;
  onSyncAutoKu: () => void;
  onNavigate: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

function buildAutoNoInduk(birthYear: number, jerseyNo: string, gender: Gender): string {
  const yy = birthYear > 1990 ? String(birthYear).slice(-2) : '';
  const digits = jerseyNo.replace(/\D/g, '') || '0';
  const yyyyy = digits.padStart(5, '0').slice(-5);
  const ww = gender === 'Putri' ? '02' : '01';
  return `${yy}${yyyyy}${ww}`;
}

function formatBirthDateSlash(birthDate?: string): string {
  const parts = parseBirthDateParts(birthDate);
  if (!parts) return '';
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}/${parts.year}`;
}

function normalizeHeaderKey(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeImportedDate(
  rawDate: unknown,
  rawYear?: unknown
): string | undefined {
  // Handle Excel numeric serial dates (e.g. 41500)
  if (typeof rawDate === 'number' && Number.isFinite(rawDate) && rawDate > 20000 && rawDate < 65000) {
    const parsed = XLSX.SSF.parse_date_code(rawDate);
    if (parsed && parsed.y >= 1920 && parsed.y <= 2100 && parsed.m >= 1 && parsed.m <= 12 && parsed.d >= 1 && parsed.d <= 31) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const trimmed = String(rawDate ?? '').trim();
  if (!trimmed) return undefined;
  if (/^\d{5}$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial > 20000 && serial < 65000) {
      const parsed = XLSX.SSF.parse_date_code(serial);
      if (parsed && parsed.y >= 1920 && parsed.y <= 2100) {
        return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      }
    }
  }
  const direct = normalizeBirthDateIso(trimmed);
  if (direct) return direct;

  // Handle typos like 03-03-0208 with valid Tahun Lahir column or 31-06-2013
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!dmy) return undefined;
  let day = Number(dmy[1]);
  const month = Number(dmy[2]);
  let year = Number(dmy[3]);
  const yearFallback = Number(String(rawYear ?? '').trim());
  if (dmy[3].length === 2) {
    year = year >= 50 ? 1900 + year : 2000 + year;
  }
  if ((year < 1990 || year > 2030) && yearFallback >= 1995 && yearFallback <= 2030) {
    year = yearFallback;
  }
  if (year < 1990 || year > 2030 || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > maxDay) day = maxDay;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function replaceBirthDateYear(isoDate: string, nextYear: number): string {
  const parts = parseBirthDateParts(isoDate);
  if (!parts || nextYear < 1920 || nextYear > 2100) return isoDate;
  const maxDay = new Date(Date.UTC(nextYear, parts.month, 0)).getUTCDate();
  const safeDay = Math.min(parts.day, maxDay);
  return `${nextYear}-${String(parts.month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function normalizeKelasName(raw?: string): string | undefined {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return undefined;
  if (trimmed.toLowerCase() === 'artemis') return 'Arthemis';
  return trimmed;
}

function createEmptyForm() {
  const defaultBirthYear = getCurrentYearWib() - 12;
  const autoKu = getAutoKU(defaultBirthYear, 'Putra');
  return {
    no_urut: '' as string,
    nomor_id: '',
    nomor_punggung: '',
    nama: '',
    tahun_kelahiran: String(defaultBirthYear),
    tanggal_lahir: '',
    ku_manual: '',
    gender: 'Putra' as Gender,
    kelas: '',
    nama_jersey: '',
    size_jersey: '',
    kelompok: autoKu as string,
    kelompok_awal: autoKu as string,
    posisi: '' as PlayerPosition | '',
    tinggi_cm: '' as string,
    berat_kg: '' as string,
    no_whatsapp: '',
    status_aktif: 'Aktif' as StudentStatus,
    catatan_data: '',
  };
}

export const DatabasePage: React.FC<DatabasePageProps> = ({
  students,
  studentPhotos,
  documents,
  role,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onSaveStudentPhoto,
  onImportStudents,
  onSyncAutoKu,
  onNavigate,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [kelasFilter, setKelasFilter] = useState('ALL');
  const [kuFilter, setKuFilter] = useState('ALL');
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [onlyPromotion, setOnlyPromotion] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'barcode'>('table');
  const [exportingBarcodePdf, setExportingBarcodePdf] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState(() => createEmptyForm());
  const [formPhoto, setFormPhoto] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [barcodeStudent, setBarcodeStudent] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = role === 'Admin' || role === 'Coach';
  const currentYear = getCurrentYearWib();

  // Dynamic list of all classes present (preset + any custom class) with student counts
  const { availableClasses, classCounts, emptyClassCount } = useMemo(() => {
    const set = new Set<string>(STUDENT_CLASSES);
    const counts = new Map<string, number>();
    let emptyCount = 0;
    students.forEach((s) => {
      const normalized = normalizeKelasName(s.kelas);
      if (normalized) {
        set.add(normalized);
        counts.set(normalized, (counts.get(normalized) || 0) + 1);
      } else {
        emptyCount += 1;
      }
    });
    return {
      availableClasses: Array.from(set),
      classCounts: counts,
      emptyClassCount: emptyCount,
    };
  }, [students]);

  // Map student nomor_id -> which core doc types exist
  const docStatusMap = useMemo(() => {
    const map = new Map<string, { akta: boolean; kk: boolean; sert: boolean }>();
    documents.forEach((d) => {
      const cur = map.get(d.nomor_id) || { akta: false, kk: false, sert: false };
      if (d.jenis_dokumen === 'Akta Kelahiran') cur.akta = true;
      if (d.jenis_dokumen === 'Kartu Keluarga') cur.kk = true;
      if (d.jenis_dokumen === 'Sertifikat Lomba') cur.sert = true;
      map.set(d.nomor_id, cur);
    });
    return map;
  }, [documents]);

  const todayDate = useMemo(() => new Date(), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const kuInfo = getEffectiveKuInfo(s, todayDate);
      const normalizedKelas = normalizeKelasName(s.kelas) || '';
      if (
        q &&
        !(
          s.nama.toLowerCase().includes(q) ||
          s.nomor_id.toLowerCase().includes(q) ||
          s.nomor_punggung.toLowerCase().includes(q) ||
          (s.nama_jersey || '').toLowerCase().includes(q) ||
          normalizedKelas.toLowerCase().includes(q) ||
          (s.size_jersey || '').toLowerCase().includes(q) ||
          (s.no_whatsapp || '').toLowerCase().includes(q) ||
          kuInfo.effectiveKu.toLowerCase().includes(q) ||
          s.kelompok.toLowerCase().includes(q) ||
          (s.tahun_kelahiran > 0 && String(s.tahun_kelahiran).includes(q))
        )
      ) {
        return false;
      }
      if (kelasFilter === '__EMPTY__') {
        if (normalizedKelas) return false;
      } else if (kelasFilter !== 'ALL' && normalizedKelas !== kelasFilter) {
        return false;
      }
      if (kuFilter !== 'ALL') {
        if (kuFilter.startsWith('KU-')) {
          if (kuInfo.effectiveKu !== kuFilter) return false;
        } else if (s.kelompok !== kuFilter) {
          return false;
        }
      }
      if (genderFilter !== 'ALL' && s.gender !== genderFilter) return false;
      if (statusFilter !== 'ALL' && s.status_aktif !== statusFilter) return false;
      if (onlyPromotion && (s.status_aktif !== 'Aktif' || !isReadyForPromotion(s))) {
        return false;
      }
      return true;
    });
  }, [
    students,
    search,
    kelasFilter,
    kuFilter,
    genderFilter,
    statusFilter,
    onlyPromotion,
    todayDate,
  ]);

  const hasActiveFilter = Boolean(
    search.trim() ||
      kelasFilter !== 'ALL' ||
      kuFilter !== 'ALL' ||
      genderFilter !== 'ALL' ||
      statusFilter !== 'ALL' ||
      onlyPromotion
  );

  const statusCounts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    students.forEach((s) => {
      if (s.status_aktif === 'Aktif') active += 1;
      else inactive += 1;
    });
    return { active, inactive };
  }, [students]);

  const handleQuickToggleStatus = (stu: Student) => {
    if (!isAdmin) return;
    const nextStatus: StudentStatus =
      stu.status_aktif === 'Aktif' ? 'Tidak Aktif' : 'Aktif';
    onUpdateStudent({
      ...stu,
      status_aktif: nextStatus,
    });
    onNotify(
      `Status ${stu.nama} berhasil diubah menjadi ${nextStatus}.`,
      'success'
    );
  };

  const promotionCount = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif' && isReadyForPromotion(s)).length,
    [students]
  );

  // Preview of students whose KU differs from year-based age (tahun berjalan - tahun lahir)
  const autoKuDiffs = useMemo(() => {
    const now = new Date();
    return students
      .filter(
        (s) =>
          !s.ku_manual?.trim() &&
          resolveBirthYear(s.tanggal_lahir, s.tahun_kelahiran) !== null
      )
      .map((s) => {
        const birthYear = resolveBirthYear(s.tanggal_lahir, s.tahun_kelahiran)!;
        const expectedAge = calculateAgeOnDate(s.tanggal_lahir, now, s.tahun_kelahiran);
        const expectedKu = getAutoKU(birthYear, s.gender, currentYear);
        return {
          student: s,
          birthYear,
          expectedAge: expectedAge ?? computeAge(birthYear, currentYear),
          expectedKu,
        };
      })
      .filter((item) => item.student.kelompok !== item.expectedKu);
  }, [students, currentYear]);

  const openAddModal = () => {
    if (!isAdmin) {
      onNotify('Beralih ke mode Admin di sidebar untuk menambah siswa.', 'error');
      return;
    }
    const maxNo = students.reduce((acc, s, idx) => Math.max(acc, s.no_urut ?? idx + 1), 0);
    const nextNo = maxNo + 1;
    const empty = createEmptyForm();
    const defaultYearNum = Number(empty.tahun_kelahiran) || currentYear - 12;
    const nextJersey = String(nextNo);
    setEditingStudent(null);
    setForm({
      ...empty,
      no_urut: String(nextNo),
      nomor_id: buildAutoNoInduk(defaultYearNum, nextJersey, empty.gender),
      nomor_punggung: nextJersey,
    });
    setFormPhoto(null);
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (stu: Student) => {
    if (!isAdmin) {
      onNotify('Beralih ke mode Admin di sidebar untuk mengubah data siswa.', 'error');
      return;
    }
    setEditingStudent(stu);
    setForm({
      no_urut: stu.no_urut ? String(stu.no_urut) : '',
      nomor_id: stu.nomor_id,
      nomor_punggung: stu.nomor_punggung,
      nama: stu.nama,
      tahun_kelahiran: stu.tahun_kelahiran > 0 ? String(stu.tahun_kelahiran) : '',
      tanggal_lahir: normalizeBirthDateIso(stu.tanggal_lahir) || '',
      ku_manual: stu.ku_manual || '',
      gender: stu.gender,
      kelas: stu.kelas || '',
      nama_jersey: stu.nama_jersey || '',
      size_jersey: stu.size_jersey || '',
      kelompok: stu.kelompok,
      kelompok_awal: stu.kelompok_awal,
      posisi: stu.posisi || '',
      tinggi_cm: stu.tinggi_cm ? String(stu.tinggi_cm) : '',
      berat_kg: stu.berat_kg ? String(stu.berat_kg) : '',
      no_whatsapp: stu.no_whatsapp || '',
      status_aktif: stu.status_aktif,
      catatan_data: stu.catatan_data || '',
    });
    setFormPhoto(studentPhotos[stu.nomor_id] || null);
    setFormError('');
    setFormOpen(true);
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('File foto harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormPhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const idClean = form.nomor_id.trim();
    if (!/^[A-Za-z0-9-]{5,15}$/.test(idClean)) {
      setFormError('No Induk wajib diisi (format 7–9 digit, contoh: 090000101).');
      return;
    }
    if (!form.nomor_punggung.trim()) {
      setFormError('No Jersey wajib diisi.');
      return;
    }
    if (!form.nama.trim()) {
      setFormError('Nama Lengkap siswa wajib diisi.');
      return;
    }
    const duplicate = students.find(
      (s) => s.nomor_id === idClean && s.id !== editingStudent?.id
    );
    if (duplicate) {
      setFormError(`No Induk ${idClean} sudah digunakan oleh ${duplicate.nama}.`);
      return;
    }

    const parsedHeight =
      form.tinggi_cm.trim() !== '' && Number(form.tinggi_cm) > 0
        ? Number(form.tinggi_cm)
        : undefined;
    const parsedWeight =
      form.berat_kg.trim() !== '' && Number(form.berat_kg) > 0
        ? Number(form.berat_kg)
        : undefined;

    const rawYearNum = Number(form.tahun_kelahiran);
    const parsedBirthDate = normalizeBirthDateIso(form.tanggal_lahir);
    const birthYear =
      Number.isFinite(rawYearNum) && rawYearNum >= 1920 && rawYearNum <= 2100
        ? Math.floor(rawYearNum)
        : resolveBirthYear(parsedBirthDate) ?? 0;
    const syncedBirthDate =
      parsedBirthDate && birthYear > 0
        ? replaceBirthDateYear(parsedBirthDate, birthYear)
        : parsedBirthDate;
    const liveYearAge = calculateAgeOnDate(syncedBirthDate, new Date(), birthYear);
    const noUrutNum = Number(form.no_urut);
    const kelasClean = normalizeKelasName(form.kelas);

    const record: Student = {
      id: editingStudent?.id || `stu-${idClean}`,
      no_urut:
        Number.isFinite(noUrutNum) && noUrutNum > 0
          ? noUrutNum
          : editingStudent?.no_urut ?? students.length + 1,
      nomor_id: idClean,
      nomor_punggung: form.nomor_punggung.trim(),
      nama: form.nama.trim(),
      tahun_kelahiran: birthYear,
      tanggal_lahir: syncedBirthDate,
      ku_manual: form.ku_manual.trim() || undefined,
      umur: liveYearAge !== null ? liveYearAge : 0,
      gender: form.gender,
      kelas: kelasClean,
      nama_jersey: form.nama_jersey.trim() || undefined,
      size_jersey: form.size_jersey.trim() || undefined,
      kelompok: form.kelompok,
      kelompok_awal: kelasClean || form.kelompok_awal.trim() || form.kelompok,
      posisi: form.posisi ? (form.posisi as PlayerPosition) : undefined,
      tinggi_cm: parsedHeight,
      berat_kg: parsedWeight,
      no_whatsapp: form.no_whatsapp.trim() || undefined,
      status_aktif: form.status_aktif,
      catatan_data: form.catatan_data.trim(),
    };

    if (editingStudent) {
      onUpdateStudent(record);
      onSaveStudentPhoto(record.nomor_id, formPhoto);
      onNotify(`Data ${record.nama} berhasil diperbarui.`, 'success');
    } else {
      onAddStudent(record);
      if (formPhoto) {
        onSaveStudentPhoto(record.nomor_id, formPhoto);
      }
      onNotify(`Siswa ${record.nama} berhasil ditambahkan.`, 'success');
    }
    setFormOpen(false);
  };

  const handleExport = (format: 'xlsx' | 'csv') => {
    const now = new Date();
    const rows = filtered.map((s, i) => {
      const kuInfo = getEffectiveKuInfo(s, now);
      const birthYear = resolveBirthYear(s.tanggal_lahir, s.tahun_kelahiran);
      return {
        NO: s.no_urut ?? i + 1,
        'No Induk': String(s.nomor_id || ''),
        'Tanggal Lahir': formatBirthDateSlash(s.tanggal_lahir),
        'Tahun Lahir': birthYear ?? '',
        'Nama Lengkap': s.nama,
        Umur: kuInfo.age !== null ? kuInfo.age : '-',
        'KU Otomatis': kuInfo.effectiveKu,
        'L/P': s.gender === 'Putri' ? 'P' : 'L',
        Kelas: normalizeKelasName(s.kelas) || '',
        'Nama Jersey': s.nama_jersey || '',
        'No Jersey': String(s.nomor_punggung || ''),
        'Size Jersey': s.size_jersey || '',
        Kelompok: s.kelompok,
        'KU Manual': s.ku_manual || '',
        'No WhatsApp': s.no_whatsapp || '',
        Status: s.status_aktif,
      };
    });

    if (format === 'csv') {
      const headers = Object.keys(
        rows[0] || {
          NO: '',
          'No Induk': '',
          'Tanggal Lahir': '',
          'Tahun Lahir': '',
          'Nama Lengkap': '',
          Umur: '',
          'KU Otomatis': '',
          'L/P': '',
          Kelas: '',
          'Nama Jersey': '',
          'No Jersey': '',
          'Size Jersey': '',
          Kelompok: '',
          'KU Manual': '',
          'No WhatsApp': '',
          Status: '',
        }
      );
      const escapeCsv = (val: unknown) => {
        const str = String(val ?? '');
        if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes(';')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };
      const csvLines = [
        headers.map(escapeCsv).join(','),
        ...rows.map((r) =>
          headers.map((h) => escapeCsv((r as Record<string, unknown>)[h])).join(',')
        ),
      ];
      const blob = new Blob([`\uFEFF${csvLines.join('\r\n')}`], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'SGBA_Database_Siswa.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify(`Berhasil mengekspor ${rows.length} siswa ke format .csv.`, 'success');
      return;
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 13 },
      { wch: 14 },
      { wch: 12 },
      { wch: 30 },
      { wch: 7 },
      { wch: 12 },
      { wch: 5 },
      { wch: 12 },
      { wch: 16 },
      { wch: 10 },
      { wch: 18 },
      { wch: 15 },
      { wch: 11 },
      { wch: 16 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Database_Siswa_SGBA');
    XLSX.writeFile(wb, 'SGBA_Database_Siswa.xlsx');
    onNotify(`Berhasil mengekspor ${rows.length} siswa ke format .xlsx.`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isAdmin) {
      onNotify('Hanya Admin yang dapat melakukan import data.', 'error');
      return;
    }

    try {
      let matrix: unknown[][] = [];
      const isCsvFile = file.name.toLowerCase().endsWith('.csv');

      if (isCsvFile) {
        const text = (await file.text()).replace(/^\uFEFF/, '');
        const lines = text.split(/\r?\n/);
        const sample = lines.slice(0, 5).join('\n');
        const semiCount = (sample.match(/;/g) || []).length;
        const commaCount = (sample.match(/,/g) || []).length;
        const delimiter = semiCount >= commaCount ? ';' : ',';
        matrix = lines.map((line) => parseDelimitedLine(line, delimiter));
      } else {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const sheetName =
          wb.SheetNames.find((n) => n.toLowerCase().includes('student')) ||
          wb.SheetNames.find((n) => n.toLowerCase().includes('siswa')) ||
          wb.SheetNames[0];
        const sheet = wb.Sheets[sheetName];
        const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: '',
          raw: true,
        });
        matrix = rawMatrix.map((row) => (Array.isArray(row) ? row : []));
      }

      // Auto-detect header row (supports row 1 note like SGBA CSV)
      let headerRowIdx = -1;
      for (let i = 0; i < Math.min(matrix.length, 10); i++) {
        const keys = matrix[i].map(normalizeHeaderKey);
        if (
          keys.some((k) => ['no_induk', 'nomor_id', 'nama_lengkap', 'nama'].includes(k))
        ) {
          headerRowIdx = i;
          break;
        }
      }

      if (headerRowIdx < 0) {
        onNotify(
          'Header tabel tidak ditemukan. Pastikan terdapat kolom No Induk dan Nama Lengkap.',
          'error'
        );
        return;
      }

      const headerKeys = matrix[headerRowIdx].map(normalizeHeaderKey);
      const colIndex = (candidates: string[]) =>
        headerKeys.findIndex((k) => candidates.includes(k));

      const idxNo = colIndex(['no', 'no_urut']);
      const idxNoInduk = colIndex(['no_induk', 'nomor_id', 'id_siswa']);
      const idxTglLahir = colIndex(['tanggal_lahir', 'tgl_lahir', 'birth_date']);
      const idxTahunLahir = colIndex(['tahun_lahir', 'tahun_kelahiran']);
      const idxNama = colIndex(['nama_lengkap', 'nama', 'nama_siswa']);
      const idxGender = colIndex(['l_p', 'lp', 'gender', 'jenis_kelamin']);
      const idxKelas = colIndex(['kelas', 'class']);
      const idxNamaJersey = colIndex(['nama_jersey']);
      const idxNoJersey = colIndex(['no_jersey', 'nomor_punggung', 'no_punggung']);
      const idxSizeJersey = colIndex(['size_jersey', 'ukuran_jersey']);
      const idxKelompok = colIndex(['kelompok', 'kelompok_latihan', 'roster']);
      const idxKuManual = colIndex(['ku_manual']);
      const idxPosisi = colIndex(['posisi']);
      const idxTinggi = colIndex(['tinggi_cm', 'tinggi']);
      const idxBerat = colIndex(['berat_kg', 'berat']);
      const idxWa = colIndex(['no_whatsapp', 'no_wa', 'whatsapp', 'telepon']);
      const idxStatus = colIndex(['status', 'status_aktif']);
      const idxCatatan = colIndex(['catatan_data', 'catatan']);

      const getRaw = (row: unknown[], idx: number) =>
        idx >= 0 && idx < row.length ? row[idx] : '';
      const getVal = (row: unknown[], idx: number) =>
        String(getRaw(row, idx) ?? '').trim();

      const now = new Date();
      const parsed: Student[] = [];
      const seenIds = new Set<string>();
      let seq = 0;

      for (let r = headerRowIdx + 1; r < matrix.length; r++) {
        const row = matrix[r];
        if (!row || row.every((c) => !String(c ?? '').trim())) continue;

        const nama = getVal(row, idxNama);
        const rawNo = getVal(row, idxNo);
        // Skip summary/note rows like TOTAL SEMENTARA, NOTE :, AL-IL
        if (!nama) continue;
        const namaUpper = nama.toUpperCase();
        if (
          namaUpper.startsWith('TOTAL') ||
          namaUpper.startsWith('NOTE') ||
          namaUpper === 'AL-IL'
        ) {
          continue;
        }
        if (idxNo >= 0 && rawNo && !/^\d+$/.test(rawNo)) {
          continue;
        }

        seq += 1;
        const rawTgl = getRaw(row, idxTglLahir);
        const rawThn = getVal(row, idxTahunLahir);
        const tanggalLahir = normalizeImportedDate(rawTgl, rawThn);
        const birthParts = parseBirthDateParts(tanggalLahir);
        const parsedThn = /^\d{4}$/.test(rawThn) ? Number(rawThn) : 0;
        const tahun =
          parsedThn >= 1920 && parsedThn <= 2100
            ? parsedThn
            : birthParts?.year || 0;

        let noInduk = getVal(row, idxNoInduk);
        const genderRaw = getVal(row, idxGender).toLowerCase();
        let gender: Gender = 'Putra';
        if (genderRaw.includes('putri') || genderRaw === 'pi' || genderRaw === 'p') {
          gender = 'Putri';
        } else if (genderRaw.includes('putra') || genderRaw === 'pa' || genderRaw === 'l') {
          gender = 'Putra';
        } else if (noInduk.endsWith('02')) {
          gender = 'Putri';
        }

        const noJersey = getVal(row, idxNoJersey) || rawNo || String(seq);
        if (!noInduk || !/^\d+$/.test(noInduk)) {
          noInduk = buildAutoNoInduk(tahun, noJersey, gender);
        }
        if (seenIds.has(noInduk)) {
          noInduk = `${noInduk}-${seq}`;
        }
        seenIds.add(noInduk);

        const kelas = normalizeKelasName(getVal(row, idxKelas));
        const namaJersey = getVal(row, idxNamaJersey) || undefined;
        const sizeJersey = getVal(row, idxSizeJersey) || undefined;
        const status: StudentStatus = normalizeStudentStatus(getVal(row, idxStatus));

        // Only keep rawKelompok if it matches valid SIBA AgeGroup; otherwise compute year-based KU
        const rawKelompok = getVal(row, idxKelompok);
        const validAgeGroup = AGE_GROUPS.find(
          (ag) => ag.toLowerCase() === rawKelompok.toLowerCase()
        );
        const fallbackYear = tahun > 1990 ? tahun : currentYear - 12;
        const kelompok =
          validAgeGroup || getAutoKUFromBirthDate(tanggalLahir, gender, fallbackYear, now);
        const kuManual = getVal(row, idxKuManual) || undefined;
        const yearAge = calculateAgeOnDate(tanggalLahir, now, tahun);
        const rawPos = getVal(row, idxPosisi);
        const matchedPos = PLAYER_POSITIONS.find(
          (p) => p.toLowerCase() === rawPos.toLowerCase()
        );
        const hVal = Number(getVal(row, idxTinggi) || 0);
        const wVal = Number(getVal(row, idxBerat) || 0);
        const waVal = getVal(row, idxWa);
        const noUrut = /^\d+$/.test(rawNo) ? Number(rawNo) : seq;

        parsed.push({
          id: `stu-${noInduk}`,
          no_urut: seq,
          nomor_id: noInduk,
          nomor_punggung: noJersey,
          nama,
          tahun_kelahiran: tahun,
          tanggal_lahir: tanggalLahir,
          ku_manual: kuManual,
          umur: yearAge !== null ? yearAge : 0,
          gender,
          kelas,
          nama_jersey: namaJersey,
          size_jersey: sizeJersey,
          kelompok,
          kelompok_awal: kelas || kelompok,
          posisi: matchedPos,
          tinggi_cm: hVal > 0 ? hVal : undefined,
          berat_kg: wVal > 0 ? wVal : undefined,
          no_whatsapp: waVal || undefined,
          status_aktif: status,
          catatan_data:
            getVal(row, idxCatatan) ||
            (noUrut >= 228 ? 'Anggota Baru 2026' : 'Arsip SGBA'),
        });
      }

      if (parsed.length === 0) {
        onNotify('File tidak mengandung baris siswa yang valid.', 'error');
        return;
      }

      onImportStudents(parsed);
      onNotify(`Berhasil mengimpor ${parsed.length} data siswa.`, 'success');
    } catch {
      onNotify('Gagal membaca file. Pastikan format .xlsx atau .csv sesuai.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar & Actions */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Tabel Data
            </button>
            <button
              type="button"
              onClick={() => setViewMode('barcode')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'barcode'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Kartu Barcode
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'barcode' && (
              <button
                type="button"
                disabled={filtered.length === 0 || exportingBarcodePdf}
                onClick={async () => {
                  if (filtered.length === 0 || exportingBarcodePdf) return;
                  setExportingBarcodePdf(true);
                  try {
                    const filename = await downloadStudentBarcodesPdf(filtered, studentPhotos);
                    onNotify(
                      `Berhasil mengunduh PDF ${filtered.length} Kartu Barcode Siswa: ${filename}`,
                      'success'
                    );
                  } catch {
                    onNotify('Gagal membuat file PDF Kartu Barcode Siswa.', 'error');
                  } finally {
                    setExportingBarcodePdf(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 text-xs font-semibold text-white shadow-sm whitespace-nowrap"
              >
                {exportingBarcodePdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {exportingBarcodePdf
                  ? 'Menyiapkan PDF...'
                  : `Unduh PDF Barcode (${filtered.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              CSV
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                if (!isAdmin) {
                  onNotify('Aktifkan mode Admin di sidebar untuk import Excel/CSV.', 'error');
                  return;
                }
                fileInputRef.current?.click();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap ${
                isAdmin
                  ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
              }`}
              title={isAdmin ? 'Import .xlsx / .csv (format Arsip SGBA)' : 'Khusus Admin'}
            >
              <Upload className="w-3.5 h-3.5" />
              Import
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isAdmin) {
                  onNotify('Aktifkan mode Admin/Coach untuk menyinkronkan KU otomatis.', 'error');
                  return;
                }
                setSyncModalOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                isAdmin
                  ? 'border-slate-200 bg-white hover:bg-red-50 hover:border-[#C8232C] text-slate-700'
                  : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
              }`}
              title={`Sinkronkan seluruh KU siswa berdasarkan usia tahun ${currentYear}`}
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#C8232C]" />
              Sinkronkan KU Otomatis
              {autoKuDiffs.length > 0 && (
                <span className="font-mono text-[10px] font-bold text-[#C8232C]">
                  ({autoKuDiffs.length})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                isAdmin
                  ? 'bg-[#C8232C] hover:bg-[#A31B22] text-white'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
              title={isAdmin ? 'Tambah siswa baru' : 'Khusus Admin'}
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Siswa
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, No Induk, nama/no jersey, kelas..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
            />
          </div>

          <select
            value={kelasFilter}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Kelas ({students.length})</option>
            {availableClasses.map((kls) => (
              <option key={kls} value={kls}>
                {kls} ({classCounts.get(kls) || 0})
              </option>
            ))}
            <option value="__EMPTY__">Belum ada kelas ({emptyClassCount})</option>
          </select>

          <select
            value={kuFilter}
            onChange={(e) => setKuFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua KU</option>
            <optgroup label={`KU Otomatis (Tahun ${currentYear})`}>
              {AUTO_KU_OPTIONS.map((ku) => (
                <option key={ku} value={ku}>
                  {ku}
                </option>
              ))}
              <option value="KU-18+">KU-18+</option>
            </optgroup>
            <optgroup label="Kelompok Roster SIBA">
              {AGE_GROUPS.map((ku) => (
                <option key={ku} value={ku}>
                  {ku}
                </option>
              ))}
            </optgroup>
          </select>

          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua L/P</option>
            <option value="Putra">L (Putra)</option>
            <option value="Putri">P (Putri)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Status ({students.length})</option>
            <option value="Aktif">Aktif ({statusCounts.active})</option>
            <option value="Tidak Aktif">Tidak Aktif ({statusCounts.inactive})</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-xs text-slate-500 tabular-nums">
              Menampilkan <strong className="text-slate-900">{filtered.length}</strong> dari{' '}
              {students.length} data siswa · Rumus umur & KU: Tahun {currentYear} − Tahun Lahir
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setKelasFilter('ALL');
                  setKuFilter('ALL');
                  setGenderFilter('ALL');
                  setStatusFilter('ALL');
                  setOnlyPromotion(false);
                }}
                className="text-xs font-semibold text-[#C8232C] hover:underline"
              >
                Reset Filter
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOnlyPromotion((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              onlyPromotion
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            Siap Naik KU ({promotionCount})
          </button>
        </div>
      </div>

      {/* Table or Barcode Grid */}
      {viewMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="py-3 px-3 text-center whitespace-nowrap">NO</th>
                  <th className="py-3 px-3 whitespace-nowrap">No Induk</th>
                  <th className="py-3 px-3 whitespace-nowrap">Tanggal Lahir</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Tahun Lahir</th>
                  <th className="py-3 px-3 whitespace-nowrap">Nama Lengkap</th>
                  <th className="py-3 px-3 whitespace-nowrap">Umur / KU</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">L/P</th>
                  <th className="py-3 px-3 whitespace-nowrap">Kelas</th>
                  <th className="py-3 px-3 whitespace-nowrap">Nama Jersey</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">No Jersey</th>
                  <th className="py-3 px-3 whitespace-nowrap">Size Jersey</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-12 text-center text-slate-500">
                      Tidak ada data siswa yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filtered.map((stu, idx) => {
                    const isInactive = stu.status_aktif !== 'Aktif';
                    const promo = !isInactive && isReadyForPromotion(stu);
                    const kuInfo = getEffectiveKuInfo(stu, todayDate);
                    const birthYear = resolveBirthYear(stu.tanggal_lahir, stu.tahun_kelahiran);
                    const normalizedKelas = normalizeKelasName(stu.kelas);
                    const docs = docStatusMap.get(stu.nomor_id) || {
                      akta: false,
                      kk: false,
                      sert: false,
                    };
                    const docCount = Number(docs.akta) + Number(docs.kk) + Number(docs.sert);
                    return (
                      <tr
                        key={stu.id}
                        className={`transition-colors ${
                          isInactive
                            ? 'bg-slate-50/80 hover:bg-slate-100/70'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-2.5 px-3 text-center font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {stu.no_urut ?? idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs font-semibold text-[#142157] tabular-nums whitespace-nowrap">
                          {stu.nomor_id}
                        </td>
                        <td className="py-2.5 px-3 text-xs tabular-nums whitespace-nowrap text-slate-700">
                          {stu.tanggal_lahir ? (
                            formatBirthDateDisplay(stu.tanggal_lahir)
                          ) : (
                            <span className="text-slate-400">Belum diatur</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums whitespace-nowrap text-slate-700">
                          {birthYear ? birthYear : <span className="text-slate-400">-</span>}
                        </td>
                        <td className="py-2.5 px-3 min-w-[210px]">
                          <div className="flex items-center gap-2.5">
                            {studentPhotos[stu.nomor_id] ? (
                              <img
                                src={studentPhotos[stu.nomor_id]}
                                alt={stu.nama}
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                                {getStudentInitials(stu.nama)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-900 text-xs sm:text-sm">
                                  {stu.nama}
                                </span>
                                {promo && (
                                  <span
                                    title={`Tahun ${NEXT_YEAR} usia ${
                                      birthYear ? NEXT_YEAR - birthYear : '-'
                                    } th → ${getNextAgeGroup(stu.kelompok)}`}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md whitespace-nowrap"
                                  >
                                    <ArrowUpCircle className="w-3 h-3" />
                                    Naik KU
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 truncate">
                                {stu.kelompok}
                                {stu.no_whatsapp ? ` · ${stu.no_whatsapp}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs tabular-nums whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900">
                              {formatDynamicAge(
                                stu.tanggal_lahir,
                                todayDate,
                                '-',
                                stu.tahun_kelahiran
                              )}
                            </span>
                            <span
                              title={
                                kuInfo.isManualOverride
                                  ? `KU Manual Admin (Otomatis Tahun ${currentYear}: ${kuInfo.autoKu})`
                                  : birthYear
                                    ? `KU Otomatis dari tahun lahir (${currentYear} − ${birthYear} = ${kuInfo.age} th)`
                                    : 'Tahun lahir belum diatur'
                              }
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                kuInfo.effectiveKu === '-'
                                  ? 'bg-slate-100 text-slate-400'
                                  : kuInfo.isManualOverride
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-blue-50 text-[#142157] border border-blue-200'
                              }`}
                            >
                              {kuInfo.effectiveKu}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] font-bold ${
                              stu.gender === 'Putri'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-sky-50 text-sky-700 border border-sky-200'
                            }`}
                            title={stu.gender}
                          >
                            {stu.gender === 'Putri' ? 'P' : 'L'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                          {normalizedKelas ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 text-[#142157] border border-indigo-200/80 font-semibold text-[11px]">
                              {normalizedKelas}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                          {stu.nama_jersey || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-xs font-bold text-slate-800 tabular-nums whitespace-nowrap">
                          {stu.nomor_punggung ? (
                            <span className="inline-flex items-center justify-center min-w-[28px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-800">
                              {stu.nomor_punggung}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                          {stu.size_jersey || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => handleQuickToggleStatus(stu)}
                              title={`Klik untuk ubah status ke ${
                                isInactive ? 'Aktif' : 'Tidak Aktif'
                              }`}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                isInactive
                                  ? 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-slate-100 hover:text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isInactive ? 'bg-slate-400' : 'bg-emerald-500'
                                }`}
                              />
                              {stu.status_aktif}
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                isInactive
                                  ? 'bg-slate-100 text-slate-600 border-slate-300'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isInactive ? 'bg-slate-400' : 'bg-emerald-500'
                                }`}
                              />
                              {stu.status_aktif}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setBarcodeStudent(stu)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#C8232C] transition-colors"
                              title="Lihat Barcode & Kartu Siswa"
                            >
                              <ScanBarcode className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({
                                  page: 'report-card',
                                  studentNomorId: stu.nomor_id,
                                })
                              }
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#C8232C] transition-colors"
                              title="Buka Raport A4"
                            >
                              <FileSpreadsheet className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({
                                  page: 'archive',
                                  studentNomorId: stu.nomor_id,
                                })
                              }
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#C8232C] transition-colors"
                              title={`Buka Arsip Dokumen (${docCount}/3 berkas)`}
                            >
                              <FileArchive className="w-4 h-4" />
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(stu)}
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                                  title="Edit Siswa"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(stu)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                                  title="Hapus Siswa"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Barcode Cards Grid (also print-ready!) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 print:grid-cols-3 print:gap-3">
          {filtered.map((stu, idx) => {
            const kuInfo = getEffectiveKuInfo(stu, todayDate);
            const birthYear = resolveBirthYear(stu.tanggal_lahir, stu.tahun_kelahiran);
            const normalizedKelas = normalizeKelasName(stu.kelas);
            const birthLabel = stu.tanggal_lahir
              ? formatBirthDateDisplay(stu.tanggal_lahir)
              : birthYear
                ? `Th. ${birthYear}`
                : 'Belum diatur';
            const isInactive = stu.status_aktif !== 'Aktif';
            return (
              <div
                key={stu.id}
                onClick={() => setBarcodeStudent(stu)}
                className={`rounded-2xl border shadow-sm p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[#C8232C] transition-colors print-break-avoid print:shadow-none print:rounded-lg ${
                  isInactive
                    ? 'bg-slate-50 border-slate-200/90 opacity-85'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold tracking-wider text-[#C8232C]">
                      #{stu.no_urut ?? idx + 1} · {normalizedKelas || stu.kelompok}
                      {kuInfo.effectiveKu !== '-' ? ` · ${kuInfo.effectiveKu}` : ''}
                    </p>
                    <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                      {stu.nama}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {stu.gender === 'Putri' ? 'P' : 'L'} · {birthLabel} (
                      {formatDynamicAge(stu.tanggal_lahir, todayDate, '-', stu.tahun_kelahiran)})
                    </p>
                    {(stu.nama_jersey || stu.size_jersey) && (
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        Jersey: {stu.nama_jersey || '-'}
                        {stu.size_jersey ? ` · ${stu.size_jersey}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                      #{stu.nomor_punggung}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isInactive
                          ? 'bg-slate-200/80 text-slate-600 border-slate-300'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {stu.status_aktif}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex justify-center">
                  <StudentBarcode value={stu.nomor_id} height={36} width={1.5} fontSize={10} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Barcode / ID Card Modal */}
      <StudentIdCardModal
        student={barcodeStudent}
        photoUrl={barcodeStudent ? studentPhotos[barcodeStudent.nomor_id] : undefined}
        onClose={() => setBarcodeStudent(null)}
        onNotify={onNotify}
      />

      {/* Add / Edit Student Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setFormOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitForm} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {formError}
                </div>
              )}

              {/* Student Profile Photo Upload */}
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                {formPhoto ? (
                  <img
                    src={formPhoto}
                    alt={form.nama || 'Foto Siswa'}
                    className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
                  />
                ) : (
                  <span className="w-14 h-14 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-base font-extrabold inline-flex items-center justify-center shadow-sm shrink-0">
                    {getStudentInitials(form.nama || 'SB')}
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-bold text-slate-800">
                    Foto Profil Siswa (Database Foto)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Otomatis ditampilkan pada tabel siswa, kartu anggota & ucapan ulang tahun.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#C8232C] text-[11px] font-semibold text-slate-700 transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#C8232C]" />
                      {formPhoto ? 'Ganti Foto' : 'Unggah Foto'}
                    </button>
                    {formPhoto && (
                      <button
                        type="button"
                        onClick={() => setFormPhoto(null)}
                        className="text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 1: NO, No Induk, No Jersey */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    NO
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.no_urut}
                    onChange={(e) => setForm({ ...form, no_urut: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    No Induk <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={form.nomor_id}
                    onChange={(e) => setForm({ ...form, nomor_id: e.target.value })}
                    placeholder="090000101"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    No Jersey <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={form.nomor_punggung}
                    onChange={(e) => {
                      const nextJersey = e.target.value;
                      const yearNum = Number(form.tahun_kelahiran);
                      setForm({
                        ...form,
                        nomor_punggung: nextJersey,
                        nomor_id: editingStudent
                          ? form.nomor_id
                          : buildAutoNoInduk(yearNum, nextJersey, form.gender),
                      });
                    }}
                    placeholder="295"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
              </div>

              {/* Row 2: Nama Lengkap */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nama Lengkap <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                  required
                />
              </div>

              {/* Row 3: Tanggal Lahir & Tahun Lahir */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tanggal Lahir{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      (Umur {currentYear}:{' '}
                      {formatDynamicAge(
                        form.tanggal_lahir,
                        todayDate,
                        'Belum diatur',
                        form.tahun_kelahiran
                      )}
                      )
                    </span>
                  </label>
                  <input
                    type="date"
                    value={form.tanggal_lahir}
                    max={todayDate.toISOString().slice(0, 10)}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      const parts = parseBirthDateParts(nextDate);
                      const nextYearStr = parts ? String(parts.year) : form.tahun_kelahiran;
                      const nextYearNum = parts ? parts.year : Number(form.tahun_kelahiran);
                      const autoGroup =
                        nextYearNum >= 1920 && nextYearNum <= currentYear
                          ? getAutoKU(nextYearNum, form.gender, currentYear)
                          : form.kelompok;
                      setForm({
                        ...form,
                        tanggal_lahir: nextDate,
                        tahun_kelahiran: nextYearStr,
                        nomor_id:
                          !editingStudent && nextYearNum >= 1990
                            ? buildAutoNoInduk(nextYearNum, form.nomor_punggung, form.gender)
                            : form.nomor_id,
                        kelompok: form.ku_manual ? form.kelompok : autoGroup,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tahun Lahir{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      (dasar umur & KU)
                    </span>
                  </label>
                  <input
                    type="number"
                    min={1995}
                    max={currentYear}
                    value={form.tahun_kelahiran}
                    onChange={(e) => {
                      const nextYearStr = e.target.value;
                      const nextYear = Number(nextYearStr);
                      const isValidYear =
                        nextYearStr.length === 4 &&
                        Number.isFinite(nextYear) &&
                        nextYear >= 1995 &&
                        nextYear <= currentYear;
                      const autoKu = isValidYear
                        ? getAutoKU(nextYear, form.gender, currentYear)
                        : form.kelompok;
                      const syncedDate =
                        isValidYear && form.tanggal_lahir
                          ? replaceBirthDateYear(form.tanggal_lahir, nextYear)
                          : form.tanggal_lahir;
                      setForm({
                        ...form,
                        tahun_kelahiran: nextYearStr,
                        tanggal_lahir: syncedDate,
                        nomor_id:
                          !editingStudent && isValidYear
                            ? buildAutoNoInduk(nextYear, form.nomor_punggung, form.gender)
                            : form.nomor_id,
                        kelompok: form.ku_manual ? form.kelompok : autoKu,
                      });
                    }}
                    placeholder="Contoh: 2014"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              {/* Row 4: L/P & Kelas */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    L/P (Gender)
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => {
                      const nextGender = e.target.value as Gender;
                      const resolvedYear =
                        resolveBirthYear(form.tanggal_lahir, form.tahun_kelahiran) ??
                        currentYear - 12;
                      const autoKu = getAutoKU(resolvedYear, nextGender, currentYear);
                      setForm({
                        ...form,
                        gender: nextGender,
                        nomor_id: !editingStudent
                          ? buildAutoNoInduk(resolvedYear, form.nomor_punggung, nextGender)
                          : form.nomor_id,
                        kelompok: form.ku_manual ? form.kelompok : autoKu,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    <option value="Putra">L — Putra</option>
                    <option value="Putri">P — Putri</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kelas
                  </label>
                  <input
                    type="text"
                    list="sgba-student-classes"
                    value={form.kelas}
                    onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                    placeholder="Stallion, Hera, Zeus, Athena..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                  />
                  <datalist id="sgba-student-classes">
                    {availableClasses.map((kls) => (
                      <option key={kls} value={kls} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Row 5: Nama Jersey & Size Jersey */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nama Jersey
                  </label>
                  <input
                    type="text"
                    value={form.nama_jersey}
                    onChange={(e) => setForm({ ...form, nama_jersey: e.target.value })}
                    placeholder="Contoh: Abil, Atha, Zahra"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Size Jersey
                  </label>
                  <input
                    type="text"
                    value={form.size_jersey}
                    onChange={(e) => setForm({ ...form, size_jersey: e.target.value })}
                    placeholder="Contoh: M Dewasa, XL Anak"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              {/* Row 6: KU Manual & Kelompok Latihan & Status */}
              {(() => {
                const resolvedYear = resolveBirthYear(
                  form.tanggal_lahir,
                  form.tahun_kelahiran
                );
                const liveAge = calculateAgeOnDate(
                  form.tanggal_lahir,
                  todayDate,
                  form.tahun_kelahiran
                );
                const autoKuCat = getAutoKuCategoryFromAge(liveAge);
                const recommendedGroup = getAutoKU(
                  resolvedYear ?? currentYear - 12,
                  form.gender,
                  currentYear
                );
                const isManualGroupOverride = form.kelompok !== recommendedGroup;
                return (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          KU Manual / Override
                        </label>
                        <select
                          value={form.ku_manual}
                          onChange={(e) => setForm({ ...form, ku_manual: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                        >
                          <option value="">Otomatis (Tahun Lahir)</option>
                          {AUTO_KU_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt} (Manual)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Kelompok Latihan
                        </label>
                        <select
                          value={form.kelompok}
                          onChange={(e) =>
                            setForm({ ...form, kelompok: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                        >
                          {AGE_GROUPS.map((ku) => (
                            <option key={ku} value={ku}>
                              {ku}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Status
                        </label>
                        <select
                          value={form.status_aktif}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              status_aktif: e.target.value as StudentStatus,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                        >
                          <option value="Aktif">Aktif</option>
                          <option value="Tidak Aktif">Tidak Aktif</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                      <span>
                        Usia tahun {currentYear} ({resolvedYear ? `${currentYear} − ${resolvedYear}` : 'belum diisi'}):{' '}
                        <strong className="text-slate-900">
                          {liveAge !== null ? `${liveAge} tahun` : 'Belum diatur'}
                        </strong>{' '}
                        · KU Otomatis:{' '}
                        <strong className="text-[#142157]">
                          {form.ku_manual ? `${form.ku_manual} (Manual)` : autoKuCat}
                        </strong>{' '}
                        → Roster:{' '}
                        {isManualGroupOverride ? (
                          <>
                            Rekomendasi{' '}
                            <strong className="text-slate-800">{recommendedGroup}</strong>{' '}
                            <span className="text-[#C8232C] font-semibold">
                              (Manual: {form.kelompok})
                            </span>
                          </>
                        ) : (
                          <strong className="text-[#C8232C]">{recommendedGroup}</strong>
                        )}
                      </span>
                      {isManualGroupOverride && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({ ...form, kelompok: recommendedGroup })
                          }
                          className="font-semibold text-[#C8232C] hover:underline whitespace-nowrap"
                        >
                          Gunakan Otomatis
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Position & WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Posisi Pemain
                  </label>
                  <select
                    value={form.posisi}
                    onChange={(e) =>
                      setForm({ ...form, posisi: e.target.value as PlayerPosition | '' })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    <option value="">-- Pilih Posisi (Opsional) --</option>
                    {PLAYER_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    No. WhatsApp Orang Tua / Siswa (Opsional)
                  </label>
                  <input
                    type="tel"
                    value={form.no_whatsapp}
                    onChange={(e) => setForm({ ...form, no_whatsapp: e.target.value })}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              {/* Height & Weight (Optional / Non-Mandatory, Synced with Raport) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tinggi Badan — cm{' '}
                    <span className="text-[11px] font-normal text-slate-400">(opsional)</span>
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={230}
                    step={0.5}
                    value={form.tinggi_cm}
                    onChange={(e) => setForm({ ...form, tinggi_cm: e.target.value })}
                    placeholder="Contoh: 155"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Berat Badan — kg{' '}
                    <span className="text-[11px] font-normal text-slate-400">(opsional)</span>
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={150}
                    step={0.5}
                    value={form.berat_kg}
                    onChange={(e) => setForm({ ...form, berat_kg: e.target.value })}
                    placeholder="Contoh: 45"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <p className="text-xs font-semibold text-red-600">
                  * mandatory harus diisi
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22]"
                  >
                    {editingStudent ? 'Simpan Perubahan' : 'Simpan Siswa'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">Hapus Data Siswa?</h3>
              <p className="text-xs text-slate-600 mt-1">
                Data <strong>{deleteTarget.nama}</strong> ({deleteTarget.nomor_id}) akan
                dihapus dari daftar master siswa.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteStudent(deleteTarget.id);
                  onNotify(`Siswa ${deleteTarget.nama} berhasil dihapus.`, 'success');
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-red-600 hover:bg-red-700"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto-KU Sync Confirmation Modal */}
      {syncModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setSyncModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Sinkronkan Kelompok Usia (KU) Otomatis — Tahun {currentYear}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menyesuaikan KU seluruh siswa berdasarkan tahun berjalan ({currentYear}) dikurangi tahun lahir & gender
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              {autoKuDiffs.length === 0 ? (
                <div className="py-8 text-center space-y-1">
                  <p className="text-sm font-bold text-emerald-700">
                    Seluruh KU siswa sudah sesuai dengan usia tahun {currentYear}.
                  </p>
                  <p className="text-xs text-slate-500">
                    Tidak ada perubahan kelompok umur yang diperlukan saat ini.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-600">
                    Ditemukan <strong className="text-slate-900">{autoKuDiffs.length} siswa</strong>{' '}
                    yang kelompok umurnya akan disesuaikan untuk tahun{' '}
                    <strong className="text-slate-900">{currentYear}</strong>:
                  </p>
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                          <tr>
                            <th className="py-2.5 px-3">SISWA</th>
                            <th className="py-2.5 px-3">TAHUN LAHIR / USIA</th>
                            <th className="py-2.5 px-3">KU SAAT INI</th>
                            <th className="py-2.5 px-3">KU OTOMATIS ({currentYear})</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {autoKuDiffs.map(({ student, birthYear, expectedAge, expectedKu }) => (
                            <tr key={student.id}>
                              <td className="py-2 px-3">
                                <p className="font-semibold text-slate-900">
                                  {student.nama}
                                </p>
                                <p className="text-[11px] font-mono text-slate-500">
                                  #{student.nomor_punggung} · {student.gender === 'Putri' ? 'P' : 'L'}
                                </p>
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                                {birthYear} ({expectedAge} th)
                              </td>
                              <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                                {student.kelompok}
                              </td>
                              <td className="py-2 px-3 font-bold text-[#C8232C] whitespace-nowrap">
                                {expectedKu}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-slate-200 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
              >
                Tutup
              </button>
              {autoKuDiffs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const count = autoKuDiffs.length;
                    onSyncAutoKu();
                    setSyncModalOpen(false);
                    onNotify(
                      `Berhasil menyinkronkan KU otomatis untuk ${count} siswa sesuai tahun ${currentYear}.`,
                      'success'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Terapkan Sinkronisasi ({autoKuDiffs.length} Siswa)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
