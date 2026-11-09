import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, User, ShieldCheck, KeyRound, ArrowRight, Eye, EyeOff } from 'lucide-react';

type ModoAuth = 'login' | 'registro' | 'recuperar';

export default function AuthView() {
  const {
    iniciarSesion,
    iniciarComoPruebaLocal,
    registrarse,
    solicitarCodigoRecuperacion,
    recuperarContrasena,
  } = useAuth();

  const [modo, setModo] = useState<ModoAuth>('login');
  const [error, setError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  // Formulario Login
  const [loginIdentificador, setLoginIdentificador] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);

  // Formulario Registro
  const [regNombre, setRegNombre] = useState('');
  const [regApellido, setRegApellido] = useState('');
  const [regUsuario, setRegUsuario] = useState('');
  const [regCorreo, setRegCorreo] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');

  // Formulario Recuperación en Dos Pasos (P0-2)
  const [pasoRecuperar, setPasoRecuperar] = useState<1 | 2>(1);
  const [recCorreo, setRecCorreo] = useState('');
  const [recCodigo, setRecCodigo] = useState('');
  const [recNuevaPassword, setRecNuevaPassword] = useState('');
  const [recNuevaPasswordConfirm, setRecNuevaPasswordConfirm] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMensajeExito(null);
    setCargando(true);

    try {
      const res = await iniciarSesion(loginIdentificador, loginPassword);
      if (!res.success) {
        setError(res.error || 'Credenciales inválidas.');
      }
    } finally {
      setCargando(false);
    }
  }

  async function handleEntrarComoPruebaLocal() {
    setError(null);
    setMensajeExito(null);
    setCargando(true);

    try {
      const res = await iniciarComoPruebaLocal();
      if (!res.success) {
        setError(res.error || 'No se pudo iniciar sesión con la cuenta de prueba.');
      }
    } finally {
      setCargando(false);
    }
  }

  async function handleRegistro(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMensajeExito(null);

    if (!regPassword || regPassword.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (regPassword !== regPasswordConfirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setCargando(true);
    try {
      const res = await registrarse({
        nombre: regNombre,
        apellido: regApellido,
        usuario: regUsuario,
        correo: regCorreo,
        contrasena: regPassword,
      });

      if (!res.success) {
        setError(res.error || 'No se pudo completar el registro.');
      }
    } finally {
      setCargando(false);
    }
  }

  async function handleSolicitarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMensajeExito(null);
    setCargando(true);

    try {
      const res = await solicitarCodigoRecuperacion(recCorreo);
      if (!res.success) {
        setError(res.error || 'No se pudo generar el código.');
      } else {
        setPasoRecuperar(2);
        setMensajeExito('Si el correo está registrado, se ha enviado un código de verificación de 6 dígitos.');
      }
    } finally {
      setCargando(false);
    }
  }

  async function handleRecuperar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMensajeExito(null);

    if (!recNuevaPassword || recNuevaPassword.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (recNuevaPassword !== recNuevaPasswordConfirm) {
      setError('Las nuevas contraseñas no coinciden.');
      return;
    }

    setCargando(true);
    try {
      const res = await recuperarContrasena(recCorreo, recCodigo, recNuevaPassword);

      if (!res.success) {
        setError(res.error || 'No se pudo restablecer la contraseña.');
      } else {
        setMensajeExito('Contraseña restablecida exitosamente. Ya puedes iniciar sesión.');
        setModo('login');
        setPasoRecuperar(1);
        setLoginIdentificador(recCorreo);
        setLoginPassword(recNuevaPassword);
      }
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center items-center px-4 py-8 sm:px-6 antialiased">
      <div className="w-full max-w-md space-y-6">
        {/* Cabecera de la Marca */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center p-2 rounded-2xl bg-card border border-slate-200/80 shadow-xs mb-1">
            <img src="/logo.svg" alt="kontia" className="w-14 h-14 rounded-xl object-cover shadow-2xs" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-primary lowercase">kontia</h1>
          <p className="text-xs font-semibold text-muted max-w-xs mx-auto">
            Control inteligente de cobros, deudas y tarjetas bancarias offline-first
          </p>
        </div>

        {/* Tarjeta Principal de Autenticación */}
        <div className="bg-card rounded-3xl border border-slate-200/80 shadow-xl p-6 sm:p-8 backdrop-blur-md">
          {/* Selector de Pestañas (si no está en modo recuperación) */}
          {modo !== 'recuperar' ? (
            <div className="grid grid-cols-2 p-1 bg-slate-100/90 rounded-2xl border border-slate-200/60 mb-6">
              <button
                type="button"
                onClick={() => {
                  setModo('login');
                  setError(null);
                }}
                className={`py-2 text-xs font-bold rounded-xl transition ${
                  modo === 'login'
                    ? 'bg-white text-primary shadow-2xs'
                    : 'text-muted hover:text-primary'
                }`}
              >
                Iniciar Sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setModo('registro');
                  setError(null);
                }}
                className={`py-2 text-xs font-bold rounded-xl transition ${
                  modo === 'registro'
                    ? 'bg-white text-primary shadow-2xs'
                    : 'text-muted hover:text-primary'
                }`}
              >
                Crear Cuenta
              </button>
            </div>
          ) : (
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-primary">Recuperar Contraseña</h2>
                <p className="text-[11px] text-muted">
                  {pasoRecuperar === 1 ? 'Paso 1: Solicitar código de verificación' : 'Paso 2: Confirmar código y nueva contraseña'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModo('login');
                  setError(null);
                  setPasoRecuperar(1);
                }}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition"
              >
                Volver a Iniciar Sesión
              </button>
            </div>
          )}

          {/* Avisos de Alerta y Éxito */}
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200/80 text-xs font-medium text-status-danger animate-fade-in">
              {error}
            </div>
          )}
          {mensajeExito && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-xs font-medium text-status-success animate-fade-in">
              {mensajeExito}
            </div>
          )}

          {/* 1. VISTA DE INICIO DE SESIÓN */}
          {modo === 'login' && (
            <div className="space-y-4">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Usuario o Correo *</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-muted absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={loginIdentificador}
                      onChange={(e) => setLoginIdentificador(e.target.value)}
                      placeholder="Tu usuario o correo"
                      className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-primary">Contraseña *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setModo('recuperar');
                        setPasoRecuperar(1);
                        setError(null);
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3" />
                    <input
                      type={verPassword ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setVerPassword(!verPassword)}
                      className="absolute right-3 top-3 text-muted hover:text-primary transition"
                    >
                      {verPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={cargando}
                  className="w-full py-2.5 rounded-xl bg-primary text-white font-bold text-xs sm:text-sm hover:bg-slate-800 transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>{cargando ? 'Verificando...' : 'Entrar a mi Cuenta'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Acceso rápido a Cuenta de Prueba Local */}
              <div className="pt-2 border-t border-slate-100">
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary">Cuenta de Prueba (Solo Local)</span>
                    <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-semibold">Offline</span>
                  </div>
                  <p className="text-[11px] text-muted leading-tight">
                    Cuenta preconfigurada que funciona únicamente en este dispositivo:
                    <span className="block mt-1 font-mono text-[11px] text-slate-700">
                      Usuario: <strong>prueba</strong> | Clave: <strong>prueba</strong>
                    </span>
                  </p>
                  <button
                    type="button"
                    disabled={cargando}
                    onClick={handleEntrarComoPruebaLocal}
                    className="w-full py-2 px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-primary text-xs font-bold transition shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span>Entrar con Cuenta de Prueba Local</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. VISTA DE REGISTRO */}
          {modo === 'registro' && (
            <form onSubmit={handleRegistro} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Nombre *</label>
                  <input
                    type="text"
                    required
                    value={regNombre}
                    onChange={(e) => setRegNombre(e.target.value)}
                    placeholder="Ej. Carlos"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Apellido *</label>
                  <input
                    type="text"
                    required
                    value={regApellido}
                    onChange={(e) => setRegApellido(e.target.value)}
                    placeholder="Ej. Mendoza"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Nombre de Usuario *</label>
                <div className="relative">
                  <User className="w-4 h-4 text-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={regUsuario}
                    onChange={(e) => setRegUsuario(e.target.value.replace(/\s+/g, ''))}
                    placeholder="ej. carlosmendoza"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium lowercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-primary mb-1">Correo Electrónico *</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={regCorreo}
                    onChange={(e) => setRegCorreo(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                  />
                </div>
                <p className="text-[10px] text-muted mt-0.5">Se usará para recuperar tu contraseña con código de un solo uso.</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Contraseña *</label>
                  <input
                    type="password"
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Confirmar *</label>
                  <input
                    type="password"
                    required
                    value={regPasswordConfirm}
                    onChange={(e) => setRegPasswordConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={cargando}
                className="w-full mt-2 py-2.5 rounded-xl bg-primary text-white font-bold text-xs sm:text-sm hover:bg-slate-800 transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <span>{cargando ? 'Registrando...' : 'Crear Cuenta y Comenzar'}</span>
                <ShieldCheck className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* 3. VISTA DE RECUPERACIÓN DE CONTRASEÑA EN DOS PASOS (P0-2) */}
          {modo === 'recuperar' && (
            <div className="space-y-4">
              {pasoRecuperar === 1 ? (
                <form onSubmit={handleSolicitarCodigo} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-primary mb-1">
                      Correo Electrónico Registrado *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-muted absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        value={recCorreo}
                        onChange={(e) => setRecCorreo(e.target.value)}
                        placeholder="tu@correo.com"
                        className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                      />
                    </div>
                    <p className="text-[10px] text-muted mt-1">
                      Te enviaremos un código de verificación de 6 dígitos con vigencia de 15 minutos para comprobar el acceso a tu cuenta.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={cargando}
                    className="w-full mt-2 py-2.5 rounded-xl bg-primary text-white font-bold text-xs sm:text-sm hover:bg-slate-800 transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <span>{cargando ? 'Generando código...' : 'Solicitar Código de Verificación'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRecuperar} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-primary mb-1">
                      Código de Verificación (6 dígitos) *
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-muted absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={recCodigo}
                        onChange={(e) => setRecCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="w-full pl-9 pr-3 py-2 text-base font-bold tracking-widest font-mono rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary text-center"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-primary mb-1">Nueva Contraseña *</label>
                      <input
                        type="password"
                        required
                        value={recNuevaPassword}
                        onChange={(e) => setRecNuevaPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-primary mb-1">Confirmar Nueva *</label>
                      <input
                        type="password"
                        required
                        value={recNuevaPasswordConfirm}
                        onChange={(e) => setRecNuevaPasswordConfirm(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={cargando}
                    className="w-full mt-2 py-2.5 rounded-xl bg-primary text-white font-bold text-xs sm:text-sm hover:bg-slate-800 transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{cargando ? 'Restableciendo...' : 'Restablecer Contraseña'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPasoRecuperar(1)}
                    className="w-full text-center text-xs text-muted hover:text-primary transition"
                  >
                    ¿No recibiste el código? Solicitar uno nuevo
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Nota de Privacidad y PWA */}
        <p className="text-center text-[11px] text-muted">
          Tu sesión se mantiene segura y persistente en tu dispositivo hasta que decidas cerrar sesión.
        </p>
      </div>
    </div>
  );
}
