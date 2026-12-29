import React, { useCallback, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Lock,
  ScanBarcode,
  ShieldCheck,
} from 'lucide-react';
import type { Student } from '../types';
import { playScanBeep, unlockScannerAudio } from '../utils/sound';
import { AcademyLogo } from './AcademyLogo';
import { CameraBarcodeScanner } from './CameraBarcodeScanner';

interface StudentPortalGateProps {
  title: string;
  subtitle: string;
  students: Student[];
  onVerified: (student: Student) => void;
}

export const StudentPortalGate: React.FC<StudentPortalGateProps> = ({
  title,
  subtitle,
  students,
  onVerified,
}) => {
  const [inputCode, setInputCode] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState('');

  const verifyCode = useCallback(
    (raw: string, fromCamera = false) => {
      const qrMatch = raw.match(/(?:SGBA|SIBC):([^|\s]+)/i);
      const code = (qrMatch ? qrMatch[1] : raw).trim();
      if (!code) {
        setError('Masukkan Nomor ID Siswa (8 digit) atau pindai barcode kartu anggota.');
        return;
      }

      const upper = code.toUpperCase();
      const matched = students.find(
        (s) =>
          s.nomor_id.toUpperCase() === upper ||
          s.nomor_punggung === code ||
          (/^\d+$/.test(code) && s.nomor_punggung === code.padStart(4, '0'))
      );

      if (!matched) {
        if (fromCamera) playScanBeep('error');
        setError(
          `Nomor ID "${code}" tidak ditemukan. Pastikan Nomor ID sesuai kartu anggota SGBA siswa.`
        );
        return;
      }

      playScanBeep('success');
      setError('');
      setCameraOpen(false);
      onVerified(matched);
    },
    [students, onVerified]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockScannerAudio();
    verifyCode(inputCode, false);
  };

  return (
    <div className="max-w-xl mx-auto py-4 sm:py-8">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        {/* Official Navy Banner */}
        <div className="bg-[#142157] px-6 py-5 text-white flex items-center gap-4 border-b-4 border-[#C8232C]">
          <AcademyLogo size="md" variant="shield" />
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-[#FCA5A5]">
              <Lock className="w-3 h-3" />
              Portal Akses Mandiri Siswa SGBA
            </div>
            <h2 className="text-lg font-extrabold text-white leading-tight mt-0.5">
              {title}
            </h2>
            <p className="text-xs text-blue-200 mt-0.5">{subtitle}</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F5F7FC] border border-slate-200/80 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#142157] shrink-0 mt-0.5" />
            <p>
              Demi privasi data atlet, akses umum hanya menampilkan data milik{' '}
              <strong className="text-[#142157]">satu siswa</strong> sesuai Nomor ID atau
              Barcode yang diverifikasi.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block text-xs font-bold text-slate-700">
              Nomor ID Siswa (8 Digit) / Nomor Punggung
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <ScanBarcode className="w-4 h-4 text-[#C8232C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={inputCode}
                  onChange={(e) => {
                    setInputCode(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Contoh: 12000101"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#C8232C] font-mono text-sm text-slate-900 focus:outline-none"
                  autoComplete="off"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-bold transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                Verifikasi ID
              </button>
            </div>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider shrink-0">
              Atau Pindai Kartu
            </span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          <button
            type="button"
            onClick={() => {
              unlockScannerAudio();
              setCameraOpen((prev) => !prev);
            }}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-colors ${
              cameraOpen
                ? 'bg-slate-900 hover:bg-slate-800 text-white'
                : 'bg-[#142157] hover:bg-[#1E327D] text-white'
            }`}
          >
            {cameraOpen ? (
              <>
                <CameraOff className="w-4 h-4 text-red-400" />
                Tutup Kamera Scan
              </>
            ) : (
              <>
                <Camera className="w-4 h-4 text-[#FCA5A5]" />
                Scan Kamera Barcode Kartu Siswa
              </>
            )}
          </button>

          {cameraOpen && (
            <CameraBarcodeScanner
              active={cameraOpen}
              cooldownMs={1800}
              onDetected={(text) => verifyCode(text, true)}
              onClose={() => setCameraOpen(false)}
              helperText="Arahkan kamera ke Barcode pada kartu anggota SGBA siswa"
            />
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
