import { useState, useEffect } from 'react';
import { Download, Share, PlusSquare, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [esIOS, setEsIOS] = useState(false);
  const [esStandalone, setEsStandalone] = useState(true);
  const [visible, setVisible] = useState(false);
  const [estaOffline, setEstaOffline] = useState(!navigator.onLine);

  useEffect(() => {
    // Detectar si ya está instalada como PWA standalone
    const standaloneMode =
      (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
      ('standalone' in window.navigator && (window.navigator as unknown as { standalone: boolean }).standalone === true);
    setEsStandalone(standaloneMode);

    // Si ya está instalada, no mostrar aviso de instalación
    if (standaloneMode) return;

    // Verificar si el usuario ya cerró el aviso en esta sesión
    const avisoOculto = sessionStorage.getItem('kontia_pwa_dismissed');
    if (avisoOculto) return;

    // Detectar iOS / iPadOS
    const ua = window.navigator.userAgent;
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
    setEsIOS(isIOSDevice);

    if (isIOSDevice) {
      // En iOS Safari mostramos el banner guiado después de 3 segundos
      const timer = setTimeout(() => setVisible(true), 3000);
      return () => clearTimeout(timer);
    }

    // En Android / Chromium escuchamos beforeinstallprompt
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Escuchar estado de conexión de red offline / online
  useEffect(() => {
    const handleOnline = () => setEstaOffline(false);
    const handleOffline = () => setEstaOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleInstalar = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choiceResult = await deferredPrompt.userChoice;
    if (choiceResult.outcome === 'accepted') {
      setVisible(false);
    }
    setDeferredPrompt(null);
  };

  const handleCerrar = () => {
    setVisible(false);
    sessionStorage.setItem('kontia_pwa_dismissed', 'true');
  };

  return (
    <>
      {/* Banner de estado offline cuando no hay internet */}
      {estaOffline && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-amber-500 text-slate-950 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm safe-top">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Modo sin conexión activo. Tus registros se sincronizan automáticamente en tu dispositivo.</span>
        </div>
      )}

      {/* Banner flotante de instalación PWA para iOS y Navegadores */}
      {!esStandalone && visible && (
        <div className="fixed bottom-20 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-40 bg-slate-900/95 text-white p-4 rounded-2xl shadow-2xl border border-slate-700/80 backdrop-blur-md animate-fade-in">
          <div className="flex items-start gap-3">
            <img
              src="/logo.svg"
              alt="kontia"
              className="w-11 h-11 rounded-xl shrink-0 shadow-sm border border-white/10"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold tracking-tight text-white">Instalar kontia</h3>
                <button
                  type="button"
                  onClick={handleCerrar}
                  className="text-slate-400 hover:text-white p-1 rounded-lg transition"
                  aria-label="Cerrar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                {esIOS
                  ? 'Añade la app a tu pantalla de inicio para acceder sin conexión y a pantalla completa:'
                  : 'Instala la aplicación en tu dispositivo para un acceso rápido y seguro sin conexión.'}
              </p>

              {esIOS ? (
                <div className="mt-2.5 p-2 rounded-xl bg-slate-800/90 border border-slate-700 text-[11px] text-slate-200 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sky-400">1.</span>
                    <span>
                      Pulsa el botón <strong>Compartir</strong>{' '}
                      <Share className="w-3.5 h-3.5 inline text-sky-400 mx-0.5" /> en la barra de Safari.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sky-400">2.</span>
                    <span>
                      Selecciona <strong>Añadir a pantalla de inicio</strong>{' '}
                      <PlusSquare className="w-3.5 h-3.5 inline text-emerald-400 mx-0.5" />.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleInstalar}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs transition shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Instalar Aplicación</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCerrar}
                    className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white transition"
                  >
                    Ahora no
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
