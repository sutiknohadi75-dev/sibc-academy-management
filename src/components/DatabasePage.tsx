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
import { AGE_GROUPS, PLAYER_POSITIONS } from '../types';
import {
  computeAge,
  getAutoKU,
  getNextAgeGroup,
  getStudentInitials,
  isReadyForPromotion,
  NEXT_YEAR,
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

function createEmptyForm() {
  const defaultBirthYear = getCurrentYearWib() - 12;
  const autoKu = getAutoKU(defaultBirthYear, 'Putra');
  return {
    nomor_id: '',
    nomor_punggung: '',
    nama: '',
    tahun_kelahiran: defaultBirthYear,
    gender: 'Putra' as Gender,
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (
        q &&
        !(
          s.nama.toLowerCase().includes(q) ||
          s.nomor_id.toLowerCase().includes(q) ||
          s.nomor_punggung.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      if (kuFilter !== 'ALL' && s.kelompok !== kuFilter) return false;
      if (genderFilter !== 'ALL' && s.gender !== genderFilter) return false;
      if (statusFilter !== 'ALL' && s.status_aktif !== statusFilter) return false;
      if (onlyPromotion && !isReadyForPromotion(s)) return false;
      return true;
    });
  }, [students, search, kuFilter, genderFilter, statusFilter, onlyPromotion]);

  const promotionCount = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif' && isReadyForPromotion(s)).length,
    [students]
  );

  // Preview of students whose KU differs from live real-time getAutoKU(tahun_kelahiran, gender)
  const autoKuDiffs = useMemo(() => {
    return students
      .filter((s) => s.tahun_kelahiran > 1990)
      .map((s) => {
        const expectedAge = computeAge(s.tahun_kelahiran, currentYear);
        const expectedKu = getAutoKU(s.tahun_kelahiran, s.gender, currentYear);
        return { student: s, expectedAge, expectedKu };
      })
      .filter((item) => item.student.kelompok !== item.expectedKu);
  }, [students, currentYear]);

  const openAddModal = () => {
    if (!isAdmin) {
      onNotify('Beralih ke mode Admin di sidebar untuk menambah siswa.', 'error');
      return;
    }
    const nextNum = String(students.length + 1).padStart(4, '0');
    const empty = createEmptyForm();
    const yearPrefix = String(empty.tahun_kelahiran).slice(-2);
    setEditingStudent(null);
    setForm({
      ...empty,
      nomor_id: `${yearPrefix}${nextNum}01`,
      nomor_punggung: nextNum,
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
      nomor_id: stu.nomor_id,
      nomor_punggung: stu.nomor_punggung,
      nama: stu.nama,
      tahun_kelahiran: stu.tahun_kelahiran,
      gender: stu.gender,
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
    if (!/^\d{8}$/.test(idClean)) {
      setFormError('Nomor ID harus berupa 8 digit angka (contoh: 12010701).');
      return;
    }
    if (!form.nomor_punggung.trim()) {
      setFormError('Nomor punggung wajib diisi.');
      return;
    }
    if (!form.nama.trim()) {
      setFormError('Nama lengkap siswa wajib diisi.');
      return;
    }
    if (!form.tahun_kelahiran || Number.isNaN(Number(form.tahun_kelahiran))) {
      setFormError('Tahun lahir / umur siswa wajib diisi.');
      return;
    }
    const duplicate = students.find(
      (s) => s.nomor_id === idClean && s.id !== editingStudent?.id
    );
    if (duplicate) {
      setFormError(`Nomor ID ${idClean} sudah digunakan oleh ${duplicate.nama}.`);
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

    const record: Student = {
      id: editingStudent?.id || `stu-${idClean}`,
      nomor_id: idClean,
      nomor_punggung: form.nomor_punggung.trim().padStart(4, '0'),
      nama: form.nama.trim(),
      tahun_kelahiran: Number(form.tahun_kelahiran),
      umur: computeAge(Number(form.tahun_kelahiran)),
      gender: form.gender,
      kelompok: form.kelompok,
      kelompok_awal: form.kelompok_awal.trim() || form.kelompok,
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
    const rows = filtered.map((s, i) => ({
      no: i + 1,
      nomor_id: s.nomor_id,
      nomor_punggung: s.nomor_punggung,
      nama: s.nama,
      tahun_kelahiran: s.tahun_kelahiran,
      umur: s.umur,
      gender: s.gender,
      kelompok: s.kelompok,
      kelompok_awal: s.kelompok_awal,
      posisi: s.posisi || '',
      tinggi_cm: s.tinggi_cm ?? '',
      berat_kg: s.berat_kg ?? '',
      no_whatsapp: s.no_whatsapp || '',
      status_aktif: s.status_aktif,
      catatan_data: s.catatan_data || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students_Master');
    XLSX.writeFile(wb, `SGBA_Students.${format}`);
    onNotify(`Berhasil mengekspor ${rows.length} siswa ke format .${format}.`, 'success');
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
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheetName =
        wb.SheetNames.find((n) => n.toLowerCase().includes('student')) ||
        wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: false,
      });

      const parsed: Student[] = [];
      rawRows.forEach((row) => {
        const nomorId = String(row.nomor_id ?? row.NOMOR_ID ?? '').trim().padStart(8, '0');
        const nama = String(row.nama ?? row.NAMA ?? '').trim();
        if (!nomorId || nomorId === '00000000' || !nama) return;
        const tahun =
          Number(row.tahun_kelahiran ?? row.TAHUN_KELAHIRAN ?? currentYear - 12) ||
          currentYear - 12;
        const genderRaw = String(row.gender ?? row.GENDER ?? 'Putra').trim().toLowerCase();
        const gender: Gender =
          genderRaw.includes('putri') || genderRaw === 'pi' || genderRaw === 'p'
            ? 'Putri'
            : 'Putra';
        const statusRaw = String(row.status_aktif ?? 'Aktif').trim().toLowerCase();
        const status: StudentStatus = statusRaw.includes('draft')
          ? 'Draft/Placeholder'
          : 'Aktif';
        const rawKelompok = String(row.kelompok ?? row.KELOMPOK ?? '').trim();
        const kelompok = rawKelompok || getAutoKU(tahun, gender, currentYear);
        const rawPos = String(row.posisi ?? row.POSISI ?? '').trim();
        const matchedPos = PLAYER_POSITIONS.find(
          (p) => p.toLowerCase() === rawPos.toLowerCase()
        );
        const hVal = Number(row.tinggi_cm ?? row.TINGGI_CM ?? 0);
        const wVal = Number(row.berat_kg ?? row.BERAT_KG ?? 0);
        const waVal = String(
          row.no_whatsapp ?? row.NO_WHATSAPP ?? row.no_wa ?? row.telepon ?? ''
        ).trim();
        parsed.push({
          id: `stu-${nomorId}`,
          nomor_id: nomorId,
          nomor_punggung: String(row.nomor_punggung ?? '0000').trim().padStart(4, '0'),
          nama,
          tahun_kelahiran: tahun,
          umur: computeAge(tahun, currentYear),
          gender,
          kelompok,
          kelompok_awal: String(row.kelompok_awal ?? kelompok).trim() || kelompok,
          posisi: matchedPos,
          tinggi_cm: hVal > 0 ? hVal : undefined,
          berat_kg: wVal > 0 ? wVal : undefined,
          no_whatsapp: waVal || undefined,
          status_aktif: status,
          catatan_data: String(row.catatan_data ?? '').trim(),
        });
      });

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
                  onNotify('Aktifkan mode Admin di sidebar untuk import Excel.', 'error');
                  return;
                }
                fileInputRef.current?.click();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap ${
                isAdmin
                  ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
              }`}
              title={isAdmin ? 'Import .xlsx / .csv' : 'Khusus Admin'}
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, Nomor ID 8 digit, atau no. punggung..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
            />
          </div>

          <select
            value={kuFilter}
            onChange={(e) => setKuFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua KU</option>
            {AGE_GROUPS.map((ku) => (
              <option key={ku} value={ku}>
                {ku}
              </option>
            ))}
          </select>

          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Gender</option>
            <option value="Putra">Putra</option>
            <option value="Putri">Putri</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Draft/Placeholder">Draft/Placeholder</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <p className="text-xs text-slate-500 tabular-nums">
            Menampilkan <strong className="text-slate-900">{filtered.length}</strong> dari{' '}
            {students.length} data siswa
          </p>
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
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-4">ID / PUNGGUNG</th>
                  <th className="py-3 px-4">NAMA SISWA</th>
                  <th className="py-3 px-4">KU / POSISI</th>
                  <th className="py-3 px-4">LAHIR / FISIK</th>
                  <th className="py-3 px-4">WHATSAPP</th>
                  <th className="py-3 px-4">STATUS</th>
                  <th className="py-3 px-4 text-center">DOK (A/K/S)</th>
                  <th className="py-3 px-4 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Tidak ada data siswa yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filtered.map((stu) => {
                    const promo = stu.status_aktif === 'Aktif' && isReadyForPromotion(stu);
                    const docs = docStatusMap.get(stu.nomor_id) || {
                      akta: false,
                      kk: false,
                      sert: false,
                    };
                    return (
                      <tr
                        key={stu.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-slate-900 block">
                            {stu.nomor_id}
                          </span>
                          <span className="text-slate-400">#{stu.nomor_punggung}</span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {studentPhotos[stu.nomor_id] ? (
                              <img
                                src={studentPhotos[stu.nomor_id]}
                                alt={stu.nama}
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                {getStudentInitials(stu.nama)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-900">
                                  {stu.nama}
                                </span>
                                {promo && (
                                  <span
                                    title={`Tahun ${NEXT_YEAR} usia ${computeAge(
                                      stu.tahun_kelahiran,
                                      NEXT_YEAR
                                    )} th → ${getNextAgeGroup(stu.kelompok)}`}
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md whitespace-nowrap"
                                  >
                                    <ArrowUpCircle className="w-3 h-3" />
                                    Siap Naik KU
                                  </span>
                                )}
                              </div>
                              {stu.status_aktif === 'Draft/Placeholder' && (
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  {stu.catatan_data || 'Perlu konfirmasi nama asli'}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span className="font-semibold text-slate-800 block">
                            {stu.kelompok}
                          </span>
                          <span className="text-slate-500">
                            {stu.posisi ? stu.posisi : stu.gender}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap text-slate-700">
                          <span className="block font-medium">
                            {stu.tahun_kelahiran} · {stu.umur} th
                          </span>
                          <span className="text-[11px] text-slate-500">
                            TB: {stu.tinggi_cm ? `${stu.tinggi_cm} cm` : '-'} · BB:{' '}
                            {stu.berat_kg ? `${stu.berat_kg} kg` : '-'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono tabular-nums whitespace-nowrap text-slate-600">
                          {stu.no_whatsapp ? (
                            <span className="text-emerald-700 font-semibold">
                              {stu.no_whatsapp}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-sans">Belum diisi</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {stu.status_aktif === 'Aktif' ? (
                            <span className="text-emerald-700 font-semibold">Aktif</span>
                          ) : (
                            <span className="text-slate-500 font-medium">
                              Draft/Placeholder
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold">
                            <span
                              title="Akta Kelahiran"
                              className={`w-6 h-6 rounded-md inline-flex items-center justify-center ${
                                docs.akta
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              A
                            </span>
                            <span
                              title="Kartu Keluarga"
                              className={`w-6 h-6 rounded-md inline-flex items-center justify-center ${
                                docs.kk
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              K
                            </span>
                            <span
                              title="Sertifikat Lomba"
                              className={`w-6 h-6 rounded-md inline-flex items-center justify-center ${
                                docs.sert
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              S
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setBarcodeStudent(stu)}
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#C8232C] transition-colors"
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
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#C8232C] transition-colors"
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
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#C8232C] transition-colors"
                              title="Buka Arsip Dokumen"
                            >
                              <FileArchive className="w-4 h-4" />
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(stu)}
                                  className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                                  title="Edit Siswa"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(stu)}
                                  className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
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
          {filtered.map((stu) => (
            <div
              key={stu.id}
              onClick={() => setBarcodeStudent(stu)}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[#C8232C] transition-colors print-break-avoid print:shadow-none print:rounded-lg"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-wider text-[#C8232C]">
                    SGBA · {stu.kelompok}
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                    {stu.nama}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {stu.gender} · {stu.tahun_kelahiran} ({stu.umur} th)
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                  #{stu.nomor_punggung}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-100 flex justify-center">
                <StudentBarcode value={stu.nomor_id} height={36} width={1.5} fontSize={10} />
              </div>
            </div>
          ))}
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
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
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
                    Otomatis ditampilkan pada tabel siswa & running text TOP KU.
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nomor ID (8 digit)
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={form.nomor_id}
                    onChange={(e) => setForm({ ...form, nomor_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nomor Punggung <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={form.nomor_punggung}
                    onChange={(e) => setForm({ ...form, nomor_punggung: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nama Lengkap Siswa <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tahun Kelahiran / Umur ({computeAge(Number(form.tahun_kelahiran), currentYear)} th){' '}
                    <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={currentYear - 4}
                    value={form.tahun_kelahiran}
                    onChange={(e) => {
                      const nextYear = Number(e.target.value);
                      const autoKu =
                        nextYear >= 1995 && nextYear <= currentYear
                          ? getAutoKU(nextYear, form.gender, currentYear)
                          : form.kelompok;
                      setForm({
                        ...form,
                        tahun_kelahiran: nextYear,
                        kelompok: autoKu,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Gender
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => {
                      const nextGender = e.target.value as Gender;
                      const autoKu = getAutoKU(
                        Number(form.tahun_kelahiran),
                        nextGender,
                        currentYear
                      );
                      setForm({
                        ...form,
                        gender: nextGender,
                        kelompok: autoKu,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    <option value="Putra">Putra</option>
                    <option value="Putri">Putri</option>
                  </select>
                </div>
              </div>

              {(() => {
                const liveAge = computeAge(Number(form.tahun_kelahiran), currentYear);
                const recommendedKu = getAutoKU(
                  Number(form.tahun_kelahiran),
                  form.gender,
                  currentYear
                );
                const isManualOverride = form.kelompok !== recommendedKu;
                return (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Kelompok Umur (KU)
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
                          <option value="Draft/Placeholder">Draft/Placeholder</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                      <span>
                        Usia tahun <strong className="text-slate-900">{currentYear}</strong>:{' '}
                        <strong className="text-slate-900">{liveAge} tahun</strong> →{' '}
                        {isManualOverride ? (
                          <>
                            Rekomendasi otomatis{' '}
                            <strong className="text-slate-800">{recommendedKu}</strong>{' '}
                            <span className="text-[#C8232C] font-semibold">
                              (Diubah manual ke {form.kelompok})
                            </span>
                          </>
                        ) : (
                          <>
                            Otomatis masuk{' '}
                            <strong className="text-[#C8232C]">{recommendedKu}</strong>
                          </>
                        )}
                      </span>
                      {isManualOverride && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({ ...form, kelompok: recommendedKu })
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
                  Menyesuaikan KU seluruh siswa berdasarkan tahun kelahiran & gender sesuai tahun berjalan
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
                            <th className="py-2.5 px-3">LAHIR / USIA</th>
                            <th className="py-2.5 px-3">KU SAAT INI</th>
                            <th className="py-2.5 px-3">KU OTOMATIS ({currentYear})</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {autoKuDiffs.map(({ student, expectedAge, expectedKu }) => (
                            <tr key={student.id}>
                              <td className="py-2 px-3">
                                <p className="font-semibold text-slate-900">
                                  {student.nama}
                                </p>
                                <p className="text-[11px] font-mono text-slate-500">
                                  #{student.nomor_punggung} · {student.gender}
                                </p>
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                                {student.tahun_kelahiran} ({expectedAge} th)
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
