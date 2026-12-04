import api from '../../lib/api';
import type { AuthResponse, LoginRequest, RegisterRequest, UpdateProfileRequest, User } from '../../types';

/** HTTP implementation - talks to `apps/backend` (`VITE_STORAGE_MODE=remote`). */
export const authService = {
  async login(data: LoginRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/login', data);
    return response.data;
  },

  async register(data: RegisterRequest): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/register', data);
    return response.data;
  },

  async getProfile(): Promise<User> {
    const response = await api.get<User>('/user/profile');
    return response.data;
  },

  async updateProfile(data: UpdateProfileRequest): Promise<User> {
    const response = await api.put<User>('/user/profile', data);
    return response.data;
  },

  async uploadAvatar(file: File): Promise<{ avatar_url: string }> {
    const formData = new FormData();
    formData.append('avatar', file);
    const response = await api.post<{ avatar_url: string }>('/user/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  /** No server endpoint exists for this; the caller clears the client session. */
  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },
};
