import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  KeyRound,
  ScanBarcode,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { Personnel } from '../types';

interface BarcodeLoginModalProps {
  open: boolean;
  personnel: Personnel[];
  promptReason?: string;
  onClose: () => void;
  onSuccess: (person: Personnel) => void;
}

const SCANNER_ELEMENT_ID = 'sibc-barcode-camera-reader';

export const BarcodeLoginModal: React.FC<BarcodeLoginModalProps> = ({
  open,
  personnel,
  promptReason,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'manual' | 'camera'>('manual');
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState('');
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const personnelRef = useRef(personnel);
  personnelRef.current = personnel;

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown errors when modal unmounts rapidly
      }
    }
    setCameraState('idle');
  };

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setCodeInput('');
      setError('');
      setCameraError('');
      setMode('manual');
      return;
    }

    if (mode === 'manual') {
      void stopCamera();
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraState('starting');
      setCameraError('');
      setError('');
      try {
        const html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID, {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
        });
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 110 } },
          (decodedText) => {
            if (cancelled) return;
            const normalized = decodedText.trim().toUpperCase();
            const found = personnelRef.current.find(
              (p) => p.barcode_code.toUpperCase() === normalized
            );
            if (found) {
              void stopCamera();
              onSuccess(found);
            } else {
              setError(`Barcode "${decodedText}" tidak terdaftar sebagai Admin atau Coach.`);
            }
          },
          () => {
            // Frame without barcode — ignore
          }
        );

        if (!cancelled) {
          setCameraState('active');
        } else {
          await stopCamera();
        }
      } catch {
        if (!cancelled) {
          setCameraState('error');
          setCameraError(
            'Kamera tidak tersedia atau izin kamera ditolak. Gunakan scanner USB/Bluetooth atau input manual di tab sebelah.'
          );
        }
      }
    };

    const initTimer = window.setTimeout(() => {
      void startCamera();
    }, 100);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      void stopCamera();
    };
  }, [open, mode, onSuccess]);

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
    setError('');
    onSuccess(found);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyCode(codeInput);
  };

  const sampleList = personnel.slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0F172A] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EA580C] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-tight text-white">
                Login Barcode Admin / Coach
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Pindai kartu personil untuk membuka seluruh menu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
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

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'manual'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Scanner USB / Manual
            </button>
            <button
              type="button"
              onClick={() => setMode('camera')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'camera'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Scan Kamera
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'manual' ? (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kode Barcode Personil
                </label>
                <div className="relative">
                  <ScanBarcode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Contoh: ADM-2026-001 atau CCH-2026-001"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 font-mono text-sm uppercase tracking-wide text-slate-900 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C]"
                    autoComplete="off"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Mendukung barcode scanner USB/Bluetooth (langsung tekan Enter setelah pindai).
                </p>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold transition-colors shadow-sm"
              >
                Verifikasi & Masuk
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-200 min-h-[210px] flex items-center justify-center">
                <div id={SCANNER_ELEMENT_ID} className="w-full" />
                {cameraState === 'starting' && (
                  <p className="absolute text-xs text-slate-300">
                    Mengaktifkan kamera pemindai...
                  </p>
                )}
                {cameraState === 'error' && (
                  <div className="absolute inset-0 bg-slate-900 p-5 flex flex-col items-center justify-center text-center gap-2">
                    <CameraOff className="w-7 h-7 text-slate-400" />
                    <p className="text-xs text-slate-200 leading-relaxed max-w-xs">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setMode('manual')}
                      className="mt-1 px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-semibold"
                    >
                      Beralih ke Input Manual
                    </button>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500 text-center">
                Arahkan kamera ke barcode CODE128 pada kartu Admin atau Coach.
              </p>
            </div>
          )}

          {/* Quick-Test Registered Barcodes */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-[11px] font-semibold text-slate-500">
              Contoh Barcode Terdaftar (Uji Cepat):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sampleList.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => verifyCode(p.barcode_code)}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 hover:border-[#EA580C] hover:bg-orange-50/60 text-left transition-colors"
                >
                  {p.role === 'Admin' ? (
                    <ShieldCheck className="w-4 h-4 text-[#EA580C] shrink-0" />
                  ) : (
                    <UserCheck className="w-4 h-4 text-slate-700 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold text-slate-900 truncate">
                      {p.barcode_code}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {p.role} · {p.nama}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
