import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { TrendingUp, CreditCard } from 'lucide-react';
import { inicializarCategoriasPorDefecto } from './db';
import DashboardView from './views/DashboardView';
import ClienteDetalleView from './views/ClienteDetalleView';
import PortalPublicoView from './views/PortalPublicoView';
import TarjetasView from './views/TarjetasView';

function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const esPortal = location.pathname.startsWith('/portal');

  if (esPortal) {
    return <main>{children}</main>;
  }

  const navLinks = [
    { to: '/', label: 'Dashboard', icon: TrendingUp },
    { to: '/tarjetas', label: 'Tarjetas', icon: CreditCard },
  ];

  return (
    <div className="min-h-screen bg-background text-primary flex flex-col justify-between">
      <header className="bg-card border-b border-border sticky top-0 z-20 px-4 py-3 sm:px-6 safe-top shadow-xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary text-white font-bold flex items-center justify-center text-xs">
              FC
            </div>
            <div>
              <h1 className="text-base font-bold text-primary leading-tight">FinanzasControl</h1>
              <p className="text-[10px] text-muted">Gestión de Cobros & Tarjetas PWA</p>
            </div>
          </Link>

          <nav className="hidden sm:flex items-center gap-4 text-xs font-semibold">
            {navLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={`px-3 py-1.5 rounded-lg transition ${
                  location.pathname === l.to
                    ? 'bg-slate-100 text-primary'
                    : 'text-muted hover:text-primary hover:bg-slate-50'
                }`}
              >
                {l.label}
              </Link>
            ))}
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-status-success">
              Offline Ready
            </span>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 flex-1">{children}</main>

      {/* Bottom Nav para Móviles (PWA) */}
      <nav className="sm:hidden bg-card border-t border-border sticky bottom-0 z-30 safe-bottom shadow-lg">
        <div className="grid grid-cols-2 py-1.5">
          {navLinks.map((l) => {
            const Icon = l.icon;
            const activo = location.pathname === l.to;
            return (
              <Link
                key={l.to}
                to={l.to}
                className={`flex flex-col items-center py-1 text-[11px] font-medium transition ${
                  activo ? 'text-primary font-bold' : 'text-muted hover:text-primary'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                {l.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  useEffect(() => {
    inicializarCategoriasPorDefecto();
  }, []);

  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardView />} />
          <Route path="/clientes/:id" element={<ClienteDetalleView />} />
          <Route path="/tarjetas" element={<TarjetasView />} />
          <Route path="/portal/:token" element={<PortalPublicoView />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
