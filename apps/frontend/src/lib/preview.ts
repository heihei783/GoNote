/**
 * Rich-text -> one-line preview text.
 *
 * `textContent` alone concatenates sibling blocks, so a Quill note renders as
 * "...offline-first":Every write goes to local storage first.Reads never...".
 * Inserting a space at block boundaries first keeps the preview readable in the
 * dashboard cards and in the search dropdown.
 */

const BLOCK_END = /<\/(p|div|li|ul|ol|h[1-6]|blockquote|pre|tr|table|section|figure)>/gi;
const LINE_BREAK = /<br\s*\/?>/gi;

export function htmlToPreview(html: string, maxLength = 0): string {
  if (!html) return '';

  const spaced = html.replace(BLOCK_END, ' ').replace(LINE_BREAK, ' ');
  const container = document.createElement('div');
  container.innerHTML = spaced;

  const text = (container.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (maxLength > 0 && text.length > maxLength) {
    return `${text.slice(0, maxLength).trimEnd()}…`;
  }
  return text;
}
