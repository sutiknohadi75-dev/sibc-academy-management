import React, { useEffect, useRef, useState } from 'react';
import { Download, FileDown, ImageDown, Loader2, X } from 'lucide-react';
import type { Student } from '../types';
import {
  formatBirthDateDisplay,
  formatDynamicAge,
  getEffectiveKuInfo,
  getStudentInitials,
} from '../utils/calculations';
import {
  downloadStudentBarcodeSvg,
  downloadStudentIdCardPng,
} from '../utils/idCardExport';
import { downloadSingleStudentCardPdf } from '../utils/pdfExport';
import { AcademyLogo } from './AcademyLogo';
import { StudentBarcode } from './StudentBarcode';

interface StudentIdCardModalProps {
  student: Student | null;
  photoUrl?: string;
  onClose: () => void;
  onNotify?: (text: string, type: 'success' | 'error') => void;
}

export const StudentIdCardModal: React.FC<StudentIdCardModalProps> = ({
  student,
  photoUrl,
  onClose,
  onNotify,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [exportingCard, setExportingCard] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Scope Ctrl+P / browser print to ONLY this ID card while the modal is open
  useEffect(() => {
    if (!student) return;
    document.body.classList.add('sibc-print-id-card-active');
    return () => {
      document.body.classList.remove('sibc-print-id-card-active');
    };
  }, [student]);

  if (!student) return null;

  const handleDownloadBarcodeSvg = () => {
    const ok = downloadStudentBarcodeSvg(student, cardRef.current);
    if (ok) {
      onNotify?.(`Barcode SVG ${student.nama} berhasil diunduh.`, 'success');
    } else {
      onNotify?.('Gagal mengunduh Barcode SVG. Silakan coba lagi.', 'error');
    }
  };

  const handleDownloadCardPng = async () => {
    if (exportingCard) return;
    setExportingCard(true);
    try {
      const ok = await downloadStudentIdCardPng(student, cardRef.current, photoUrl);
      if (ok) {
        onNotify?.(`Kartu anggota ${student.nama} (PNG) berhasil diunduh.`, 'success');
      } else {
        onNotify?.('Gagal membuat file gambar kartu. Silakan coba lagi.', 'error');
      }
    } finally {
      setExportingCard(false);
    }
  };

  const handleDownloadCardPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const filename = await downloadSingleStudentCardPdf(student, photoUrl);
      onNotify?.(`Kartu anggota PDF ${student.nama} berhasil diunduh (${filename}).`, 'success');
    } catch {
      onNotify?.('Gagal membuat file PDF Kartu Siswa. Silakan coba Unduh Kartu PNG.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const initials = getStudentInitials(student.nama);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 no-print">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Kartu Anggota & Barcode Siswa
            </h3>
            <p className="text-xs text-slate-500">
              Siap pindai untuk absensi lapangan, izin, raport & iuran
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-slate-50">
          {/* Official ID Card */}
          <div
            ref={cardRef}
            className="sibc-id-card-printable rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm"
          >
            {/* Card Header */}
            <div className="bg-[#142157] px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div data-card-logo="true">
                  <AcademyLogo size="sm" variant="shield" />
                </div>
                <div>
                  <p className="text-sm font-extrabold tracking-wider text-white leading-tight">
                    SGBA
                  </p>
                  <p className="text-[10px] text-blue-200">
                    Semen Gresik Basketball Academy
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-[#FCA5A5] tabular-nums">
                #{student.nomor_punggung}
              </span>
            </div>

            {/* Crimson red accent stripe */}
            <div className="h-1 bg-[#C8232C]" />

            {/* Card Body */}
            <div className="p-5 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[11px] font-medium text-slate-400">Nama Atlet</p>
                    {student.status_aktif !== 'Aktif' && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                        Tidak Aktif
                      </span>
                    )}
                  </div>
                  <p className="text-base font-bold text-[#142157] leading-snug break-words">
                    {student.nama}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                  <div>
                    <p className="text-[10px] text-slate-400">No Induk</p>
                    <p className="font-mono font-semibold text-[#142157] tabular-nums">
                      {student.nomor_id}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Kelas / KU</p>
                    {(() => {
                      const kuInfo = getEffectiveKuInfo(student);
                      return (
                        <p className="font-semibold text-[#C8232C]">
                          {student.kelas ? `${student.kelas} · ` : ''}
                          {kuInfo.effectiveKu !== '-' ? kuInfo.effectiveKu : student.kelompok}
                        </p>
                      );
                    })()}
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">L/P · Jersey</p>
                    <p className="font-medium text-slate-700">
                      {student.gender === 'Putri' ? 'P' : 'L'}
                      {student.nama_jersey ? ` · ${student.nama_jersey}` : ''}
                      {student.size_jersey ? ` (${student.size_jersey})` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Lahir / Umur</p>
                    <p className="font-medium text-slate-700 tabular-nums">
                      {student.tanggal_lahir
                        ? formatBirthDateDisplay(student.tanggal_lahir)
                        : student.tahun_kelahiran > 1920
                          ? `Th. ${student.tahun_kelahiran}`
                          : 'Belum diatur'}{' '}
                      ·{' '}
                      {formatDynamicAge(
                        student.tanggal_lahir,
                        new Date(),
                        '-',
                        student.tahun_kelahiran
                      )}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] text-slate-400">Kelompok / Posisi</p>
                    <p className="font-semibold text-[#142157]">
                      {student.kelompok}
                      {student.posisi ? ` · ${student.posisi}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Student Photo (replaces square QR code) */}
              <div
                data-card-photo="true"
                className="shrink-0 w-[86px] h-[108px] rounded-xl border-2 border-[#142157]/15 bg-slate-100 overflow-hidden shadow-xs flex items-center justify-center"
              >
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={student.nama}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#142157] to-[#C8232C] flex flex-col items-center justify-center text-white px-1 text-center">
                    <span className="text-xl font-extrabold tracking-tight leading-none">
                      {initials}
                    </span>
                    <span className="text-[8px] font-bold tracking-widest uppercase text-blue-100 mt-1.5">
                      SGBA
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Barcode Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col items-center">
              <StudentBarcode
                value={student.nomor_id}
                height={42}
                width={1.9}
                fontSize={11}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-white no-print">
          <button
            type="button"
            onClick={handleDownloadBarcodeSvg}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Barcode SVG
          </button>
          <button
            type="button"
            onClick={handleDownloadCardPng}
            disabled={exportingCard}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-[#142157] hover:bg-[#1E327D] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <ImageDown className="w-3.5 h-3.5 text-[#FCA5A5]" />
            {exportingCard ? 'Menyiapkan...' : 'Unduh Kartu'}
          </button>
          <button
            type="button"
            onClick={handleDownloadCardPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {exportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            {exportingPdf ? 'Menyiapkan PDF...' : 'Cetak / Unduh PDF'}
          </button>
        </div>
      </div>
    </div>
  );
};
