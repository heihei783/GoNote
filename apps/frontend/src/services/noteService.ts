import { STORAGE_MODE } from '../data/config';
import { noteService as localNoteService } from './local/noteService';
import { noteService as remoteNoteService } from './remote/noteService';

/**
 * Storage switch.
 *
 * `local` (default) runs against the on-device SQLite vault; `remote` keeps the
 * original axios client for the Go API. Both export the same object shape, so
 * components import `noteService` and never learn which one is active.
 */
export const noteService = STORAGE_MODE === 'remote' ? remoteNoteService : localNoteService;
