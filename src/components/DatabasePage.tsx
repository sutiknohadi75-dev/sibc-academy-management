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
  Pencil,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Gender,
  NavigationIntent,
  Student,
  StudentDocument,
  StudentPhotoMap,
  StudentStatus,
  UserRole,
} from '../types';
import { AGE_GROUPS } from '../types';
import {
  computeAge,
  getNextAgeGroup,
  getStudentInitials,
  isReadyForPromotion,
  NEXT_YEAR,
} from '../utils/calculations';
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
  onNavigate: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

const EMPTY_FORM = {
  nomor_id: '',
  nomor_punggung: '',
  nama: '',
  tahun_kelahiran: 2012,
  gender: 'Putra' as Gender,
  kelompok: 'SIBA U12 PA',
  kelompok_awal: 'SIBA U12 PA',
  status_aktif: 'Aktif' as StudentStatus,
  catatan_data: '',
};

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
  onNavigate,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [kuFilter, setKuFilter] = useState('ALL');
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [onlyPromotion, setOnlyPromotion] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'barcode'>('table');

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formPhoto, setFormPhoto] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [barcodeStudent, setBarcodeStudent] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = role === 'Admin' || role === 'Coach';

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

  const openAddModal = () => {
    if (!isAdmin) {
      onNotify('Beralih ke mode Admin di sidebar untuk menambah siswa.', 'error');
      return;
    }
    const nextNum = String(students.length + 1).padStart(4, '0');
    setEditingStudent(null);
    setForm({
      ...EMPTY_FORM,
      nomor_id: `12${nextNum}01`,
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
      status_aktif: s.status_aktif,
      catatan_data: s.catatan_data || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students_Master');
    XLSX.writeFile(wb, `SIBC_Academy_Students.${format}`);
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
        const tahun = Number(row.tahun_kelahiran ?? row.TAHUN_KELAHIRAN ?? 2012) || 2012;
        const genderRaw = String(row.gender ?? row.GENDER ?? 'Putra').trim().toLowerCase();
        const gender: Gender =
          genderRaw.includes('putri') || genderRaw === 'pi' || genderRaw === 'p'
            ? 'Putri'
            : 'Putra';
        const statusRaw = String(row.status_aktif ?? 'Aktif').trim().toLowerCase();
        const status: StudentStatus = statusRaw.includes('draft')
          ? 'Draft/Placeholder'
          : 'Aktif';
        const kelompok = String(row.kelompok ?? 'SIBA U12 PA').trim();
        parsed.push({
          id: `stu-${nomorId}`,
          nomor_id: nomorId,
          nomor_punggung: String(row.nomor_punggung ?? '0000').trim().padStart(4, '0'),
          nama,
          tahun_kelahiran: tahun,
          umur: Number(row.umur) || computeAge(tahun),
          gender,
          kelompok,
          kelompok_awal: String(row.kelompok_awal ?? kelompok).trim(),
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
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Barcode ({filtered.length})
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
              onClick={openAddModal}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                isAdmin
                  ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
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
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <select
            value={kuFilter}
            onChange={(e) => setKuFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
          >
            <option value="ALL">Semua Gender</option>
            <option value="Putra">Putra</option>
            <option value="Putri">Putri</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                  <th className="py-3 px-4">KU / GENDER</th>
                  <th className="py-3 px-4">LAHIR / UMUR</th>
                  <th className="py-3 px-4">STATUS</th>
                  <th className="py-3 px-4 text-center">DOK (A/K/S)</th>
                  <th className="py-3 px-4 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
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
                              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#0F172A] to-[#EA580C] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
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
                          <span className="text-slate-500">{stu.gender}</span>
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap text-slate-700">
                          {stu.tahun_kelahiran} · {stu.umur} th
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
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#EA580C] transition-colors"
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
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#EA580C] transition-colors"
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
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#EA580C] transition-colors"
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
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[#EA580C] transition-colors print-break-avoid print:shadow-none print:rounded-lg"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-wider text-[#EA580C]">
                    SIBC ACADEMY · {stu.kelompok}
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
        onClose={() => setBarcodeStudent(null)}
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
                  <span className="w-14 h-14 rounded-full bg-gradient-to-br from-[#0F172A] to-[#EA580C] text-white text-base font-extrabold inline-flex items-center justify-center shadow-sm shrink-0">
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#EA580C] text-[11px] font-semibold text-slate-700 transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#EA580C]" />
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#EA580C]"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#EA580C]"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tahun Kelahiran / Umur ({computeAge(Number(form.tahun_kelahiran))} th){' '}
                    <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={2005}
                    max={2020}
                    value={form.tahun_kelahiran}
                    onChange={(e) =>
                      setForm({ ...form, tahun_kelahiran: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#EA580C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Gender
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) =>
                      setForm({ ...form, gender: e.target.value as Gender })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
                  >
                    <option value="Putra">Putra</option>
                    <option value="Putri">Putri</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kelompok Umur (KU)
                  </label>
                  <select
                    value={form.kelompok}
                    onChange={(e) => setForm({ ...form, kelompok: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                      setForm({ ...form, status_aktif: e.target.value as StudentStatus })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Draft/Placeholder">Draft/Placeholder</option>
                  </select>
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
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C]"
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
    </div>
  );
};
