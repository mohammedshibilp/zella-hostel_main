import api from './api';
import { User, UserRole } from '../types';

export const authService = {
  async login(email: string, password: string) {
    // =========================================================================
    // TEMPORARY FRONTEND-ONLY HARDCODED CREDENTIALS
    // (Active until backend & database are hosted on Railway/Render. Remove once backend is live.)
    // =========================================================================
    const cleanId = (email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();

    // 1. Admin login: username 'admin' or 'admin@zellahostel.com' / pass 'Zella@321'
    if (
      (cleanId === 'admin' || cleanId === 'admin@zellahostel.com') &&
      cleanPass === 'Zella@321'
    ) {
      return {
        access_token: 'temp-mock-token-admin',
        token_type: 'bearer',
        role: 'ADMIN',
        email: 'admin@zellahostel.com',
        user_name: 'Hostel Administrator',
      };
    }

    // 2. Staff login: username 'zella' or 'staff@zellahostel.com' / pass 'Zella@123'
    if (
      (cleanId === 'zella' || cleanId === 'zella@zellahostel.com' || cleanId === 'staff@zellahostel.com') &&
      cleanPass === 'Zella@123'
    ) {
      return {
        access_token: 'temp-mock-token-staff',
        token_type: 'bearer',
        role: 'STAFF',
        email: 'staff@zellahostel.com',
        user_name: 'Zella Staff',
      };
    }

    // Attempt real backend login if credentials are not the temporary mock ones
    const response = await api.post('/auth/login', { email, password });
    return response.data;
  },

  async getCurrentUser(): Promise<User> {
    const token = localStorage.getItem('hostel_token');
    const savedUserStr = localStorage.getItem('hostel_user');

    if (token?.startsWith('temp-mock-token-') && savedUserStr) {
      try {
        return JSON.parse(savedUserStr);
      } catch {
        // fall through
      }
    }

    try {
      const response = await api.get('/auth/me');
      return response.data;
    } catch (err) {
      if (savedUserStr) {
        try {
          return JSON.parse(savedUserStr);
        } catch {
          // fall through
        }
      }
      throw err;
    }
  },

  async changePassword(old_password: string, new_password: string) {
    const token = localStorage.getItem('hostel_token');
    if (token?.startsWith('temp-mock-token-')) {
      return { message: 'Password updated successfully (mock mode)' };
    }
    const response = await api.post('/auth/change-password', { old_password, new_password });
    return response.data;
  },

  async listUsers(): Promise<User[]> {
    const response = await api.get('/auth/users');
    return response.data;
  },

  async createUser(userData: any): Promise<User> {
    const response = await api.post('/auth/users', userData);
    return response.data;
  },
};
