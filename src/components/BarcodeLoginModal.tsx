import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  ScanBarcode,
  X,
} from 'lucide-react';
import type { Personnel } from '../types';
import { playScanBeep, unlockScannerAudio } from '../utils/sound';
import { CameraBarcodeScanner } from './CameraBarcodeScanner';

interface BarcodeLoginModalProps {
  open: boolean;
  personnel: Personnel[];
  promptReason?: string;
  onClose: () => void;
  onSuccess: (person: Personnel) => void;
}

export const BarcodeLoginModal: React.FC<BarcodeLoginModalProps> = ({
  open,
  personnel,
  promptReason,
  onClose,
  onSuccess,
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const personnelRef = useRef(personnel);
  personnelRef.current = personnel;
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    if (!open) {
      setCameraOpen(false);
      setCodeInput('');
      setError('');
      return;
    }

    if (!cameraOpen) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [open, cameraOpen]);

  const handleCameraDetected = useCallback((decodedText: string) => {
    const qrMatch = decodedText.match(/(?:SGBA|SIBC):([^|\s]+)/i);
    const normalized = (qrMatch ? qrMatch[1] : decodedText).trim().toUpperCase();
    if (!normalized) return;

    const found = personnelRef.current.find(
      (p) => p.barcode_code.toUpperCase() === normalized
    );

    if (found) {
      playScanBeep('success');
      setError('');
      setCameraOpen(false);
      onSuccessRef.current(found);
    } else {
      playScanBeep('error');
      setError(`Barcode "${normalized}" tidak terdaftar sebagai Admin atau Coach.`);
    }
  }, []);

  if (!open) return null;

  const verifyCode = (rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      setError('Masukkan atau pindai kode barcode Admin / Coach terlebih dahulu.');
      return;
    }
    const found = personnel.find(
      (p) => p.barcode_code.toUpperCase() === normalized
    );
    if (!found) {
      setError(`Kode barcode "${normalized}" tidak ditemukan pada daftar personil.`);
      return;
    }
    playScanBeep('success');
    setError('');
    setCameraOpen(false);
    onSuccess(found);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockScannerAudio();
    verifyCode(codeInput);
  };

  const handleCloseModal = () => {
    setCameraOpen(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-[1px]"
      onClick={handleCloseModal}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#142157] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#C8232C] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-tight text-white">
                Login Barcode Admin / Coach
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Pindai kamera atau ketik kode barcode personil untuk masuk
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Tutup modal login"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {promptReason && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{promptReason}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Barcode Input + Inline Scan Kamera Button */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kode Barcode Personil
              </label>
              <div className="flex items-stretch gap-2">
                <div className="relative flex-1 min-w-0">
                  <ScanBarcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Ketik / pindai kode barcode..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 font-mono text-sm uppercase tracking-wide text-slate-900 focus:outline-none focus:border-[#C8232C] focus:ring-1 focus:ring-[#C8232C]"
                    autoComplete="off"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    unlockScannerAudio();
                    setError('');
                    setCameraOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    cameraOpen
                      ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                      : 'bg-red-50 text-[#C8232C] border-red-200 hover:bg-red-100'
                  }`}
                >
                  {cameraOpen ? (
                    <>
                      <CameraOff className="w-4 h-4" />
                      Tutup
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      Scan Kamera
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Mendukung kamera HP/laptop, barcode scanner USB/Bluetooth, maupun ketik manual.
              </p>
            </div>

            {/* Live Camera Scanner Viewfinder */}
            {cameraOpen && (
              <CameraBarcodeScanner
                active={open && cameraOpen}
                compact
                cooldownMs={2000}
                onDetected={handleCameraDetected}
                onClose={() => setCameraOpen(false)}
                helperText="Arahkan kamera ke barcode / QR kartu Admin atau Coach — otomatis login saat terbaca"
              />
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-semibold transition-colors shadow-sm"
            >
              Verifikasi & Masuk
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
