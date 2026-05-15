import { useEffect, useState } from 'react';
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Receipt, FileBarChart, Package, AlertTriangle, LogOut, FileText, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Session } from '@supabase/supabase-js';

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const demoUser = localStorage.getItem('demo_user');
    if (demoUser) {
      // Mock session for demo
      setSession({ user: { email: demoUser } } as unknown as Session);
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
      if (!session) {
        navigate('/login');
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const isDemo = localStorage.getItem('demo_user');
      if (isDemo) return;

      setSession(session);
      if (!session) {
        navigate('/login');
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const handleLogout = async () => {
    if (localStorage.getItem('demo_user')) {
      localStorage.removeItem('demo_user');
      setSession(null);
      navigate('/login');
      return;
    }
    await supabase.auth.signOut();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!session) return null;

  const navItems = [
    { href: '/', label: 'Buy (Stock IN)', icon: LayoutDashboard },
    { href: '/billing', label: 'Sell (Invoice)', icon: Receipt },
    { href: '/bills', label: 'Sales Bills', icon: FileBarChart },
    { href: '/gst-stock', label: 'GST Stock In', icon: Package },
    { href: '/gst-bills', label: 'GST Bills', icon: FileText },
    { href: '/gst-report', label: 'GST Report', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20 selection:text-primary">
      {!isSupabaseConfigured && (
        <div className="bg-amber-100 border-b border-amber-200 text-amber-900 px-4 py-3 flex items-center justify-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          <span className="font-medium text-sm">
            Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.
          </span>
        </div>
      )}
      <header className="sticky top-0 z-50 w-full border-b border-border/60 bg-background/80 backdrop-blur-md print:hidden">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2 font-bold text-xl text-primary tracking-tight">
            <Package className="h-6 w-6" />
            <span>ASWIN ASSOCIATES</span>
          </div>
          <div className="flex items-center space-x-6">
            <nav className="flex space-x-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    className={cn(
                      "flex items-center space-x-2 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="w-px h-6 bg-border/60 mx-2" />
            <button
              onClick={handleLogout}
              className="flex items-center space-x-2 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>
      <main className="container mx-auto px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
