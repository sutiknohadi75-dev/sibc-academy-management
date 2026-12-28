export const LOCAL_VIDEO_MAX_BYTES = 3 * 1024 * 1024; // 3 MB

export interface ParsedVideoSource {
  kind: 'youtube' | 'gdrive' | 'native';
  src: string;
}

/**
 * Validates that a user-supplied URL uses a safe scheme (http, https, data:video, data:image, blob, or app-relative /).
 */
export function isSafeMediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('data:video/') || trimmed.startsWith('data:image/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Extracts a safe embed URL for YouTube or Google Drive links, or returns native HTML5 <video> source.
 */
export function parseVideoSource(rawUrl: string): ParsedVideoSource {
  const trimmed = rawUrl.trim();
  if (!trimmed || !isSafeMediaUrl(trimmed)) {
    return { kind: 'native', src: '' };
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    // YouTube: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/embed/ID
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${vParam}` };
      }
      const pathMatch = parsed.pathname.match(/^\/(embed|shorts)\/([a-zA-Z0-9_-]{6,20})/);
      if (pathMatch) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${pathMatch[2]}` };
      }
    }

    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${id}` };
      }
    }

    // Google Drive: drive.google.com/file/d/ID/view or drive.google.com/open?id=ID
    if (host === 'drive.google.com') {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (fileMatch) {
        return {
          kind: 'gdrive',
          src: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
        };
      }
      const idParam = parsed.searchParams.get('id');
      if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
        return {
          kind: 'gdrive',
          src: `https://drive.google.com/file/d/${idParam}/preview`,
        };
      }
    }
  } catch {
    // Relative path or data URL -> treat as native <video>
  }

  return { kind: 'native', src: trimmed };
}

export function formatFileSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
