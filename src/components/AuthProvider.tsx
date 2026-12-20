'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';

type UserProfile = {
  id: string;
  fullName: string;
  email: string;
  role: 'admin' | 'sales';
};

const AuthContext = createContext<{
  profile: UserProfile | null;
  loading: boolean;
}>({ profile: null, loading: true });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const loadSession = async () => {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        setProfile(null);
        setLoading(false);
        if (pathname !== '/login' && pathname !== '/') {
          router.replace('/login');
        }
        return;
      }

      const { data } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();

      const role = (data?.role || user.user_metadata?.role || 'sales') as 'admin' | 'sales';
      const fullName =
        data?.full_name ||
        user.user_metadata?.full_name ||
        user.email?.split('@')[0] ||
        'User';

      setProfile({
        id: user.id,
        fullName,
        email: user.email || '',
        role,
      });
      setLoading(false);

      // បើ Sales ព្យាយាមចូល /admin → បញ្ជូនទៅ /sales ភ្លាម
      if (pathname.startsWith('/admin') && role !== 'admin') {
        router.replace('/sales');
      }
    };

    loadSession();
  }, [pathname, router]);

  return (
    <AuthContext.Provider value={{ profile, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);