import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Database,
  Download,
  FileCheck2,
  History,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  DispensationAthlete,
  DispensationLetter,
  DispensationStoreState,
  Student,
} from '../types';
import { getCurrentYearWib, getTodayWibIsoDate } from '../utils/wibTime';
import { getEffectiveKuInfo } from '../utils/calculations';
import {
  buildDispensationNumber,
  DISPENSATION_BASE_SEQ,
  DISPENSATION_BRIDGE_TEXT,
  DISPENSATION_CLOSING_TEXT,
  DISPENSATION_OPENING_TEXT,
  DISPENSATION_SIGNER_NAME,
  DISPENSATION_SIGNER_TITLE,
  downloadDispensationPdf,
  formatHariTanggalLine,
  formatIndonesianLetterDate,
  SGBC_KOP_LOGO_PATH,
  SGBC_SIGNATURE_PATH,
  SGBC_STAMP_PATH,
} from '../utils/dispensationExport';

interface DispensationPageProps {
  students: Student[];
  store: DispensationStoreState;
  actorName: string;
  onSaveLetter: (letter: DispensationLetter, isNew: boolean) => void;
  onDeleteLetter: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const DEFAULT_FORM = {
  kepada_yth: 'Kepala SMP Katholik Ronggolawe Tuban',
  hari: 'Sabtu – Senin',
  tanggal: '31 Oktober – 2 November 2026',
  waktu: '09.00 – 21.00 WIB',
  tempat: 'GOR Lionheart Tulungagung Jawa Timur',
};

export const DispensationPage: React.FC<DispensationPageProps> = ({
  students,
  store,
  actorName,
  onSaveLetter,
  onDeleteLetter,
  onNotify,
}) => {
  const currentYear = getCurrentYearWib();
  const todayIso = getTodayWibIsoDate();

  const [activeTab, setActiveTab] = useState<'editor' | 'history'>('editor');
  const [editingLetterId, setEditingLetterId] = useState<string | null>(null);

  // ONLY the 6 user-requested editable fields:
  // Kepada Yth., Hari, Tanggal, Waktu, Tempat, Lampiran Atlit
  const [kepadaYth, setKepadaYth] = useState<string>(DEFAULT_FORM.kepada_yth);
  const [hari, setHari] = useState<string>(DEFAULT_FORM.hari);
  const [tanggal, setTanggal] = useState<string>(DEFAULT_FORM.tanggal);
  const [waktu, setWaktu] = useState<string>(DEFAULT_FORM.waktu);
  const [tempat, setTempat] = useState<string>(DEFAULT_FORM.tempat);
  const [athletes, setAthletes] = useState<DispensationAthlete[]>([]);

  // Athlete picker mode: Database Siswa vs Input Manual Ketik
  const [athleteInputMode, setAthleteInputMode] = useState<'database' | 'manual'>(
    'database'
  );
  const [studentQuery, setStudentQuery] = useState('');
  const [dbSekolah, setDbSekolah] = useState('');
  const [dbKelas, setDbKelas] = useState('');

  // Manual athlete inputs
  const [manualNama, setManualNama] = useState('');
  const [manualSekolah, setManualSekolah] = useState('');
  const [manualKelas, setManualKelas] = useState('');

  const [exportingPdf, setExportingPdf] = useState(false);

  const editingLetter = useMemo(
    () =>
      editingLetterId
        ? store.letters.find((l) => l.id === editingLetterId) || null
        : null,
    [editingLetterId, store.letters]
  );

  // Auto-generated letter number for new drafts:
  // Base 151/SGBC/X/2026 -> next seq = Math.max(151, lastSeq) + 1, Roman = X (2026), XI (2027), ...
  const nextSeq = Math.max(DISPENSATION_BASE_SEQ, store.lastSeq || DISPENSATION_BASE_SEQ) + 1;
  const autoNumberInfo = useMemo(
    () => buildDispensationNumber(nextSeq, currentYear),
    [nextSeq, currentYear]
  );

  const activeLetter: DispensationLetter = useMemo(() => {
    if (editingLetter) {
      return {
        ...editingLetter,
        kepada_yth: kepadaYth,
        hari,
        tanggal,
        waktu,
        tempat,
        athletes,
      };
    }
    return {
      id: 'draft-preview',
      nomor_urut: autoNumberInfo.nomor_urut,
      kode_romawi: autoNumberInfo.kode_romawi,
      tahun: autoNumberInfo.tahun,
      nomor_surat: autoNumberInfo.nomor_surat,
      kepada_yth: kepadaYth,
      hari,
      tanggal,
      waktu,
      tempat,
      tanggal_surat_iso: todayIso,
      athletes,
      created_at: new Date().toISOString(),
      created_by: actorName,
    };
  }, [
    editingLetter,
    autoNumberInfo,
    kepadaYth,
    hari,
    tanggal,
    waktu,
    tempat,
    todayIso,
    athletes,
    actorName,
  ]);

  const addedStudentIds = useMemo(
    () =>
      new Set(
        athletes
          .map((a) => a.student_nomor_id)
          .filter((id): id is string => Boolean(id))
      ),
    [athletes]
  );

  const filteredStudents = useMemo(() => {
    const activeOnly = students.filter((s) => s.status_aktif === 'Aktif');
    const q = studentQuery.trim().toLowerCase();
    const list = !q
      ? activeOnly
      : activeOnly.filter((s) => {
          const ku = getEffectiveKuInfo(s).effectiveKu.toLowerCase();
          return (
            s.nama.toLowerCase().includes(q) ||
            s.nomor_id.toLowerCase().includes(q) ||
            (s.kelas || '').toLowerCase().includes(q) ||
            s.kelompok.toLowerCase().includes(q) ||
            ku.includes(q)
          );
        });
    return list.slice(0, 24);
  }, [students, studentQuery]);

  const handleAddStudentFromDb = (student: Student) => {
    const nextItem: DispensationAthlete = {
      id: `ath-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      source: 'database',
      student_nomor_id: student.nomor_id,
      nama: student.nama,
      sekolah: dbSekolah.trim(),
      kelas: dbKelas.trim(),
    };
    setAthletes((prev) => [...prev, nextItem]);
    onNotify(`${student.nama} ditambahkan ke lampiran atlit.`, 'success');
  };

  const handleAddManualAthlete = (e: React.FormEvent) => {
    e.preventDefault();
    const namaClean = manualNama.trim();
    if (!namaClean) {
      onNotify('Nama atlit wajib diisi.', 'error');
      return;
    }
    const nextItem: DispensationAthlete = {
      id: `ath-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      source: 'manual',
      nama: namaClean,
      sekolah: manualSekolah.trim(),
      kelas: manualKelas.trim(),
    };
    setAthletes((prev) => [...prev, nextItem]);
    setManualNama('');
    setManualKelas('');
    onNotify(`${namaClean} ditambahkan ke lampiran atlit.`, 'success');
  };

  const handleUpdateAthleteField = (
    id: string,
    field: 'nama' | 'sekolah' | 'kelas',
    value: string
  ) => {
    setAthletes((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleMoveAthlete = (index: number, delta: -1 | 1) => {
    setAthletes((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleRemoveAthlete = (id: string) => {
    setAthletes((prev) => prev.filter((item) => item.id !== id));
  };

  const handleStartNewDraft = () => {
    setEditingLetterId(null);
    setKepadaYth(DEFAULT_FORM.kepada_yth);
    setHari(DEFAULT_FORM.hari);
    setTanggal(DEFAULT_FORM.tanggal);
    setWaktu(DEFAULT_FORM.waktu);
    setTempat(DEFAULT_FORM.tempat);
    setAthletes([]);
    setActiveTab('editor');
  };

  const handleLoadFromHistory = (letter: DispensationLetter) => {
    setEditingLetterId(letter.id);
    setKepadaYth(letter.kepada_yth);
    setHari(letter.hari);
    setTanggal(letter.tanggal);
    setWaktu(letter.waktu);
    setTempat(letter.tempat);
    setAthletes(letter.athletes.map((a) => ({ ...a })));
    setActiveTab('editor');
  };

  const handleSave = () => {
    if (!kepadaYth.trim()) {
      onNotify('Kolom Kepada Yth. wajib diisi.', 'error');
      return;
    }
    if (athletes.length === 0) {
      onNotify('Tambahkan minimal 1 atlit pada lampiran surat.', 'error');
      return;
    }

    if (editingLetter) {
      const updated: DispensationLetter = {
        ...editingLetter,
        kepada_yth: kepadaYth.trim(),
        hari: hari.trim(),
        tanggal: tanggal.trim(),
        waktu: waktu.trim(),
        tempat: tempat.trim(),
        athletes: athletes.map((a) => ({
          ...a,
          nama: a.nama.trim(),
          sekolah: a.sekolah.trim(),
          kelas: a.kelas.trim(),
        })),
      };
      onSaveLetter(updated, false);
      onNotify(`Surat ${updated.nomor_surat} berhasil diperbarui.`, 'success');
      return;
    }

    const created: DispensationLetter = {
      id: `disp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nomor_urut: autoNumberInfo.nomor_urut,
      kode_romawi: autoNumberInfo.kode_romawi,
      tahun: autoNumberInfo.tahun,
      nomor_surat: autoNumberInfo.nomor_surat,
      kepada_yth: kepadaYth.trim(),
      hari: hari.trim(),
      tanggal: tanggal.trim(),
      waktu: waktu.trim(),
      tempat: tempat.trim(),
      tanggal_surat_iso: todayIso,
      athletes: athletes.map((a) => ({
        ...a,
        nama: a.nama.trim(),
        sekolah: a.sekolah.trim(),
        kelas: a.kelas.trim(),
      })),
      created_at: new Date().toISOString(),
      created_by: actorName,
    };
    onSaveLetter(created, true);
    setEditingLetterId(created.id);
    onNotify(
      `Surat ${created.nomor_surat} berhasil diterbitkan & disimpan ke riwayat.`,
      'success'
    );
  };

  const handleDownloadPdf = async (letterToExport: DispensationLetter) => {
    try {
      setExportingPdf(true);
      const filename = await downloadDispensationPdf(letterToExport);
      onNotify(`PDF ${filename} berhasil diunduh.`, 'success');
    } catch (err) {
      console.error('Gagal mengunduh PDF dispensasi:', err);
      onNotify('Gagal mengekspor PDF Permohonan Dispensasi.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const hariTanggalCombined = formatHariTanggalLine(
    activeLetter.hari,
    activeLetter.tanggal
  );
  const formattedSignatureDate = formatIndonesianLetterDate(
    activeLetter.tanggal_surat_iso
  );

  return (
    <div className="space-y-5">
      {/* Top Action & Mode Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Tab Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'editor'
                  ? 'bg-[#142157] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              Buat Surat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'history'
                  ? 'bg-[#142157] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Riwayat Surat ({store.letters.length})
            </button>
          </div>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          {/* Live Auto-Generated Letter Number Summary */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">
              {editingLetter ? 'Nomor Tersimpan:' : 'Nomor Otomatis:'}
            </span>
            <span className="font-mono font-bold text-[#142157] tabular-nums bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
              {activeLetter.nomor_surat}
            </span>
            {editingLetter && (
              <button
                type="button"
                onClick={handleStartNewDraft}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Surat Baru ({autoNumberInfo.nomor_surat})
              </button>
            )}
          </div>
        </div>

        {/* Right Primary Actions */}
        {activeTab === 'editor' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors shadow-xs whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {editingLetter ? 'Simpan Perubahan' : 'Terbitkan & Simpan'}
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleDownloadPdf(activeLetter)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#142157] hover:bg-[#1E327D] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak A4
            </button>
          </div>
        )}
      </div>

      {/* HISTORY TAB */}
      {activeTab === 'history' ? (
        <div className="no-print bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#142157]">
                Arsip Nomor & Riwayat Surat Dispensasi
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Nomor surat berikutnya akan otomatis terbit sebagai{' '}
                <span className="font-mono font-semibold text-[#142157]">
                  {autoNumberInfo.nomor_surat}
                </span>{' '}
                (kode Romawi{' '}
                <span className="font-mono font-semibold">
                  {autoNumberInfo.kode_romawi}
                </span>{' '}
                mengikuti tahun {currentYear}).
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartNewDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Surat Baru
            </button>
          </div>

          {store.letters.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                Belum ada surat dispensasi yang diterbitkan.
              </p>
              <p className="text-xs text-slate-500">
                Nomor surat pertama yang akan diterbitkan otomatis adalah{' '}
                <span className="font-mono font-semibold text-[#142157]">
                  {autoNumberInfo.nomor_surat}
                </span>
                .
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Nomor Surat</th>
                    <th className="px-4 py-3">Kepada Yth.</th>
                    <th className="px-4 py-3">Hari, Tanggal</th>
                    <th className="px-4 py-3">Tempat</th>
                    <th className="px-4 py-3 text-center">Atlit</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {store.letters.map((letter) => (
                    <tr key={letter.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-[#142157] whitespace-nowrap tabular-nums">
                        {letter.nomor_surat}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 max-w-[220px] truncate">
                        {letter.kepada_yth}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatHariTanggalLine(letter.hari, letter.tanggal)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate">
                        {letter.tempat}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-700 tabular-nums">
                        {letter.athletes.length}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLoadFromHistory(letter)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold transition-colors"
                          >
                            Buka
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadPdf(letter)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#142157] hover:bg-[#1E327D] text-white font-semibold transition-colors"
                          >
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingLetterId === letter.id) {
                                handleStartNewDraft();
                              }
                              onDeleteLetter(letter.id);
                              onNotify(
                                `Surat ${letter.nomor_surat} dihapus dari riwayat.`,
                                'success'
                              );
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                            aria-label={`Hapus surat ${letter.nomor_surat}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* SPLIT WORKSPACE: LEFT FOCUSED EDITOR + RIGHT LIVE A4 PREVIEW */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT: FOCUSED NAVIGATION EDITOR (ONLY Kepada Yth, Hari, Tanggal, Waktu, Tempat, Lampiran Atlit) */}
          <div className="no-print xl:col-span-5 space-y-4">
            {/* Section 1: Data Surat yang Dapat Diubah */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-[#142157]">
                    Pengisian Data Dispensasi
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Kop surat, nomor otomatis, dan tanda tangan Ketua SGBC terisi otomatis.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartNewDraft}
                  title="Reset ke draft baru"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>

              <div className="space-y-3.5">
                {/* 1. Kepada Yth. */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kepada Yth.
                  </label>
                  <input
                    type="text"
                    value={kepadaYth}
                    onChange={(e) => setKepadaYth(e.target.value)}
                    placeholder="Contoh: Kepala SMP Katholik Ronggolawe Tuban"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157] focus:ring-2 focus:ring-[#142157]/10"
                  />
                </div>

                {/* 2. Hari & 3. Tanggal */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Hari
                    </label>
                    <input
                      type="text"
                      value={hari}
                      onChange={(e) => setHari(e.target.value)}
                      placeholder="Contoh: Sabtu – Senin"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157] focus:ring-2 focus:ring-[#142157]/10"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tanggal
                    </label>
                    <input
                      type="text"
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      placeholder="Contoh: 31 Oktober – 2 November 2026"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157] focus:ring-2 focus:ring-[#142157]/10"
                    />
                  </div>
                </div>

                {/* 4. Waktu */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Waktu
                  </label>
                  <input
                    type="text"
                    value={waktu}
                    onChange={(e) => setWaktu(e.target.value)}
                    placeholder="Contoh: 09.00 – 21.00 WIB"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157] focus:ring-2 focus:ring-[#142157]/10"
                  />
                </div>

                {/* 5. Tempat */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tempat
                  </label>
                  <input
                    type="text"
                    value={tempat}
                    onChange={(e) => setTempat(e.target.value)}
                    placeholder="Contoh: GOR Lionheart Tulungagung Jawa Timur"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157] focus:ring-2 focus:ring-[#142157]/10"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Lampiran Atlit (Database Siswa & Input Manual Ketik) */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#142157]">
                    Lampiran Atlit ({athletes.length})
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Pilih dari Database Siswa atau ketik manual.
                  </p>
                </div>

                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setAthleteInputMode('database')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      athleteInputMode === 'database'
                        ? 'bg-[#142157] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Database className="w-3 h-3" />
                    Database Siswa
                  </button>
                  <button
                    type="button"
                    onClick={() => setAthleteInputMode('manual')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      athleteInputMode === 'manual'
                        ? 'bg-[#142157] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PenLine className="w-3 h-3" />
                    Manual Ketik
                  </button>
                </div>
              </div>

              {athleteInputMode === 'database' ? (
                <div className="space-y-3">
                  {/* Optional default Sekolah & Kelas for quick batch selection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={dbSekolah}
                      onChange={(e) => setDbSekolah(e.target.value)}
                      placeholder="Sekolah (opsional, bisa diedit nanti)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157]"
                    />
                    <input
                      type="text"
                      value={dbKelas}
                      onChange={(e) => setDbKelas(e.target.value)}
                      placeholder="Kelas sekolah (misal: 9E, 8B)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157]"
                    />
                  </div>

                  {/* Search in 294-student database */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={studentQuery}
                      onChange={(e) => setStudentQuery(e.target.value)}
                      placeholder={`Cari dari ${students.length} siswa (nama, No Induk, KU, kelas)...`}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157]"
                    />
                  </div>

                  {/* Clickable Student List */}
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-52 overflow-y-auto">
                    {filteredStudents.length === 0 ? (
                      <div className="px-3 py-5 text-center text-xs text-slate-400">
                        Siswa tidak ditemukan. Gunakan tab Manual Ketik untuk input langsung.
                      </div>
                    ) : (
                      filteredStudents.map((stu) => {
                        const alreadyAdded = addedStudentIds.has(stu.nomor_id);
                        const kuLabel = getEffectiveKuInfo(stu).effectiveKu;
                        return (
                          <button
                            key={stu.id}
                            type="button"
                            onClick={() => handleAddStudentFromDb(stu)}
                            className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {stu.nama}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono truncate">
                                {stu.nomor_id} · {kuLabel}
                                {stu.kelas ? ` · ${stu.kelas}` : ''}
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${
                                alreadyAdded
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-[#142157]'
                              }`}
                            >
                              {alreadyAdded ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  Terpilih
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  Tambah
                                </>
                              )}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAddManualAthlete} className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Nama Atlit
                    </label>
                    <input
                      type="text"
                      value={manualNama}
                      onChange={(e) => setManualNama(e.target.value)}
                      placeholder="Ketik nama lengkap atlit"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Sekolah
                      </label>
                      <input
                        type="text"
                        value={manualSekolah}
                        onChange={(e) => setManualSekolah(e.target.value)}
                        placeholder="Contoh: SMPN 1 Tuban"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Kelas
                      </label>
                      <input
                        type="text"
                        value={manualKelas}
                        onChange={(e) => setManualKelas(e.target.value)}
                        placeholder="Contoh: 9E"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142157]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#142157] hover:bg-[#1E327D] text-white text-xs font-semibold transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Tambah ke Lampiran Atlit
                  </button>
                </form>
              )}

              {/* Current Attached Athletes List (Inline Editable) */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-700">
                    Daftar Atlit di Surat ({athletes.length})
                  </p>
                  {athletes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAthletes([])}
                      className="text-[11px] font-semibold text-red-600 hover:underline"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>

                {athletes.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    Belum ada atlit ditambahkan. Pilih dari Database Siswa atau ketik manual di atas.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                    {athletes.map((ath, idx) => (
                      <div
                        key={ath.id}
                        className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-[#142157] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={ath.nama}
                            onChange={(e) =>
                              handleUpdateAthleteField(ath.id, 'nama', e.target.value)
                            }
                            placeholder="Nama Atlit"
                            className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#142157]"
                          />
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveAthlete(idx, -1)}
                              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-white disabled:opacity-30"
                              aria-label="Geser ke atas"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === athletes.length - 1}
                              onClick={() => handleMoveAthlete(idx, 1)}
                              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-white disabled:opacity-30"
                              aria-label="Geser ke bawah"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveAthlete(ath.id)}
                              className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-white"
                              aria-label="Hapus atlit"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-12 gap-2 pl-7">
                          <input
                            type="text"
                            value={ath.sekolah}
                            onChange={(e) =>
                              handleUpdateAthleteField(
                                ath.id,
                                'sekolah',
                                e.target.value
                              )
                            }
                            placeholder="Sekolah (misal: SMPN 1 Tuban)"
                            className="col-span-8 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-[#142157]"
                          />
                          <input
                            type="text"
                            value={ath.kelas}
                            onChange={(e) =>
                              handleUpdateAthleteField(ath.id, 'kelas', e.target.value)
                            }
                            placeholder="Kelas"
                            className="col-span-4 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 text-center focus:outline-none focus:border-[#142157]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: OFFICIAL A4 PREVIEW MATCHING ATTACHED PDF */}
          <div className="xl:col-span-7">
            <div className="print-only-sheet bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {/* Official Letterhead (Kop Surat) */}
              <div className="pt-5 sm:pt-7 pb-3 px-4 sm:px-7">
                <div className="flex items-center gap-3 sm:gap-5">
                  <img
                    src={SGBC_KOP_LOGO_PATH}
                    alt="Logo SGBC"
                    className="w-20 sm:w-28 h-auto object-contain shrink-0"
                  />
                  <div className="flex-1 text-center text-black pr-2 sm:pr-6">
                    <h2 className="text-base sm:text-[22px] font-black tracking-tight leading-tight uppercase">
                      SEMEN GRESIK BASKETBALL CLUB
                    </h2>
                    <p className="text-xs sm:text-[14px] text-black mt-1.5 leading-snug">
                      Desa Sumber Arum, Kec. Kerek – Kab. Tuban
                    </p>
                    <p className="text-xs sm:text-[14px] text-black leading-snug">
                      Email :{' '}
                      <span className="text-[#1144AA] underline">
                        sibc1122007@gmail.com
                      </span>{' '}
                      <span className="underline ml-1">Telp : 085732036842</span>
                    </p>
                  </div>
                </div>
              </div>
              {/* Full-Width Thick Black Rule */}
              <div className="w-full h-[5px] bg-black" />

              {/* Letter Body */}
              <div className="px-6 sm:px-11 pt-6 pb-8 text-black text-[13px] sm:text-[14px] leading-relaxed">
                {/* No / Kepada Yth. / Hal */}
                <div className="space-y-2">
                  <div className="grid grid-cols-[92px_14px_1fr] items-baseline">
                    <span>No</span>
                    <span>:</span>
                    <span className="tabular-nums">{activeLetter.nomor_surat}</span>
                  </div>
                  <div className="grid grid-cols-[92px_14px_1fr] items-baseline">
                    <span>Kepada Yth.</span>
                    <span>:</span>
                    <span>{activeLetter.kepada_yth.trim() || '-'}</span>
                  </div>
                  <div className="grid grid-cols-[92px_14px_1fr] items-baseline">
                    <span>Hal</span>
                    <span>:</span>
                    <span className="font-bold underline">
                      Permohonan Dispensasi
                    </span>
                  </div>
                </div>

                {/* Opening Paragraph */}
                <p className="mt-6 text-justify">{DISPENSATION_OPENING_TEXT}</p>

                {/* Indented Event Schedule Details */}
                <div className="mt-3 pl-5 sm:pl-9 space-y-1.5">
                  <div className="grid grid-cols-[110px_18px_1fr] items-baseline">
                    <span>Hari, Tanggal</span>
                    <span>:</span>
                    <span>{hariTanggalCombined}</span>
                  </div>
                  <div className="grid grid-cols-[110px_18px_1fr] items-baseline">
                    <span>Waktu</span>
                    <span>:</span>
                    <span>{activeLetter.waktu.trim() || '-'}</span>
                  </div>
                  <div className="grid grid-cols-[110px_18px_1fr] items-baseline">
                    <span>Tempat</span>
                    <span>:</span>
                    <span>{activeLetter.tempat.trim() || '-'}</span>
                  </div>
                </div>

                {/* Bridge Paragraph */}
                <p className="mt-3.5 text-justify">{DISPENSATION_BRIDGE_TEXT}</p>

                {/* Lampiran Atlit Table */}
                <div className="mt-3 -mx-2 sm:-mx-4 overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-[12px] sm:text-[13.5px]">
                    <thead>
                      <tr className="bg-[#203764] text-white">
                        <th className="border border-black py-1.5 px-2 w-10 text-center font-bold">
                          NO
                        </th>
                        <th className="border border-black py-1.5 px-3 text-center font-bold">
                          NAMA ATLIT
                        </th>
                        <th className="border border-black py-1.5 px-3 text-center font-bold">
                          SEKOLAH
                        </th>
                        <th className="border border-black py-1.5 px-2 w-28 text-center font-bold">
                          KELAS
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeLetter.athletes.length === 0 ? (
                        <tr>
                          <td className="border border-black py-2 px-2 text-center font-bold">
                            1
                          </td>
                          <td className="border border-black py-2 px-3 text-slate-400 italic">
                            Belum ada atlit dipilih
                          </td>
                          <td className="border border-black py-2 px-3 text-center text-slate-400">
                            -
                          </td>
                          <td className="border border-black py-2 px-2 text-center text-slate-400">
                            -
                          </td>
                        </tr>
                      ) : (
                        activeLetter.athletes.map((ath, idx) => (
                          <tr key={ath.id}>
                            <td className="border border-black py-1.5 px-2 text-center font-bold tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="border border-black py-1.5 px-3 text-left">
                              {ath.nama.trim() || '-'}
                            </td>
                            <td className="border border-black py-1.5 px-3 text-center">
                              {ath.sekolah.trim() || '-'}
                            </td>
                            <td className="border border-black py-1.5 px-2 text-center">
                              {ath.kelas.trim() || '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Closing & Signature + Official Blue Stamp */}
                <div className="print-break-avoid mt-5">
                  <p>{DISPENSATION_CLOSING_TEXT}</p>

                  <div className="mt-4 flex justify-end">
                    <div className="w-60 text-center">
                      <p>Tuban, {formattedSignatureDate}</p>
                      <p className="mt-4 pr-7">{DISPENSATION_SIGNER_TITLE}</p>

                      {/* Layered Blue SGBC Stamp & Transparent Ink Signature */}
                      <div className="relative h-24 w-56 mx-auto my-0.5 select-none">
                        <img
                          src={SGBC_STAMP_PATH}
                          alt="Stempel SGBC"
                          className="absolute left-2 top-1 w-36 h-auto object-contain mix-blend-multiply pointer-events-none"
                        />
                        <img
                          src={SGBC_SIGNATURE_PATH}
                          alt="Tanda Tangan Ketua SGBC"
                          className="absolute right-3 -top-2 w-28 h-auto object-contain pointer-events-none"
                        />
                      </div>

                      <p className="font-bold underline tracking-tight">
                        {DISPENSATION_SIGNER_NAME}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
