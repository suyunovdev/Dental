import { useContext } from 'react';
import { AuthContext, type AuthState } from './context';

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth faqat AuthProvider ichida ishlaydi');
  return auth;
}
