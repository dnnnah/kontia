import { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, CreditCard, User, LogOut } from 'lucide-react';
import { inicializarCategoriasPorDefecto, asegurarCuentaPruebaLocal } from './db';
import { AuthProvider, useAuth } from './context/AuthContext';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import UsuarioModal from './components/UsuarioModal';
import ConfirmModal from './components/ConfirmModal';
import AuthView from './views/AuthView';

const DashboardView = lazy(() => import('./views/DashboardView'));
const ClienteDetalleView = lazy(() => import('./views/ClienteDetalleView'));
const PortalPublicoView = lazy(() => import('./views/PortalPublicoView'));
const TarjetasView = lazy(() => import('./views/TarjetasView'));

function Navbar() {
  const location = useLocation();
  const esPortal = location.pathname.startsWith('/portal');
  const { usuarioActual, cerrarSesion } = useAuth();
  const [modalUsuarioOpen, setModalUsuarioOpen] = useState(false);
  const [modalCerrarSesionOpen, setModalCerrarSesionOpen] = useState(false);

  if (esPortal || !usuarioActual) return null;

  const navLinks = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/tarjetas', label: 'Tarjetas', icon: CreditCard },
  ];

  const handleCerrarSesion = () => {
    setModalCerrarSesionOpen(true);
  };

  return (
    <>
      {/* Top Header para Escritorio y Móvil con espacio superior holgado (safe-top adaptado) */}
      <header className="bg-card/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 px-4 pt-10 pb-4 sm:px-8 sm:pt-6 sm:pb-4 safe-top shadow-2xs">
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

            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={() => setModalUsuarioOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-primary hover:border-slate-300 transition shadow-2xs cursor-pointer"
                title={`Configurar cuenta: @${usuarioActual.usuario || usuarioActual.nombre}`}
              >
                <User className="w-3.5 h-3.5 text-primary" />
                <span>{usuarioActual.nombre} {usuarioActual.apellido || ''}</span>
              </button>

              <button
                type="button"
                onClick={handleCerrarSesion}
                className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition cursor-pointer"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Botones móviles en la cabecera superior */}
          <div className="flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModalUsuarioOpen(true)}
              className="p-1.5 text-slate-700 hover:text-primary rounded-lg hover:bg-slate-100 transition"
              title="Mi cuenta"
            >
              <User className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleCerrarSesion}
              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
              title="Cerrar sesión"
            >
              <LogOut className="w-5 h-5" />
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
            title="Mi cuenta"
          >
            <div className="p-1 rounded-lg">
              <User className="w-5 h-5" />
            </div>
            <span className="mt-0.5 truncate max-w-[80px]">
              Cuenta
            </span>
          </button>
        </div>
      </nav>

      <UsuarioModal
        isOpen={modalUsuarioOpen}
        onClose={() => setModalUsuarioOpen(false)}
        usuarioActual={usuarioActual}
      />

      <ConfirmModal
        isOpen={modalCerrarSesionOpen}
        onClose={() => setModalCerrarSesionOpen(false)}
        onConfirm={() => {
          setModalCerrarSesionOpen(false);
          cerrarSesion();
        }}
        titulo="Cerrar Sesión"
        mensaje="¿Estás seguro de que deseas cerrar tu sesión en este dispositivo?"
        textoConfirmar="Cerrar Sesión"
        variante="primario"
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
      {!esPortal && <PWAInstallPrompt />}
    </div>
  );
}

function RouteLoadingFallback() {
  return (
    <div className="min-h-[40vh] flex flex-col items-center justify-center p-4">
      <img src="/logo.svg" alt="kontia" className="w-10 h-10 rounded-xl animate-pulse mb-2" />
      <p className="text-xs font-semibold text-muted">Cargando...</p>
    </div>
  );
}

function AppGate() {
  const location = useLocation();
  const esPortal = location.pathname.startsWith('/portal');
  const { usuarioActual, cargando } = useAuth();

  // El portal de clientes siempre es accesible públicamente sin inicio de sesión
  if (esPortal) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/portal/:token" element={<PortalPublicoView />} />
        </Routes>
      </Suspense>
    );
  }

  // Pantalla de carga mientras se restaura la sesión persistente de localStorage
  if (cargando) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <img src="/logo.svg" alt="kontia" className="w-12 h-12 rounded-xl animate-pulse mb-3" />
        <p className="text-xs font-semibold text-muted">Iniciando kontia...</p>
      </div>
    );
  }

  // Si no hay usuario registrado o con sesión activa, el registro / login es obligatorio
  if (!usuarioActual) {
    return <AuthView />;
  }

  return (
    <Layout>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<DashboardView />} />
          <Route path="/clientes/:id" element={<ClienteDetalleView />} />
          <Route path="/tarjetas" element={<TarjetasView />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

export default function App() {
  useEffect(() => {
    inicializarCategoriasPorDefecto();
    asegurarCuentaPruebaLocal().catch(() => {});

    // Sincronización inicial y al recuperar conexión a internet
    const sync = () => {
      import('./services/syncService').then(({ sincronizarConNube }) => {
        sincronizarConNube().catch(() => {});
      });
    };

    sync();

    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <AppGate />
      </BrowserRouter>
    </AuthProvider>
  );
}
