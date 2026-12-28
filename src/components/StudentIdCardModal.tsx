import React, { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Printer, X } from 'lucide-react';
import type { Student } from '../types';
import { AcademyLogo } from './AcademyLogo';
import { StudentBarcode } from './StudentBarcode';

interface StudentIdCardModalProps {
  student: Student | null;
  onClose: () => void;
}

export const StudentIdCardModal: React.FC<StudentIdCardModalProps> = ({
  student,
  onClose,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);

  if (!student) return null;

  const handleDownloadBarcodeSvg = () => {
    if (!cardRef.current) return;
    const svg = cardRef.current.querySelector('svg[aria-label^="Barcode ID"]');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode-${student.nomor_id}-${student.nama.replace(/\s+/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
              Siap pindai untuk absensi lapangan & akses raport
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
            className="rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm"
          >
            {/* Card Header */}
            <div className="bg-[#0F172A] px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AcademyLogo size="sm" variant="shield" />
                <div>
                  <p className="text-xs font-extrabold tracking-wider text-white">
                    SIBC ACADEMY
                  </p>
                  <p className="text-[10px] text-slate-300">
                    Semen Indonesia Basketball Academy
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-[#FB923C] tabular-nums">
                #{student.nomor_punggung}
              </span>
            </div>

            {/* Orange accent stripe */}
            <div className="h-1 bg-[#EA580C]" />

            {/* Card Body */}
            <div className="p-5 flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-2.5">
                <div>
                  <p className="text-[11px] font-medium text-slate-400">Nama Atlet</p>
                  <p className="text-base font-bold text-slate-900 leading-snug break-words">
                    {student.nama}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <p className="text-[10px] text-slate-400">Nomor ID</p>
                    <p className="font-mono font-semibold text-slate-900 tabular-nums">
                      {student.nomor_id}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Kelompok Umur</p>
                    <p className="font-semibold text-[#EA580C]">{student.kelompok}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Kategori</p>
                    <p className="font-medium text-slate-700">{student.gender}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Lahir / Usia</p>
                    <p className="font-medium text-slate-700 tabular-nums">
                      {student.tahun_kelahiran} · {student.umur} th
                    </p>
                  </div>
                </div>
              </div>

              <div className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white">
                <QRCodeSVG
                  value={`SIBC:${student.nomor_id}|${student.nama}|${student.kelompok}`}
                  size={74}
                  level="M"
                  fgColor="#0F172A"
                />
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

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-white no-print">
          <button
            type="button"
            onClick={handleDownloadBarcodeSvg}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Barcode SVG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Kartu
          </button>
        </div>
      </div>
    </div>
  );
};
