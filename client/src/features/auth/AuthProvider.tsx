import { createContext, useContext, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiRequestError } from '@/api/client';
import {
  getMe,
  login as loginRequest,
  logout as logoutRequest,
  type CurrentUser,
  type LoginInput,
} from '@/api/auth';

const ME_KEY = ['auth', 'me'] as const;

type AuthContextValue = {
  /** The logged-in user, or null when logged out. */
  user: CurrentUser | null;
  /** True only while checking the login on first page load. */
  isLoading: boolean;
  login: (input: LoginInput) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  isLoggingIn: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  // On page load, ask the server who is logged in. A 401 just means "logged out".
  const { data, isLoading } = useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await getMe();
      } catch (err) {
        if (err instanceof ApiRequestError && err.status === 401) return null;
        throw err;
      }
    },
    retry: false,
    staleTime: Infinity,
  });

  const loginMutation = useMutation({
    mutationFn: loginRequest,
    onSuccess: (user) => queryClient.setQueryData(ME_KEY, user),
  });

  const logout = async () => {
    try {
      await logoutRequest();
    } finally {
      // Mark the user as logged out, then drop every other cached screen's data.
      queryClient.setQueryData(ME_KEY, null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
    }
  };

  const value: AuthContextValue = {
    user: data ?? null,
    isLoading,
    login: loginMutation.mutateAsync,
    logout,
    isLoggingIn: loginMutation.isPending,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Use inside any component: const { user, logout } = useAuth(); */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}