/**
 * Offline avatar fallback.
 *
 * The desktop build pointed `<img src>` at `ui-avatars.com`. On a phone that
 * means a blank circle whenever the device is offline (i.e. most of the time),
 * so initials are rendered locally as an inline SVG data URI instead.
 */

const PALETTE = ['#6467f2', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#ef4444', '#14b8a6'];

function initials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';

  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  }
  return PALETTE[hash % PALETTE.length];
}

export function avatarDataUrl(name: string, size = 128): string {
  const label = initials(name);
  const background = pickColor(name || 'gonote');
  const fontSize = Math.round(size * 0.4);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" rx="${Math.round(size / 2)}" fill="${background}"/>` +
    `<text x="50%" y="50%" dy="0.35em" text-anchor="middle" fill="#ffffff" ` +
    `font-family="Inter, Helvetica, Arial, sans-serif" font-size="${fontSize}" font-weight="600">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
