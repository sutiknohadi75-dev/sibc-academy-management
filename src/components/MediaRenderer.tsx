import React from 'react';
import type { MediaItem } from '../types';
import { isSafeMediaUrl, parseVideoSource } from '../utils/media';

interface MediaRendererProps {
  media: Pick<MediaItem, 'judul' | 'tipe' | 'url' | 'thumbnail_url'>;
  className?: string;
  objectFit?: 'cover' | 'contain';
  interactiveImageHover?: boolean;
}

/**
 * Renders photos with <img> and videos with native <video controls preload="metadata">
 * (or secure YouTube / Google Drive embed <iframe> when a link is supplied).
 * Never uses <img> for tipe === 'Video'.
 */
export const MediaRenderer: React.FC<MediaRendererProps> = ({
  media,
  className = 'w-full h-full',
  objectFit = 'cover',
  interactiveImageHover = false,
}) => {
  const fitClass = objectFit === 'contain' ? 'object-contain' : 'object-cover';

  if (media.tipe === 'Video') {
    const parsed = parseVideoSource(media.url);

    if (parsed.kind === 'youtube' || parsed.kind === 'gdrive') {
      return (
        <iframe
          src={parsed.src}
          title={media.judul}
          className={`${className} border-0 bg-slate-950`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      );
    }

    const poster =
      media.thumbnail_url && isSafeMediaUrl(media.thumbnail_url)
        ? media.thumbnail_url
        : undefined;

    return (
      <video
        src={parsed.src}
        poster={poster}
        controls
        preload="metadata"
        playsInline
        className={`${className} ${fitClass} bg-slate-950`}
      >
        Browser Anda tidak mendukung pemutaran video HTML5.
      </video>
    );
  }

  const safeImg = isSafeMediaUrl(media.url)
    ? media.url
    : media.thumbnail_url && isSafeMediaUrl(media.thumbnail_url)
    ? media.thumbnail_url
    : '';

  return (
    <img
      src={safeImg}
      alt={media.judul}
      className={`${className} ${fitClass}${
        interactiveImageHover
          ? ' group-hover:scale-105 transition-transform duration-300'
          : ''
      }`}
    />
  );
};
