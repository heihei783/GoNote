import { guessMime, mediaKey } from '../../data/media';
import type { AuthResponse, LoginRequest, RegisterRequest, UpdateProfileRequest, User } from '../../types';
import { clearSession, writeSession } from '../../data/session';
import { connect, connectAnonymous } from './context';
import { toUser } from './mappers';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/**
 * Local accounts.
 *
 * There is no server to authenticate against: `register` creates the account row
 * (PBKDF2 hash + salt, never the password), `login` verifies it, and both hand
 * back an opaque token that AuthContext stores next to the user - the same
 * contract the HTTP version had.
 */
export const authService = {
  async login(data: LoginRequest): Promise<AuthResponse> {
    const { vault, media } = await connectAnonymous();
    const { userId, token } = await vault.login(data.email, data.password);
    const row = await vault.getUser(userId);
    if (!row) throw new Error('Invalid email or password');
    const user = await toUser(row, media);
    writeSession(token, user);
    return { token, user };
  },

  async register(data: RegisterRequest): Promise<AuthResponse> {
    const { vault, media } = await connectAnonymous();
    const { userId, token } = await vault.register(data.email, data.password);
    const row = await vault.getUser(userId);
    if (!row) throw new Error('Failed to create account');
    const user = await toUser(row, media);
    writeSession(token, user);
    return { token, user };
  },

  async getProfile(): Promise<User> {
    const { vault, media, userId } = await connect();
    const row = await vault.getUser(userId);
    if (!row) throw new Error('User not found');
    return toUser(row, media);
  },

  async updateProfile(data: UpdateProfileRequest): Promise<User> {
    const { vault, media, userId } = await connect();
    const row = await vault.updateUser(userId, {
      first_name: data.first_name ?? null,
      last_name: data.last_name ?? null,
      bio: data.bio ?? null,
    });
    const user = await toUser(row, media);
    // Keep the cached session in sync so a reload shows the new name.
    const token = localStorage.getItem('token');
    if (token) writeSession(token, user);
    return user;
  },

  async uploadAvatar(file: File): Promise<{ avatar_url: string }> {
    if (file.size > MAX_AVATAR_BYTES) {
      throw new Error('Avatar is larger than 5MB');
    }
    const { vault, media, userId } = await connect();
    const mime = guessMime(file);
    const key = mediaKey(`avatars/${userId}`, mime, file.name);
    await media.putFile(key, file);
    const row = await vault.setAvatar(userId, key);
    const avatarUrl = row.avatar_url ? await media.resolve(row.avatar_url) : '';
    return { avatar_url: avatarUrl };
  },

  /** Sign out: the vault stays on the device, only the session is dropped. */
  logout(): void {
    clearSession();
  },
};
