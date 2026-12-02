import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { User } from '@supabase/supabase-js';

interface AuthContextType {
  user: User | null;
  guestUser: boolean;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleIdToken: (token: string, nonce?: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  enterAsGuest: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [guestUser, setGuestUser] = useState<boolean>(() => {
    return localStorage.getItem('cra_guest_session') === 'true';
  });
  const [loading, setLoading] = useState(!isSupabaseConfigured ? false : true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        setGuestUser(false);
        localStorage.removeItem('cra_guest_session');
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    if (!isSupabaseConfigured) {
      alert('Supabase 키가 설정되지 않아 게스트 모드로 로그인합니다.');
      enterAsGuest();
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });
    if (error) {
      console.error('Google Sign In Error:', error.message);
      alert('Google 로그인 처리 중 오류 발생: ' + error.message);
    }
  };

  const enterAsGuest = () => {
    setGuestUser(true);
    localStorage.setItem('cra_guest_session', 'true');
  };

  const signInWithGoogleIdToken = async (token: string, nonce?: string): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured) {
      enterAsGuest();
      return {};
    }
    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token,
      ...(nonce ? { nonce } : {}),
    });
    if (error) {
      console.error('Google ID Token Sign In Error:', error.message);
      return { error: error.message };
    }
    return {};
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setGuestUser(false);
    localStorage.removeItem('cra_guest_session');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        guestUser,
        loading,
        signInWithGoogle,
        signInWithGoogleIdToken,
        signOut,
        enterAsGuest,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
