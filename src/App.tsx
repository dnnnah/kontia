import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, CreditCard, User } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, inicializarCategoriasPorDefecto } from './db';
import DashboardView from './views/DashboardView';
import ClienteDetalleView from './views/ClienteDetalleView';
import PortalPublicoView from './views/PortalPublicoView';
import TarjetasView from './views/TarjetasView';
import UsuarioModal from './components/UsuarioModal';
import PWAInstallPrompt from './components/PWAInstallPrompt';

function Navbar() {
  const location = useLocation();
  const esPortal = location.pathname.startsWith('/portal');
  const usuario = useLiveQuery(() => db.usuarios.toCollection().first(), []);
  const [modalUsuarioOpen, setModalUsuarioOpen] = useState(false);

  if (esPortal) return null;

  const navLinks = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/tarjetas', label: 'Tarjetas', icon: CreditCard },
  ];

  return (
    <>
      {/* Top Header para Escritorio con espacio superior holgado */}
      <header className="bg-card/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 px-4 pt-5 pb-3.5 sm:px-8 sm:pt-6 sm:pb-4 safe-top shadow-2xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group">
            <img
              src="/logo.svg"
              alt="kontia"
              className="w-9 h-9 rounded-xl shadow-xs group-hover:scale-105 transition object-cover border border-slate-200/60"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-primary tracking-tight leading-none lowercase">
                  kontia
                </h1>
                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                  PRO
                </span>
              </div>
              <p className="text-[11px] text-muted font-medium mt-0.5">Control de Cobros & Tarjetas</p>
            </div>
          </Link>

          {/* Enlaces de escritorio y perfil de usuario */}
          <div className="hidden sm:flex items-center gap-3">
            <nav className="flex items-center gap-2 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60">
              {navLinks.map((l) => {
                const Icon = l.icon;
                const activo = location.pathname === l.to;
                return (
                  <Link
                    key={l.to}
                    to={l.to}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      activo
                        ? 'bg-white text-primary shadow-2xs'
                        : 'text-muted hover:text-primary hover:bg-white/50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{l.label}</span>
                  </Link>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setModalUsuarioOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition text-xs font-semibold text-primary shadow-2xs"
              title="Configurar usuario administrador"
            >
              <User className="w-3.5 h-3.5 text-primary" />
              <span>{usuario ? usuario.nombre : 'Registrar Administrador'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Menú de Navegación Inferior para Móviles (PWA Dock) */}
      <nav className="sm:hidden bg-card/95 backdrop-blur-md border-t border-slate-200/80 fixed bottom-0 left-0 right-0 z-40 safe-bottom shadow-lg">
        <div className="grid grid-cols-3 px-4 py-2">
          {navLinks.map((l) => {
            const Icon = l.icon;
            const activo = location.pathname === l.to;
            return (
              <Link
                key={l.to}
                to={l.to}
                className={`flex flex-col items-center py-1 text-[11px] transition ${
                  activo ? 'text-primary font-bold' : 'text-muted hover:text-primary font-medium'
                }`}
              >
                <div className={`p-1 rounded-lg ${activo ? 'bg-slate-100' : ''}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="mt-0.5">{l.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setModalUsuarioOpen(true)}
            className="flex flex-col items-center py-1 text-[11px] text-muted hover:text-primary font-medium transition"
          >
            <div className="p-1 rounded-lg">
              <User className="w-5 h-5" />
            </div>
            <span className="mt-0.5 truncate max-w-[80px]">
              {usuario ? usuario.nombre : 'Usuario'}
            </span>
          </button>
        </div>
      </nav>

      <UsuarioModal
        isOpen={modalUsuarioOpen}
        usuarioActual={usuario}
        onClose={() => setModalUsuarioOpen(false)}
      />
    </>
  );
}

function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const esPortal = location.pathname.startsWith('/portal');

  return (
    <div className="min-h-screen bg-background text-primary flex flex-col justify-between antialiased">
      <Navbar />
      <main className={`max-w-6xl mx-auto w-full px-4 sm:px-8 pt-6 sm:pt-8 flex-1 ${!esPortal ? 'pb-28 sm:pb-12' : 'pb-8'}`}>
        {children}
      </main>
      <PWAInstallPrompt />
    </div>
  );
}

export default function App() {
  useEffect(() => {
    inicializarCategoriasPorDefecto();

    // Sincronización inicial y al recuperar conexión a internet
    const sync = () => {
      import('./services/syncService').then(({ sincronizarConNube }) => {
        sincronizarConNube().catch(() => {});
      });
    };

    // Intentar sincronización inicial
    sync();

    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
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
