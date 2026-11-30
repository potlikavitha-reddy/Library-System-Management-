import { createContext, useContext, useEffect, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  updatePassword: (newPassword: string) => Promise<{ error: any }>;
  deleteAccount: () => Promise<{ error: any }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const localSession = restoreLocalSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session) {
          setSession(session);
          setUser(session.user);
          setLoading(false);
        }
      }
    );

    const sessionPromise = supabase.auth.getSession();
    const timeoutPromise = new Promise<{ data: { session: null } }>((resolve) => {
      window.setTimeout(() => resolve({ data: { session: null } }), 3000);
    });

    Promise.race([sessionPromise, timeoutPromise])
      .then(({ data }) => {
        if (data.session) {
          setSession(data.session);
          setUser(data.session.user);
        } else if (localSession) {
          setSession(localSession);
          setUser(localSession.user);
        }
      })
      .catch(() => {
        if (localSession) {
          setSession(localSession);
          setUser(localSession.user);
        }
      })
      .finally(() => setLoading(false));

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, fullName: string) => {
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const { error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
          data: { full_name: fullName.trim() },
        },
      });

      if (!error) {
        toast.success('Account created successfully!');
        navigate('/');
        return { error };
      }

      if (!isNetworkError(error)) {
        toast.error(error.message);
        return { error };
      }
      throw error;
    } catch (caughtError) {
      if (!isNetworkError(caughtError)) {
        toast.error(String(caughtError?.message || caughtError));
        return { error: caughtError };
      }

      const accounts = getLocalAccounts();
      if (accounts.some((account) => account.email.toLowerCase() === normalizedEmail)) {
        const error = { message: 'An account with this email already exists.' };
        toast.error(error.message);
        return { error };
      }

      const account = { email: normalizedEmail, password, fullName: fullName.trim() || normalizedEmail };
      saveLocalAccounts([...accounts, account]);
      localStorage.setItem(LOCAL_SESSION_KEY, normalizedEmail);

      const localSession = createLocalSession(account);
      setSession(localSession);
      setUser(localSession.user);
      toast.success('Account created and signed in locally!');
      navigate('/');
      return { error: null };
    }
  };

  const signIn = async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (!error) {
        localStorage.removeItem(LOCAL_SESSION_KEY);
        toast.success('Logged in successfully!');
        navigate('/');
        return { error };
      }

      if (!isNetworkError(error)) {
        toast.error(error.message);
        return { error };
      }
      throw error;
    } catch (caughtError) {
      if (!isNetworkError(caughtError)) {
        toast.error(String(caughtError?.message || caughtError));
        return { error: caughtError };
      }

      const account = getLocalAccounts().find(
        (item) => item.email.toLowerCase() === normalizedEmail && item.password === password
      );

      if (!account) {
        const error = { message: 'Invalid local email or password.' };
        toast.error(error.message);
        return { error };
      }

      localStorage.setItem(LOCAL_SESSION_KEY, account.email);
      const localSession = createLocalSession(account);
      setSession(localSession);
      setUser(localSession.user);
      toast.success('Logged in successfully!');
      navigate('/');
      return { error: null };
    }
  };

  const signOut = async () => {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    setUser(null);
    setSession(null);

    try {
      await supabase.auth.signOut();
    } catch {
      // Local sign-out should still succeed when Supabase is unreachable.
    }

    toast.success('Logged out successfully!');
    navigate('/auth');
  };

  const updatePassword = async (newPassword: string) => {
    const localEmail = localStorage.getItem(LOCAL_SESSION_KEY);

    if (localEmail) {
      const accounts = getLocalAccounts();
      const accountIndex = accounts.findIndex(
        (account) => account.email.toLowerCase() === localEmail.toLowerCase()
      );

      if (accountIndex >= 0) {
        accounts[accountIndex] = { ...accounts[accountIndex], password: newPassword };
        saveLocalAccounts(accounts);
        toast.success('Password updated successfully!');
        return { error: null };
      }
    }

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (!error) toast.success('Password updated successfully!');
      else toast.error(error.message);
      return { error };
    } catch (caughtError) {
      const error = { message: 'Could not update password because the authentication server is unavailable.' };
      toast.error(error.message);
      return { error };
    }
  };

  const deleteAccount = async () => {
    const localEmail = localStorage.getItem(LOCAL_SESSION_KEY);

    if (localEmail) {
      const accounts = getLocalAccounts();
      const updatedAccounts = accounts.filter(
        (account) => account.email.toLowerCase() !== localEmail.toLowerCase()
      );
      saveLocalAccounts(updatedAccounts);
      localStorage.removeItem(LOCAL_SESSION_KEY);
      setUser(null);
      setSession(null);
      toast.success('Account deleted successfully!');
      return { error: null };
    }

    try {
      toast.info('Account deletion is currently unavailable from this app');
      return { error: null };
    } finally {
      // No remote delete method is available on the Supabase auth client.
    }
  };

  const LOCAL_ACCOUNTS_KEY = 'library-local-accounts';
  const LOCAL_SESSION_KEY = 'library-local-session';

  interface LocalAccount {
    email: string;
    password: string;
    fullName: string;
  }

  const getLocalAccounts = (): LocalAccount[] => {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_ACCOUNTS_KEY) || '[]');
    } catch {
      return [];
    }
  };

  const saveLocalAccounts = (accounts: LocalAccount[]) => {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  };

  const createLocalUser = (account: LocalAccount): User => ({
    id: `local-${account.email.toLowerCase()}`,
    app_metadata: { provider: 'local' },
    user_metadata: { full_name: account.fullName },
    aud: 'authenticated',
    email: account.email,
    created_at: new Date().toISOString(),
  } as User);

  const createLocalSession = (account: LocalAccount): Session => ({
    access_token: 'local-demo-session',
    refresh_token: 'local-demo-session',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: createLocalUser(account),
  } as Session);

  const restoreLocalSession = (): Session | null => {
    try {
      const storedEmail = localStorage.getItem(LOCAL_SESSION_KEY);
      if (!storedEmail) return null;
      const account = getLocalAccounts().find(
        (item) => item.email.toLowerCase() === storedEmail.toLowerCase()
      );
      return account ? createLocalSession(account) : null;
    } catch {
      return null;
    }
  };

  const isNetworkError = (error: any) => {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('fetch') || message.includes('network') || message.includes('failed') || message.includes('load');
  };

  if (loading) {
    return null;
  }

  return (
    <AuthContext.Provider value={{ user, session, signUp, signIn, signOut, updatePassword, deleteAccount }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
