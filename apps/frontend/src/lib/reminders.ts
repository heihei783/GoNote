import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export interface NoteReminder {
  noteId: string;
  title: string;
  remindAt: string; // ISO string
  fired: boolean;
}

const REMINDERS_KEY = 'gonote.note.reminders';

function hashToInt(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2000000000 || 1;
}

export function listReminders(): NoteReminder[] {
  try {
    const raw = localStorage.getItem(REMINDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NoteReminder[]) : [];
  } catch {
    return [];
  }
}

function saveReminders(list: NoteReminder[]): void {
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function getNoteReminder(noteId: string): NoteReminder | undefined {
  return listReminders().find((r) => r.noteId === noteId);
}

export async function scheduleNoteReminder(
  noteId: string,
  title: string,
  remindAtIso: string,
): Promise<void> {
  const targetTime = new Date(remindAtIso);
  if (Number.isNaN(targetTime.getTime())) return;

  const list = listReminders().filter((r) => r.noteId !== noteId);
  list.push({
    noteId,
    title,
    remindAt: targetTime.toISOString(),
    fired: false,
  });
  saveReminders(list);

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        await LocalNotifications.requestPermissions();
      }
      const notifId = hashToInt(noteId);
      await LocalNotifications.cancel({ notifications: [{ id: notifId }] }).catch(() => undefined);
      if (targetTime.getTime() > Date.now()) {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: notifId,
              title: '⏰ GoNote 备忘录提醒',
              body: title,
              schedule: { at: targetTime, allowWhileIdle: true },
              extra: { noteId },
            },
          ],
        });
      }
    } catch (err) {
      console.warn('[gonote] failed to schedule local notification:', err);
    }
  } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    void Notification.requestPermission().catch(() => undefined);
  }
}

export async function cancelNoteReminder(noteId: string): Promise<void> {
  saveReminders(listReminders().filter((r) => r.noteId !== noteId));
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: hashToInt(noteId) }] });
    } catch {
      // ignore
    }
  }
}

export function popDueReminders(nowMs = Date.now()): NoteReminder[] {
  const list = listReminders();
  const due: NoteReminder[] = [];
  let changed = false;
  const updated = list.map((r) => {
    if (!r.fired && new Date(r.remindAt).getTime() <= nowMs) {
      due.push(r);
      changed = true;
      return { ...r, fired: true };
    }
    return r;
  });
  if (changed) {
    saveReminders(updated);
  }
  return due;
}
