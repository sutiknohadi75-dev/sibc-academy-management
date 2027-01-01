import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  Minus,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DocumentType,
  NavigationIntent,
  Student,
  StudentDocument,
  UserRole,
} from '../types';
import { ACADEMIC_YEARS, AGE_GROUPS, DOCUMENT_TYPES } from '../types';
import { DEFAULT_ACADEMIC_YEAR, formatIndonesianDate } from '../utils/calculations';
import { getTodayWibIsoDate } from '../utils/wibTime';
import { AcademyLogo } from './AcademyLogo';

interface ArchivePageProps {
  students: Student[];
  documents: StudentDocument[];
  role: UserRole;
  onAddDocument: (doc: StudentDocument) => void;
  onDeleteDocument: (id: string) => void;
  onNavigate: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
  initialStudentId?: string;
  initialDocumentId?: string;
}

export const ArchivePage: React.FC<ArchivePageProps> = ({
  students,
  documents,
  role,
  onAddDocument,
  onDeleteDocument,
  onNavigate,
  onNotify,
  initialStudentId,
  initialDocumentId,
}) => {
  const [tab, setTab] = useState<'list' | 'checklist'>('list');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [kuFilter, setKuFilter] = useState<string>('ALL');
  const [kelasFilter, setKelasFilter] = useState<string>('ALL');
  const [previewDoc, setPreviewDoc] = useState<StudentDocument | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Upload form
  const [upStudentId, setUpStudentId] = useState(students[0]?.nomor_id || '');
  const [upType, setUpType] = useState<DocumentType>('Akta Kelahiran');
  const [upTitle, setUpTitle] = useState('');
  const [upYear, setUpYear] = useState(DEFAULT_ACADEMIC_YEAR);
  const [upDate, setUpDate] = useState(() => getTodayWibIsoDate());
  const [upNote, setUpNote] = useState('');
  const [upFileUrl, setUpFileUrl] = useState('');
  const [upFileName, setUpFileName] = useState('');

  const isAdmin = role === 'Admin' || role === 'Coach';

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.nomor_id, s));
    return map;
  }, [students]);

  useEffect(() => {
    if (initialStudentId) {
      const stu = studentMap.get(initialStudentId);
      setSearch(stu ? stu.nomor_id : initialStudentId);
      setTab('list');
    }
    if (initialDocumentId) {
      const found = documents.find((d) => d.id === initialDocumentId);
      if (found) setPreviewDoc(found);
    }
  }, [initialStudentId, initialDocumentId, studentMap, documents]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    activeStudents.forEach((s) => {
      if (s.kelas?.trim()) set.add(s.kelas.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeStudents]);

  // Checklist summary across active students
  const summary = useMemo(() => {
    const byStudent = new Map<string, Set<DocumentType>>();
    documents.forEach((d) => {
      const set = byStudent.get(d.nomor_id) || new Set<DocumentType>();
      set.add(d.jenis_dokumen);
      byStudent.set(d.nomor_id, set);
    });

    let completeCore = 0;
    const counts: Record<DocumentType, number> = {
      'Akta Kelahiran': 0,
      'Kartu Keluarga': 0,
      'Sertifikat Lomba': 0,
      'Raport Tahunan': 0,
    };

    activeStudents.forEach((s) => {
      const set = byStudent.get(s.nomor_id) || new Set<DocumentType>();
      DOCUMENT_TYPES.forEach((t) => {
        if (set.has(t)) counts[t] += 1;
      });
      if (
        set.has('Akta Kelahiran') &&
        set.has('Kartu Keluarga') &&
        set.has('Sertifikat Lomba')
      ) {
        completeCore += 1;
      }
    });

    const total = activeStudents.length;
    const pct = total > 0 ? Math.round((completeCore / total) * 100) : 0;
    return { total, completeCore, incompleteCore: total - completeCore, pct, counts, byStudent };
  }, [activeStudents, documents]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      const stu = studentMap.get(d.nomor_id);
      if (
        q &&
        !(
          d.judul_dokumen.toLowerCase().includes(q) ||
          d.nomor_id.toLowerCase().includes(q) ||
          d.jenis_dokumen.toLowerCase().includes(q) ||
          (stu &&
            (stu.nama.toLowerCase().includes(q) ||
              (stu.kelas || '').toLowerCase().includes(q) ||
              (stu.nama_jersey || '').toLowerCase().includes(q) ||
              stu.nomor_punggung.toLowerCase().includes(q)))
        )
      ) {
        return false;
      }
      if (typeFilter !== 'ALL' && d.jenis_dokumen !== typeFilter) return false;
      if (yearFilter !== 'ALL' && d.tahun_ajaran !== yearFilter) return false;
      if (kuFilter !== 'ALL' && stu?.kelompok !== kuFilter) return false;
      if (kelasFilter !== 'ALL' && (stu?.kelas || '') !== kelasFilter) return false;
      return true;
    });
  }, [documents, search, typeFilter, yearFilter, kuFilter, kelasFilter, studentMap]);

  const filteredChecklistStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (
        q &&
        !(
          s.nama.toLowerCase().includes(q) ||
          s.nomor_id.toLowerCase().includes(q) ||
          (s.kelas || '').toLowerCase().includes(q) ||
          (s.nama_jersey || '').toLowerCase().includes(q) ||
          s.nomor_punggung.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      if (kuFilter !== 'ALL' && s.kelompok !== kuFilter) return false;
      if (kelasFilter !== 'ALL' && (s.kelas || '') !== kelasFilter) return false;
      return true;
    });
  }, [activeStudents, search, kuFilter, kelasFilter]);

  const openUploadFor = (studentId?: string, docType?: DocumentType) => {
    setUpStudentId(studentId || activeStudents[0]?.nomor_id || '');
    setUpType(docType || 'Akta Kelahiran');
    setUpTitle('');
    setUpYear(DEFAULT_ACADEMIC_YEAR);
    setUpDate(getTodayWibIsoDate());
    setUpNote('');
    setUpFileUrl('');
    setUpFileName('');
    setUploadOpen(true);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpFileName(file.name);
    if (!upTitle) {
      setUpTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUpFileUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!upStudentId) return;
    const stu = studentMap.get(upStudentId);
    const title = upTitle.trim() || `${upType} — ${stu?.nama || upStudentId}`;
    const newDoc: StudentDocument = {
      id: `doc-${Date.now()}`,
      nomor_id: upStudentId,
      jenis_dokumen: upType,
      judul_dokumen: title,
      tahun_ajaran: upYear,
      tanggal_upload: upDate || getTodayWibIsoDate(),
      file_url: upFileUrl,
      keterangan: upNote.trim() || 'Diunggah melalui portal administrasi SGBA (Semen Gresik Basketball Academy).',
    };
    onAddDocument(newDoc);
    onNotify(`Dokumen "${title}" berhasil diunggah.`, 'success');
    setUploadOpen(false);
  };

  const previewStudent = previewDoc ? studentMap.get(previewDoc.nomor_id) : undefined;

  return (
    <div className="space-y-5">
      {/* Checklist Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm sm:col-span-2 xl:col-span-1">
          <p className="text-xs font-semibold text-slate-500">Kelengkapan Inti (A/K/S)</p>
          <p className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {summary.pct}%
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#C8232C] rounded-full"
              style={{ width: `${summary.pct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
            {summary.completeCore} lengkap · {summary.incompleteCore} belum lengkap
          </p>
        </div>

        {DOCUMENT_TYPES.map((type) => {
          const count = summary.counts[type];
          const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
          return (
            <div
              key={type}
              className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between"
            >
              <p className="text-xs font-semibold text-slate-500 truncate">{type}</p>
              <div className="mt-2 flex items-baseline justify-between">
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  {count}
                  <span className="text-xs font-normal text-slate-400">
                    /{summary.total}
                  </span>
                </p>
                <span className="text-xs font-semibold text-slate-600 tabular-nums">
                  {pct}%
                </span>
              </div>
              <div className="mt-2 h-1 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-slate-800 rounded-full"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters & Controls */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setTab('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'list'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Dokumen ({filteredDocs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('checklist')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'checklist'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Checklist per Siswa
            </button>
          </div>

          <button
            type="button"
            onClick={() => openUploadFor()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Dokumen Baru
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari siswa, No Induk, kelas, judul..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Jenis Dokumen</option>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Tahun Ajaran</option>
            {ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={kelasFilter}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Kelas</option>
            {availableClasses.map((kls) => (
              <option key={kls} value={kls}>
                {kls}
              </option>
            ))}
          </select>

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
        </div>
      </div>

      {/* Content */}
      {tab === 'list' ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-4">DOKUMEN</th>
                  <th className="py-3 px-4">SISWA & KU</th>
                  <th className="py-3 px-4">JENIS</th>
                  <th className="py-3 px-4">TAHUN / UNGGAH</th>
                  <th className="py-3 px-4 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-500">
                      Tidak ada dokumen yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((doc) => {
                    const stu = studentMap.get(doc.nomor_id);
                    const isRaport = doc.jenis_dokumen === 'Raport Tahunan';
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-start gap-2.5">
                            <FileText className="w-4 h-4 text-[#C8232C] shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {doc.judul_dokumen}
                              </p>
                              <p className="text-xs text-slate-500 line-clamp-1">
                                {doc.keterangan}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <p className="font-semibold text-slate-900">
                            {stu?.nama || doc.nomor_id}
                          </p>
                          <p className="text-slate-500 font-mono">
                            {doc.nomor_id} · {stu?.kelompok || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                          {doc.jenis_dokumen}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {doc.tahun_ajaran} · {formatIndonesianDate(doc.tanggal_upload)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {isRaport && (
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({
                                    page: 'report-card',
                                    studentNomorId: doc.nomor_id,
                                    tahunAjaran: doc.tahun_ajaran,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-[#C8232C] hover:bg-red-100 text-xs font-semibold transition-colors"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                Buka Raport Siswa
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Preview
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteDocument(doc.id);
                                  onNotify('Dokumen berhasil dihapus.', 'success');
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                                title="Hapus Dokumen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-4">SISWA</th>
                  <th className="py-3 px-4">KU</th>
                  <th className="py-3 px-4 text-center">AKTA</th>
                  <th className="py-3 px-4 text-center">KK</th>
                  <th className="py-3 px-4 text-center">SERTIFIKAT</th>
                  <th className="py-3 px-4 text-center">RAPORT</th>
                  <th className="py-3 px-4 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredChecklistStudents.map((stu) => {
                  const set = summary.byStudent.get(stu.nomor_id) || new Set<DocumentType>();
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{stu.nama}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {stu.nomor_id}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {stu.kelompok}
                      </td>
                      {DOCUMENT_TYPES.map((t) => (
                        <td key={t} className="py-2.5 px-4 text-center">
                          {set.has(t) ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 inline-block" />
                          ) : (
                            <Minus className="w-4 h-4 text-slate-300 inline-block" />
                          )}
                        </td>
                      ))}
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openUploadFor(stu.nomor_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Plus className="w-3 h-3" />
                          Upload
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="min-w-0 pr-3">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {previewDoc.judul_dokumen}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewDoc.jenis_dokumen} · {previewDoc.tahun_ajaran} ·{' '}
                  {formatIndonesianDate(previewDoc.tanggal_upload)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 bg-slate-50">
              {previewDoc.file_url && previewDoc.file_url.startsWith('data:image') ? (
                <img
                  src={previewDoc.file_url}
                  alt={previewDoc.judul_dokumen}
                  className="w-full max-h-96 object-contain rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-4">
                  <div className="flex justify-center">
                    <AcademyLogo size="lg" variant="shield" />
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-widest text-[#C8232C]">
                      ARSIP DIGITAL TERVERIFIKASI
                    </p>
                    <h4 className="text-lg font-extrabold text-slate-900 mt-1">
                      {previewDoc.jenis_dokumen}
                    </h4>
                    <p className="text-sm font-semibold text-slate-700 mt-1">
                      {previewStudent?.nama || previewDoc.nomor_id}
                    </p>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">
                      ID {previewDoc.nomor_id} · {previewStudent?.kelompok || '-'}
                    </p>
                  </div>
                  <p className="text-xs text-slate-600 max-w-md mx-auto pt-3 border-t border-slate-100">
                    {previewDoc.keterangan}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200">
              {previewDoc.jenis_dokumen === 'Raport Tahunan' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = previewDoc;
                    setPreviewDoc(null);
                    onNavigate({
                      page: 'report-card',
                      studentNomorId: target.nomor_id,
                      tahunAjaran: target.tahun_ajaran,
                    });
                  }}
                  className="px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold"
                >
                  Buka Raport Siswa
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setUploadOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Upload Dokumen Baru
              </h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Pilih Siswa
                </label>
                <select
                  value={upStudentId}
                  onChange={(e) => setUpStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  required
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.nomor_id}>
                      {s.nama} — {s.nomor_id} ({s.kelompok})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Jenis Dokumen
                  </label>
                  <select
                    value={upType}
                    onChange={(e) => setUpType(e.target.value as DocumentType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    {DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tahun Ajaran
                  </label>
                  <select
                    value={upYear}
                    onChange={(e) => setUpYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    {ACADEMIC_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Judul Dokumen
                  </label>
                  <input
                    type="text"
                    value={upTitle}
                    onChange={(e) => setUpTitle(e.target.value)}
                    placeholder="Contoh: Piagam Juara 1 Kejurkab"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tanggal Upload
                  </label>
                  <input
                    type="date"
                    value={upDate}
                    onChange={(e) => setUpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Lampiran Berkas (Gambar / PDF)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFilePick}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
                />
                {upFileName && (
                  <p className="text-[11px] text-emerald-700 mt-1">
                    Terpilih: {upFileName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Keterangan
                </label>
                <textarea
                  rows={2}
                  value={upNote}
                  onChange={(e) => setUpNote(e.target.value)}
                  placeholder="Catatan verifikasi atau nomor dokumen..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22]"
                >
                  Simpan Dokumen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
