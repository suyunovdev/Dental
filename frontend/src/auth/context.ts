import { createContext } from 'react';
import type { LoginDto, Me } from '@/api/auth';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthState {
  status: AuthStatus;
  user: Me | null;
  /** Xodim o'zi "Chiqish" ni bosgan: /login ga `next` siz o'tiladi. */
  loggedOut: boolean;
  login: (dto: LoginDto) => Promise<Me>;
  logout: () => Promise<void>;
  /** /auth/me ni qayta o'qiydi (masalan, parol almashtirilgandan keyin). */
  reloadUser: () => Promise<Me>;
}

export const AuthContext = createContext<AuthState | null>(null);
