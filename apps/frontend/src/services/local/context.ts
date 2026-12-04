import type { MediaStore } from '../../data/media';
import { getMedia, getVault } from '../../data/store';
import { currentUserId } from '../../data/session';
import type { LocalVault } from '../../data/vault';

/**
 * Wiring shared by the local service implementations.
 *
 * The React components never see this: they call `noteService.getAll(...)` with
 * exactly the same signature as before, and this module assembles the same
 * dependencies the HTTP layer used to provide implicitly (auth token -> user id,
 * server storage -> local media store).
 */

export interface ServiceContext {
  vault: LocalVault;
  media: MediaStore;
  userId: string;
}

export async function connect(): Promise<ServiceContext> {
  const userId = currentUserId();
  if (!userId) throw new Error('You are not signed in');

  const [vault, media] = await Promise.all([getVault(), Promise.resolve(getMedia())]);
  return { vault, media, userId };
}

/** For calls that happen before/without a session (login, registration). */
export async function connectAnonymous(): Promise<{ vault: LocalVault; media: MediaStore }> {
  const [vault, media] = await Promise.all([getVault(), Promise.resolve(getMedia())]);
  return { vault, media };
}
