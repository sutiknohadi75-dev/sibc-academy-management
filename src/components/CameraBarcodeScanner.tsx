import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  RefreshCw,
  SwitchCamera,
} from 'lucide-react';

interface NativeBarcodeResult {
  rawValue?: string;
}

interface NativeBarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<NativeBarcodeResult[]>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}

type WindowWithBarcodeDetector = Window & {
  BarcodeDetector?: NativeBarcodeDetectorConstructor;
};

interface CameraBarcodeScannerProps {
  active: boolean;
  onDetected: (rawCode: string) => void;
  onClose: () => void;
  helperText?: string;
  cooldownMs?: number;
  lastSuccessBadge?: string | null;
  compact?: boolean;
}

type ScannerEngine = 'native' | 'html5qr' | null;
type FacingMode = 'environment' | 'user';

const NATIVE_DESIRED_FORMATS = [
  'code_128',
  'code_39',
  'qr_code',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'itf',
  'codabar',
];

const HTML5QR_SUPPORTED_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
];

function mapCameraError(err: unknown): string {
  const errObj = err as { name?: string; message?: string } | string | null;
  const name =
    typeof errObj === 'object' && errObj && typeof errObj.name === 'string'
      ? errObj.name
      : '';
  const message =
    typeof errObj === 'string'
      ? errObj
      : typeof errObj === 'object' && errObj && typeof errObj.message === 'string'
        ? errObj.message
        : '';
  const combined = `${name} ${message}`.toLowerCase();

  if (
    combined.includes('notallowed') ||
    combined.includes('permission') ||
    combined.includes('denied')
  ) {
    return 'Izin kamera ditolak. Aktifkan izin kamera pada browser atau ketik kode barcode secara manual.';
  }

  if (
    combined.includes('notfound') ||
    combined.includes('devicesnotfound') ||
    combined.includes('requested device not found') ||
    combined.includes('no camera')
  ) {
    return 'Perangkat tidak memiliki kamera yang terdeteksi. Gunakan scanner USB/Bluetooth atau ketik kode barcode secara manual.';
  }

  if (
    combined.includes('notreadable') ||
    combined.includes('trackstart') ||
    combined.includes('in use') ||
    combined.includes('could not start video source')
  ) {
    return 'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi.';
  }

  if (
    combined.includes('security') ||
    combined.includes('secure') ||
    combined.includes('https')
  ) {
    return 'Akses kamera memerlukan koneksi HTTPS yang aman (misalnya Vercel/HTTPS) atau localhost. Ketik kode barcode secara manual.';
  }

  return 'Kamera tidak dapat diakses. Aktifkan izin kamera pada browser atau ketik kode barcode secara manual.';
}

async function getNativeDetectorFormats(): Promise<string[] | null> {
  if (typeof window === 'undefined') return null;
  const Ctor = (window as WindowWithBarcodeDetector).BarcodeDetector;
  if (!Ctor) return null;

  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const supported = await Ctor.getSupportedFormats();
      const matched = NATIVE_DESIRED_FORMATS.filter((f) => supported.includes(f));
      // Require both QR and CODE_128 so both student QR cards and 1D barcodes work
      if (matched.includes('qr_code') && matched.includes('code_128')) {
        return matched;
      }
      return null;
    }
    return ['code_128', 'code_39', 'qr_code'];
  } catch {
    return null;
  }
}

async function openMediaStreamWithFallback(facing: FacingMode): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    {
      video: { facingMode: facing },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastErr: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
      const errName =
        typeof err === 'object' && err && 'name' in err
          ? String((err as { name: unknown }).name)
          : '';
      // If user explicitly denied permission or camera is busy, do not keep retrying
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError' ||
        errName === 'NotReadableError'
      ) {
        throw err;
      }
    }
  }
  throw lastErr;
}

export const CameraBarcodeScanner: React.FC<CameraBarcodeScannerProps> = ({
  active,
  onDetected,
  onClose,
  helperText = 'Arahkan barcode atau QR Code ke dalam bingkai pemindai',
  cooldownMs = 2000,
  lastSuccessBadge = null,
  compact = false,
}) => {
  const rawId = useId();
  const html5HostId = `sibc-qr-host-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [status, setStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [engine, setEngine] = useState<ScannerEngine>(null);
  const [facing, setFacing] = useState<FacingMode>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [scanFlash, setScanFlash] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const detectTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const lastDetectedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const cooldownRef = useRef(cooldownMs);
  cooldownRef.current = cooldownMs;

  const stopAllStreams = useCallback(async () => {
    if (detectTimerRef.current !== null) {
      window.clearInterval(detectTimerRef.current);
      detectTimerRef.current = null;
    }

    // 1. Stop direct getUserMedia tracks
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }

    // 2. Stop html5-qrcode instance
    const qrInst = html5QrRef.current;
    html5QrRef.current = null;
    if (qrInst) {
      try {
        if (qrInst.isScanning) {
          await qrInst.stop();
        }
        qrInst.clear();
      } catch {
        // ignore teardown errors
      }
    }

    // 3. Defense-in-depth: stop any lingering MediaStream tracks on video elements inside container
    if (containerRef.current) {
      const videos = containerRef.current.querySelectorAll('video');
      videos.forEach((vid) => {
        const src = vid.srcObject;
        if (src && typeof (src as MediaStream).getTracks === 'function') {
          (src as MediaStream).getTracks().forEach((track) => {
            try {
              track.stop();
            } catch {
              // ignore
            }
          });
        }
        vid.srcObject = null;
      });
    }
  }, []);

  const handleDecodedValue = useCallback((rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;

    const now = Date.now();
    if (
      lastDetectedRef.current.code === trimmed &&
      now - lastDetectedRef.current.at < cooldownRef.current
    ) {
      return;
    }

    lastDetectedRef.current = { code: trimmed, at: now };
    setScanFlash(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setScanFlash(false);
    }, 450);

    onDetectedRef.current(trimmed);
  }, []);

  useEffect(() => {
    if (!active) {
      void stopAllStreams();
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      setStatus('starting');
      setErrorMsg('');
      setEngine(null);

      // Verify browser secure context and mediaDevices availability
      if (
        typeof window !== 'undefined' &&
        window.isSecureContext === false &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        setStatus('error');
        setErrorMsg(
          'Akses kamera memerlukan koneksi HTTPS yang aman (misalnya Vercel/HTTPS). Ketik kode barcode secara manual.'
        );
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setStatus('error');
        setErrorMsg(
          'Browser ini tidak mendukung akses kamera langsung. Gunakan browser modern (Chrome/Safari) atau ketik kode barcode secara manual.'
        );
        return;
      }

      const checkMultipleVideoDevices = async () => {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          if (!cancelled) {
            setHasMultipleCameras(videoInputs.length > 1);
          }
        } catch {
          // ignore device enumeration errors
        }
      };

      // Step 1: Prefer native BarcodeDetector + direct getUserMedia when supported
      const nativeFormats = await getNativeDetectorFormats();
      if (cancelled) return;

      if (nativeFormats) {
        try {
          const stream = await openMediaStreamWithFallback(facing);
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          mediaStreamRef.current = stream;
          setEngine('native');

          const videoEl = videoRef.current;
          if (!videoEl) {
            stream.getTracks().forEach((t) => t.stop());
            throw new Error('Video element unavailable');
          }

          videoEl.setAttribute('playsinline', 'true');
          videoEl.setAttribute('webkit-playsinline', 'true');
          videoEl.muted = true;
          videoEl.srcObject = stream;
          await videoEl.play();

          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            videoEl.srcObject = null;
            return;
          }

          void checkMultipleVideoDevices();

          const DetectorCtor = (window as WindowWithBarcodeDetector)
            .BarcodeDetector!;
          const detector = new DetectorCtor({ formats: nativeFormats });
          let busy = false;

          detectTimerRef.current = window.setInterval(async () => {
            if (cancelled || busy) return;
            const currentVideo = videoRef.current;
            if (!currentVideo || currentVideo.readyState < 2) return;
            busy = true;
            try {
              const results = await detector.detect(currentVideo);
              if (!cancelled && results && results.length > 0) {
                const firstValue = results.find((r) => r.rawValue)?.rawValue;
                if (firstValue) {
                  handleDecodedValue(firstValue);
                }
              }
            } catch {
              // Ignore transient frame detection errors
            } finally {
              busy = false;
            }
          }, 120);

          setStatus('active');
          return;
        } catch (err) {
          // Stop any stream if partially acquired
          await stopAllStreams();
          if (cancelled) return;

          const errName =
            typeof err === 'object' && err && 'name' in err
              ? String((err as { name: unknown }).name)
              : '';
          // If permission was denied or hardware missing/busy, surface immediately
          if (
            errName === 'NotAllowedError' ||
            errName === 'PermissionDeniedError' ||
            errName === 'NotFoundError' ||
            errName === 'DevicesNotFoundError' ||
            errName === 'NotReadableError' ||
            errName === 'SecurityError'
          ) {
            setStatus('error');
            setErrorMsg(mapCameraError(err));
            return;
          }
          // Otherwise fall through to html5-qrcode engine
        }
      }

      // Step 2: Fallback engine via html5-qrcode (Safari iOS, Firefox, Windows/Linux Chrome)
      try {
        setEngine('html5qr');
        // Wait a tick to ensure DOM node exists
        await new Promise((r) => window.setTimeout(r, 60));
        if (cancelled) return;

        const reader = new Html5Qrcode(html5HostId, {
          verbose: false,
          formatsToSupport: HTML5QR_SUPPORTED_FORMATS,
        });
        html5QrRef.current = reader;

        const scanConfig = {
          fps: 12,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => ({
            width: Math.max(180, Math.min(280, Math.floor(viewfinderWidth * 0.84))),
            height: Math.max(100, Math.min(160, Math.floor(viewfinderHeight * 0.56))),
          }),
          disableFlip: false,
        };

        const onScanSuccess = (decodedText: string) => {
          if (!cancelled) {
            handleDecodedValue(decodedText);
          }
        };
        const onScanFailure = () => {
          // Ignore non-decoded frames
        };

        try {
          await reader.start(
            { facingMode: facing },
            scanConfig,
            onScanSuccess,
            onScanFailure
          );
        } catch (primaryErr) {
          const errStr = String(primaryErr ?? '').toLowerCase();
          if (
            errStr.includes('notallowed') ||
            errStr.includes('permission') ||
            errStr.includes('denied')
          ) {
            throw primaryErr;
          }

          // Laptop/desktop fallback: pick from enumerated camera list
          const cameras = await Html5Qrcode.getCameras();
          if (!cameras || cameras.length === 0) {
            throw primaryErr;
          }
          const preferredCam =
            facing === 'environment'
              ? cameras.find((c) => /back|rear|environment/i.test(c.label)) ??
                cameras[cameras.length - 1]
              : cameras.find((c) => /front|user|facetime|integrated/i.test(c.label)) ??
                cameras[0];

          await reader.start(
            preferredCam.id,
            scanConfig,
            onScanSuccess,
            onScanFailure
          );
        }

        if (cancelled) {
          await stopAllStreams();
          return;
        }

        // Ensure injected video plays inline on iOS Safari
        if (containerRef.current) {
          const injectedVideo = containerRef.current.querySelector('video');
          if (injectedVideo) {
            injectedVideo.setAttribute('playsinline', 'true');
            injectedVideo.setAttribute('webkit-playsinline', 'true');
            injectedVideo.muted = true;
          }
        }

        void checkMultipleVideoDevices();
        setStatus('active');
      } catch (err) {
        await stopAllStreams();
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(mapCameraError(err));
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      void stopAllStreams();
    };
  }, [active, facing, html5HostId, retryCounter, handleDecodedValue, stopAllStreams]);

  if (!active) return null;

  return (
    <div
      ref={containerRef}
      className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-lg"
    >
      {/* Top Scanner Bar */}
      <div className="px-3.5 py-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Camera className="w-4 h-4 text-[#FCA5A5] shrink-0" />
          <span className="text-xs font-semibold text-white truncate">
            Pemindai Kamera Barcode / QR
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasMultipleCameras && status === 'active' && (
            <button
              type="button"
              onClick={() =>
                setFacing((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold transition-colors"
              title="Ganti kamera depan / belakang"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ganti</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void stopAllStreams();
              onClose();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
          >
            <CameraOff className="w-3.5 h-3.5" />
            Tutup Kamera
          </button>
        </div>
      </div>

      {/* Live Video Preview + Viewfinder Overlay */}
      <div
        className={`relative w-full bg-slate-950 overflow-hidden ${
          compact ? 'h-[225px]' : 'h-[260px] sm:h-[300px]'
        }`}
      >
        {/* Native getUserMedia Video Layer */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`w-full h-full object-cover ${
            engine === 'html5qr' ? 'hidden' : 'block'
          }`}
        />

        {/* html5-qrcode Fallback Layer */}
        <div
          id={html5HostId}
          className={`sibc-html5qr-host absolute inset-0 ${
            engine === 'html5qr' ? 'block' : 'hidden'
          }`}
        />

        {/* Viewfinder Frame & Animated Laser Line */}
        {status === 'active' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {/* Soft dimmed vignette outside target box */}
            <div className="relative w-[78%] max-w-[300px] h-[58%] max-h-[168px] rounded-xl shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]">
              {/* 4 Corner Brackets */}
              <span
                className={`absolute -top-0.5 -left-0.5 w-6 h-6 border-t-[3px] border-l-[3px] rounded-tl-lg transition-colors duration-200 ${
                  scanFlash ? 'border-emerald-400' : 'border-[#C8232C]'
                }`}
              />
              <span
                className={`absolute -top-0.5 -right-0.5 w-6 h-6 border-t-[3px] border-r-[3px] rounded-tr-lg transition-colors duration-200 ${
                  scanFlash ? 'border-emerald-400' : 'border-[#C8232C]'
                }`}
              />
              <span
                className={`absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-[3px] border-l-[3px] rounded-bl-lg transition-colors duration-200 ${
                  scanFlash ? 'border-emerald-400' : 'border-[#C8232C]'
                }`}
              />
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-[3px] border-r-[3px] rounded-br-lg transition-colors duration-200 ${
                  scanFlash ? 'border-emerald-400' : 'border-[#C8232C]'
                }`}
              />

              {/* Animated Laser Scan Line */}
              <div
                className={`sibc-scan-laser absolute left-2.5 right-2.5 h-[2.5px] rounded-full transition-colors duration-200 ${
                  scanFlash
                    ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.95)]'
                    : 'bg-[#FCA5A5] shadow-[0_0_12px_rgba(200,35,44,0.95)]'
                }`}
              />
            </div>

            {/* Instant Detected Feedback Overlay */}
            {lastSuccessBadge && (
              <div className="absolute bottom-3 left-3 right-3 flex justify-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/95 text-white text-xs font-semibold shadow-lg max-w-full">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lastSuccessBadge}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Starting State Overlay */}
        {status === 'starting' && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <Loader2 className="w-6 h-6 text-[#FCA5A5] animate-spin" />
            <p className="text-xs font-medium text-slate-200">
              Meminta izin dan mengaktifkan kamera...
            </p>
          </div>
        )}

        {/* Error State Overlay */}
        {status === 'error' && (
          <div className="absolute inset-0 bg-slate-900 p-5 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center">
              <CameraOff className="w-5 h-5 text-red-400" />
            </div>
            <p className="text-xs text-slate-200 leading-relaxed max-w-sm">
              {errorMsg}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRetryCounter((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => {
                  void stopAllStreams();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                Tutup Kamera
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Helper Caption */}
      {status === 'active' && (
        <div className="px-3.5 py-2 bg-slate-900 border-t border-slate-800 text-center">
          <p className="text-[11px] text-slate-300">{helperText}</p>
        </div>
      )}
    </div>
  );
};
