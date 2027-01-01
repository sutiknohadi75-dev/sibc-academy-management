import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  LogOut,
  ScanBarcode,
  Send,
  Trash2,
} from 'lucide-react';
import type { AttendanceLog, Student, StudentPhotoMap, UserRole } from '../types';
import { getStudentInitials, matchStudentByCode } from '../utils/calculations';
import { playScanBeep, unlockScannerAudio } from '../utils/sound';
import { getCurrentWibTime, getTodayWibIsoDate } from '../utils/wibTime';
import { CameraBarcodeScanner } from './CameraBarcodeScanner';

interface PermitAttendancePageProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  logs: AttendanceLog[];
  role: UserRole;
  recorderName: string;
  onAddLog: (log: AttendanceLog) => void;
  onDeleteLog: (id: string) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

const PERMIT_REASONS = [
  'Sakit',
  'Acara Keluarga',
  'Kegiatan Sekolah / Ujian',
  'Cedera Ringan / Pemulihan',
  'Perjalanan Luar Kota',
  'Lainnya',
] as const;

export const PermitAttendancePage: React.FC<PermitAttendancePageProps> = ({
  students,
  studentPhotos,
  logs,
  role,
  recorderName,
  onAddLog,
  onDeleteLog,
  onNotify,
}) => {
  const [lookupInput, setLookupInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [lookupError, setLookupError] = useState('');

  const [permitDate, setPermitDate] = useState<string>(() => getTodayWibIsoDate());
  const [reason, setReason] = useState<string>(PERMIT_REASONS[0]);
  const [note, setNote] = useState<string>('');
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const isStaff = role === 'Admin' || role === 'Coach';

  const lookupStudent = useCallback(
    (raw: string, fromCamera = false) => {
      const qrMatch = raw.match(/(?:SGBA|SIBC):([^|\s]+)/i);
      const code = (qrMatch ? qrMatch[1] : raw).trim();
      if (!code) {
        setLookupError('Masukkan No Induk / No Jersey atau pindai kartu siswa.');
        return;
      }

      const matched = matchStudentByCode(students, code);

      if (!matched) {
        if (fromCamera) playScanBeep('error');
        setLookupError(`No Induk / No Jersey "${code}" tidak ditemukan di database siswa SGBA.`);
        return;
      }

      if (matched.status_aktif !== 'Aktif') {
        if (fromCamera) playScanBeep('error');
        setSelectedStudent(null);
        setLookupError(
          `Siswa ${matched.nama} (${matched.nomor_id}) berstatus Tidak Aktif. Hubungi Admin untuk mengaktifkan kembali.`
        );
        return;
      }

      playScanBeep('success');
      setSelectedStudent(matched);
      setLookupInput(matched.nomor_id);
      setLookupError('');
      setSubmittedNotice(null);
      setCameraOpen(false);
    },
    [students]
  );

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockScannerAudio();
    lookupStudent(lookupInput, false);
  };

  const handleSubmitPermit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;

    if (selectedStudent.status_aktif !== 'Aktif') {
      onNotify(
        `Siswa ${selectedStudent.nama} berstatus Tidak Aktif dan tidak dapat mengajukan izin.`,
        'error'
      );
      return;
    }

    const duplicate = logs.find(
      (l) => l.nomor_id === selectedStudent.nomor_id && l.tanggal === permitDate
    );
    if (duplicate) {
      onNotify(
        `${selectedStudent.nama} sudah memiliki catatan absensi (${duplicate.status}) pada ${permitDate}.`,
        'error'
      );
      return;
    }

    const now = new Date();
    const waktuWib = getCurrentWibTime(now);
    const newLog: AttendanceLog = {
      id: `izin-${selectedStudent.nomor_id}-${now.getTime()}`,
      tanggal: permitDate,
      waktu_wib: waktuWib,
      nomor_id: selectedStudent.nomor_id,
      nama_siswa: selectedStudent.nama,
      kelompok: selectedStudent.kelompok,
      status: 'Izin',
      alasan_izin: reason,
      catatan_izin: note.trim() || undefined,
      pencatat: role === 'Umum' ? 'Absensi Izin Mandiri' : `${recorderName} (Izin)`,
      created_at: now.toISOString(),
    };

    onAddLog(newLog);
    playScanBeep('success');
    const msg = `Izin atas nama ${selectedStudent.nama} (${permitDate} · ${reason}) berhasil tercatat dan otomatis terintegrasi ke Raport Siswa.`;
    setSubmittedNotice(msg);
    setNote('');
    onNotify(msg, 'success');
  };

  const studentPermitLogs = useMemo(() => {
    if (!selectedStudent) return [];
    return logs
      .filter((l) => l.nomor_id === selectedStudent.nomor_id && l.status === 'Izin')
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [logs, selectedStudent]);

  const allPermitLogs = useMemo(
    () =>
      logs
        .filter((l) => l.status === 'Izin')
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [logs]
  );

  return (
    <div className="space-y-5">
      {/* Verification & Permit Form Card */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#142157]">
              Formulir Absensi Izin Siswa
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Akses umum untuk mengajukan izin latihan menggunakan Nomor ID atau Scan Kamera
              barcode — otomatis terintegrasi ke Raport Siswa.
            </p>
          </div>
          {selectedStudent && (
            <button
              type="button"
              onClick={() => {
                setSelectedStudent(null);
                setLookupInput('');
                setSubmittedNotice(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              Ganti Siswa
            </button>
          )}
        </div>

        {/* Lookup Bar */}
        {!selectedStudent ? (
          <div className="space-y-4">
            <form
              onSubmit={handleLookupSubmit}
              className="flex flex-col sm:flex-row items-stretch gap-2.5"
            >
              <div className="relative flex-1">
                <ScanBarcode className="w-5 h-5 text-[#C8232C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => {
                    setLookupInput(e.target.value);
                    if (lookupError) setLookupError('');
                  }}
                  placeholder="Ketik No Induk Siswa (contoh: 090000101) atau No Jersey..."
                  className="w-full pl-11 pr-3 py-3 rounded-xl border-2 border-slate-200 focus:border-[#C8232C] font-mono text-sm text-slate-900 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-bold transition-colors whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4" />
                Cari Siswa
              </button>
              <button
                type="button"
                onClick={() => {
                  unlockScannerAudio();
                  setCameraOpen((prev) => !prev);
                }}
                className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-colors whitespace-nowrap ${
                  cameraOpen
                    ? 'bg-slate-900 text-white'
                    : 'bg-[#142157] hover:bg-[#1E327D] text-white'
                }`}
              >
                {cameraOpen ? (
                  <>
                    <CameraOff className="w-4 h-4 text-red-400" />
                    Tutup Kamera
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4 text-[#FCA5A5]" />
                    Scan Kamera
                  </>
                )}
              </button>
            </form>

            {cameraOpen && (
              <div className="max-w-xl mx-auto">
                <CameraBarcodeScanner
                  active={cameraOpen}
                  cooldownMs={1800}
                  onDetected={(text) => lookupStudent(text, true)}
                  onClose={() => setCameraOpen(false)}
                  helperText="Arahkan kamera ke Barcode pada kartu anggota SGBA siswa"
                />
              </div>
            )}

            {lookupError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{lookupError}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Verified Student Card */}
            <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-[#F5F7FC] border border-[#142157]/15">
              {studentPhotos[selectedStudent.nomor_id] ? (
                <img
                  src={studentPhotos[selectedStudent.nomor_id]}
                  alt={selectedStudent.nama}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-xl object-cover border-2 border-white shadow-sm shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#142157] to-[#C8232C] text-white font-extrabold text-lg flex items-center justify-center shadow-sm shrink-0">
                  {getStudentInitials(selectedStudent.nama)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-[#142157]">
                    {selectedStudent.nama}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#C8232C] bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                    #{selectedStudent.nomor_punggung}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  ID: <span className="font-mono font-semibold">{selectedStudent.nomor_id}</span>{' '}
                  · {selectedStudent.kelompok}
                  {selectedStudent.posisi ? ` · ${selectedStudent.posisi}` : ''}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[11px] font-semibold text-slate-500 block">
                  Total Izin Tercatat
                </span>
                <span className="text-lg font-extrabold text-sky-700 tabular-nums">
                  {studentPermitLogs.length} Kali
                </span>
              </div>
            </div>

            {/* Permit Submission Form */}
            <form onSubmit={handleSubmitPermit} className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Tanggal Latihan (Izin)
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#C8232C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={permitDate}
                    onChange={(e) => setPermitDate(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Alasan Tidak Hadir
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
                >
                  {PERMIT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Keterangan Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Demam ringan / surat dokter"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500">
                  Data izin akan otomatis muncul pada riwayat kehadiran & kolom{' '}
                  <strong className="text-slate-700">Absensi Izin</strong> di Raport Siswa.
                </p>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-bold shadow-sm transition-colors"
                >
                  <Send className="w-4 h-4" />
                  Simpan Absensi Izin
                </button>
              </div>
            </form>

            {submittedNotice && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submittedNotice}</span>
              </div>
            )}

            {/* Personal Permit History */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#142157]" />
                Riwayat Izin — {selectedStudent.nama}
              </h4>
              {studentPermitLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  Belum ada catatan izin untuk siswa ini.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {studentPermitLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-white text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-[#142157]">
                          {log.tanggal}{' '}
                          <span className="font-mono font-normal text-slate-500">
                            ({log.waktu_wib})
                          </span>
                        </p>
                        <p className="text-slate-700">
                          <span className="font-semibold text-sky-700">
                            {log.alasan_izin || 'Izin'}
                          </span>
                          {log.catatan_izin ? ` — ${log.catatan_izin}` : ''}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-700 font-bold text-[11px]">
                        Tercatat di Raport
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Staff Overview of All Permit Logs */}
      {isStaff && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#142157]">
                Rekap Seluruh Pengajuan Absensi Izin (Admin / Coach)
              </h3>
              <p className="text-xs text-slate-500">
                Daftar seluruh siswa yang mengajukan izin latihan pada sistem SGBA
              </p>
            </div>
            <span className="text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-lg tabular-nums">
              {allPermitLogs.length} Izin
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-4">TANGGAL / WAKTU</th>
                  <th className="py-3 px-4">SISWA & ID</th>
                  <th className="py-3 px-4">KU</th>
                  <th className="py-3 px-4">ALASAN & CATATAN</th>
                  <th className="py-3 px-4">SUMBER</th>
                  <th className="py-3 px-4 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {allPermitLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 text-xs">
                      Belum ada pengajuan absensi izin siswa.
                    </td>
                  </tr>
                ) : (
                  allPermitLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                        <span className="font-bold text-slate-900 block">{log.tanggal}</span>
                        <span className="text-slate-500">{log.waktu_wib}</span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{log.nama_siswa}</p>
                        <p className="text-[11px] font-mono text-slate-500">{log.nomor_id}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {log.kelompok}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-bold text-sky-700 block">
                          {log.alasan_izin || 'Izin'}
                        </span>
                        {log.catatan_izin && (
                          <span className="text-slate-600">{log.catatan_izin}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {log.pencatat}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteLog(log.id);
                            onNotify(`Catatan izin ${log.nama_siswa} dihapus.`, 'success');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
