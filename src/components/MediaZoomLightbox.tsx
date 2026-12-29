import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaItem } from '../types';
import { formatIndonesianDate } from '../utils/calculations';
import { isSafeMediaUrl, parseVideoSource } from '../utils/media';
import { MediaRenderer } from './MediaRenderer';

interface MediaZoomLightboxProps {
  item: MediaItem | null;
  items?: MediaItem[];
  onSelectItem?: (next: MediaItem) => void;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.35;

export const MediaZoomLightbox: React.FC<MediaZoomLightboxProps> = ({
  item,
  items = [],
  onSelectItem,
  onClose,
}) => {
  const [zoom, setZoom] = useState<number>(1.15);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null
  );
  const didDragRef = useRef(false);

  const currentIdx = item ? items.findIndex((m) => m.id === item.id) : -1;
  const canNavigate = items.length > 1 && currentIdx >= 0 && Boolean(onSelectItem);

  // Reset to smooth automatic zoom-in whenever the opened media changes
  useEffect(() => {
    if (!item) return;
    setZoom(item.tipe === 'Foto' ? 1.15 : 1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
  }, [item?.id, item?.tipe]);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => {
      const next = Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2)));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handlePrev = useCallback(() => {
    if (!canNavigate || !onSelectItem) return;
    const prevIdx = (currentIdx - 1 + items.length) % items.length;
    onSelectItem(items[prevIdx]);
  }, [canNavigate, currentIdx, items, onSelectItem]);

  const handleNext = useCallback(() => {
    if (!canNavigate || !onSelectItem) return;
    const nextIdx = (currentIdx + 1) % items.length;
    onSelectItem(items[nextIdx]);
  }, [canNavigate, currentIdx, items, onSelectItem]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (item.tipe === 'Foto' && (e.key === '+' || e.key === '=')) {
        handleZoomIn();
      } else if (item.tipe === 'Foto' && e.key === '-') {
        handleZoomOut();
      } else if (item.tipe === 'Foto' && e.key === '0') {
        handleResetZoom();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose, handlePrev, handleNext, handleZoomIn, handleZoomOut, handleResetZoom]);

  if (!item) return null;

  const isPhoto = item.tipe === 'Foto';
  const isEmbedVideo = !isPhoto && parseVideoSource(item.url).kind !== 'native';
  const safeImgSrc = isSafeMediaUrl(item.url)
    ? item.url
    : item.thumbnail_url && isSafeMediaUrl(item.thumbnail_url)
    ? item.thumbnail_url
    : '';

  const handleImageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isPhoto) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      handleZoomIn();
    } else {
      handleZoomOut();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhoto || zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    didDragRef.current = false;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      didDragRef.current = true;
    }
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleImageClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if (zoom < 1.8) {
      setZoom(1.85);
    } else {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/92 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Zoom ${item.judul}`}
    >
      {/* Top Control Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-slate-950/80 border-b border-white/10 text-white shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1">
          <h3 className="text-sm sm:text-base font-bold text-white truncate">
            {item.judul}
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-300 truncate">
            {item.kategori_event} · {item.kelompok} ·{' '}
            {formatIndonesianDate(item.tanggal_upload)} · {item.uploader}
            {canNavigate ? ` · ${currentIdx + 1}/${items.length}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPhoto && (
            <>
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= MIN_ZOOM}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                title="Perkecil (-)"
                aria-label="Perkecil"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="min-w-[54px] text-center font-mono text-xs font-bold tabular-nums text-slate-100">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= MAX_ZOOM}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                title="Perbesar (+)"
                aria-label="Perbesar"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Reset Zoom (100%)"
                aria-label="Reset Zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-1 p-2 rounded-lg bg-[#C8232C] hover:bg-[#A31B22] text-white transition-colors"
            title="Tutup (Esc)"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Viewport Stage */}
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden p-4 sm:p-6 select-none"
        onWheel={handleImageWheel}
      >
        {canNavigate && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            className="absolute left-3 sm:left-5 z-20 p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-white shadow-lg transition-colors"
            title="Sebelumnya"
            aria-label="Media sebelumnya"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {isPhoto ? (
          <div
            onClick={handleImageClick}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`max-w-[92vw] max-h-[82vh] flex items-center justify-center ${
              zoom > 1
                ? isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-zoom-in'
            }`}
          >
            <img
              src={safeImgSrc}
              alt={item.judul}
              referrerPolicy="no-referrer"
              draggable={false}
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transition: isDragging
                  ? 'none'
                  : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="max-w-[88vw] max-h-[78vh] object-contain rounded-xl shadow-2xl will-change-transform"
            />
          </div>
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-4xl rounded-xl overflow-hidden bg-black shadow-2xl ${
              isEmbedVideo ? 'aspect-video' : ''
            }`}
          >
            <MediaRenderer
              media={item}
              objectFit="contain"
              className={isEmbedVideo ? 'w-full h-full' : 'w-full max-h-[76vh]'}
            />
          </div>
        )}

        {canNavigate && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="absolute right-3 sm:right-5 z-20 p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-white shadow-lg transition-colors"
            title="Berikutnya"
            aria-label="Media berikutnya"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Subtle Bottom Hint Bar */}
      {isPhoto && (
        <div
          className="px-4 py-2 text-center text-[11px] text-slate-400 bg-slate-950/80 border-t border-white/10 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          Klik foto atau gulir mouse untuk zoom · Geser foto saat diperbesar · Tekan Esc untuk menutup
        </div>
      )}
    </div>
  );
};
