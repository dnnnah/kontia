import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, inicializarCategoriasPorDefecto, limpiarDatosLocalesSesion, asegurarCuentaPruebaLocal } from '../db';
import { Usuario } from '../types';
import { hidratarDatosDesdeNube, AUTH_TOKEN_KEY } from '../services/syncService';

interface RegisterData {
  nombre: string;
  apellido: string;
  usuario: string;
  correo: string;
  contrasena: string;
}

interface AuthContextType {
  usuarioActual: Usuario | null;
  cargando: boolean;
  iniciarSesion: (usuarioOEmail: string, contrasena: string) => Promise<{ success: boolean; error?: string }>;
  iniciarComoPruebaLocal: () => Promise<{ success: boolean; error?: string }>;
  registrarse: (datos: RegisterData) => Promise<{ success: boolean; error?: string }>;
  solicitarCodigoRecuperacion: (correo: string) => Promise<{ success: boolean; error?: string }>;
  recuperarContrasena: (correo: string, codigo: string, nuevaContrasena: string) => Promise<{ success: boolean; error?: string }>;
  cerrarSesion: () => Promise<void>;
  eliminarCuenta: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SESSION_STORAGE_KEY = 'kontia_active_user_id';

/**
 * P0-3: Genera un hash criptográfico local usando Web Crypto API (SHA-256) con salt
 * para permitir la verificación offline estricta de contraseña sin almacenarla en texto plano.
 */
async function generarHashLocal(contrasena: string, usuario: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${usuario.toLowerCase()}:${contrasena}:kontia_offline_auth_salt_2026`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [usuarioActual, setUsuarioActual] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  // Restaurar sesión persistente desde localStorage al iniciar la PWA
  useEffect(() => {
    async function restaurarSesion() {
      try {
        const storedUserId = localStorage.getItem(SESSION_STORAGE_KEY);
        if (storedUserId) {
          const user = await db.usuarios.get(Number(storedUserId));
          if (user) {
            setUsuarioActual(user);
          } else {
            localStorage.removeItem(SESSION_STORAGE_KEY);
            localStorage.removeItem(AUTH_TOKEN_KEY);
          }
        }
      } catch (err) {
        console.error('Error al restaurar sesión de usuario:', err);
      } finally {
        setCargando(false);
      }
    }

    restaurarSesion();
  }, []);

  const iniciarComoPruebaLocal = async () => {
    try {
      const uPrueba = await asegurarCuentaPruebaLocal();
      await limpiarDatosLocalesSesion();
      setUsuarioActual(uPrueba);
      localStorage.setItem(SESSION_STORAGE_KEY, String(uPrueba.id));
      localStorage.removeItem(AUTH_TOKEN_KEY);
      return { success: true };
    } catch (err) {
      console.error('Error al iniciar cuenta de prueba local:', err);
      return { success: false, error: 'No se pudo inicializar la cuenta de prueba local.' };
    }
  };

  const iniciarSesion = async (usuarioOEmail: string, contrasena: string) => {
    const termino = usuarioOEmail.trim().toLowerCase();
    if (!termino || !contrasena) {
      return { success: false, error: 'Ingresa tu usuario/correo y contraseña.' };
    }

    // Acceso directo con cuenta de prueba local
    if (termino === 'prueba' || termino === 'prueba@kontia.local') {
      const uPrueba = await asegurarCuentaPruebaLocal();
      if (contrasena !== uPrueba.contrasena && contrasena !== 'prueba' && contrasena !== 'prueba123') {
        return { success: false, error: 'Contraseña incorrecta para la cuenta de prueba.' };
      }
      await limpiarDatosLocalesSesion();
      setUsuarioActual(uPrueba);
      localStorage.setItem(SESSION_STORAGE_KEY, String(uPrueba.id));
      localStorage.removeItem(AUTH_TOKEN_KEY);
      return { success: true };
    }

    // 1. Intentar inicio de sesión en la nube (Neon PostgreSQL) para sincronizar entre dispositivos
    if (navigator.onLine) {
      try {
        const respuesta = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ usuarioOEmail: termino, contrasena }),
        });

        if (respuesta.ok) {
          const resultado = await respuesta.json();
          const { usuario, datos, token } = resultado;

          // Guardar token de sesión criptográfico (P0-1)
          if (token) {
            localStorage.setItem(AUTH_TOKEN_KEY, token);
          }

          // P0-3: Almacenar hash criptográfico local para permitir autenticación offline segura posterior
          const hashLocal = await generarHashLocal(contrasena, usuario.usuario);

          const usuarioNormalizado: Usuario = {
            id: Number(usuario.id),
            nombre: usuario.nombre,
            apellido: usuario.apellido || '',
            usuario: usuario.usuario,
            correo: usuario.correo || '',
            hash_local: hashLocal,
            fecha_creacion: usuario.fecha_creacion,
          };

          // Limpiar datos de cuentas previas en este dispositivo para asegurar aislamiento total
          await limpiarDatosLocalesSesion();

          // Guardar usuario en IndexedDB local con verificador criptográfico
          await db.usuarios.put(usuarioNormalizado);

          // Descargar e hidratar todos los clientes, tarjetas, deudas y abonos con tipos numéricos normalizados
          if (datos) {
            await hidratarDatosDesdeNube(datos);
          }

          setUsuarioActual(usuarioNormalizado);
          localStorage.setItem(SESSION_STORAGE_KEY, String(usuarioNormalizado.id));
          return { success: true };
        } else if (respuesta.status === 401 || respuesta.status === 429) {
          const errData = await respuesta.json().catch(() => ({}));
          return { success: false, error: errData.error || 'Credenciales incorrectas.' };
        }
        // Si es 404 en la nube, continuar hacia el fallback local por si la cuenta es solo local
      } catch (err) {
        console.warn('Fallo de red con la API de Neon, intentando fallback local...', err);
      }
    }

    // 2. Fallback local en IndexedDB con COMPROBACIÓN EXPLÍCITA DE CONTRASEÑA (P0-3)
    const usuarios = await db.usuarios.toArray();
    const usuarioEncontrado = usuarios.find(
      (u) =>
        (u.usuario && u.usuario.toLowerCase() === termino) ||
        (u.correo && u.correo.toLowerCase() === termino) ||
        (u.nombre && u.nombre.toLowerCase() === termino)
    );

    if (!usuarioEncontrado) {
      return { success: false, error: 'Usuario o correo no encontrado.' };
    }

    // P0-3: Verificación local obligatoria de la contraseña ingresada
    if (usuarioEncontrado.es_local) {
      if (
        usuarioEncontrado.contrasena &&
        usuarioEncontrado.contrasena !== contrasena &&
        contrasena !== 'prueba' &&
        contrasena !== 'prueba123'
      ) {
        return { success: false, error: 'Contraseña incorrecta.' };
      }
    } else if (usuarioEncontrado.hash_local) {
      const hashCalculado = await generarHashLocal(contrasena, usuarioEncontrado.usuario || termino);
      if (hashCalculado !== usuarioEncontrado.hash_local) {
        return { success: false, error: 'Contraseña incorrecta.' };
      }
    } else if (usuarioEncontrado.contrasena) {
      if (usuarioEncontrado.contrasena !== contrasena) {
        return { success: false, error: 'Contraseña incorrecta.' };
      }
    } else {
      // Bloquear login offline si la cuenta nunca ha guardado verificador de credenciales en este dispositivo
      return {
        success: false,
        error: 'Por seguridad, se requiere conexión a internet para autenticar tus credenciales en este dispositivo.',
      };
    }

    // Limpiar datos previos si cambiamos de usuario
    await limpiarDatosLocalesSesion();

    setUsuarioActual(usuarioEncontrado);
    if (usuarioEncontrado.id) {
      localStorage.setItem(SESSION_STORAGE_KEY, String(usuarioEncontrado.id));
    }
    if (usuarioEncontrado.es_local) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }

    return { success: true };
  };

  const registrarse = async (datos: RegisterData) => {
    const nombre = datos.nombre.trim();
    const apellido = datos.apellido.trim();
    const usuario = datos.usuario.trim().toLowerCase();
    const correo = datos.correo.trim().toLowerCase();
    const contrasena = datos.contrasena;

    if (!nombre || !apellido || !usuario || !correo || !contrasena || contrasena.trim() === '') {
      return { success: false, error: 'Todos los campos son obligatorios.' };
    }

    if (contrasena.length < 6) {
      return { success: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
    }

    // 1. Intentar registrar en Neon PostgreSQL en la nube para disponibilidad multi-dispositivo
    if (navigator.onLine) {
      try {
        const respuesta = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre, apellido, usuario, correo, contrasena }),
        });

        if (respuesta.ok) {
          const resultado = await respuesta.json();
          const { usuario: usuarioResp, token } = resultado;

          if (token) {
            localStorage.setItem(AUTH_TOKEN_KEY, token);
          }

          const hashLocal = await generarHashLocal(contrasena, usuario);

          const usuarioServidor: Usuario = {
            id: Number(usuarioResp.id),
            nombre,
            apellido,
            usuario,
            correo,
            hash_local: hashLocal,
            fecha_creacion: usuarioResp.fecha_creacion,
          };

          // Limpiar datos de cuentas previas en este dispositivo para empezar con cuenta totalmente limpia
          await limpiarDatosLocalesSesion();

          await db.usuarios.put(usuarioServidor);
          await inicializarCategoriasPorDefecto(usuarioServidor.id);

          setUsuarioActual(usuarioServidor);
          localStorage.setItem(SESSION_STORAGE_KEY, String(usuarioServidor.id));
          return { success: true };
        } else if (respuesta.status === 409 || respuesta.status === 400) {
          const errData = await respuesta.json().catch(() => ({}));
          return { success: false, error: errData.error || 'El usuario o correo ya existe.' };
        }
      } catch (err) {
        console.warn('Fallo de red con la API de Neon al registrar, guardando localmente...', err);
      }
    }

    // 2. Fallback local si no hay conexión en ese instante
    const existentes = await db.usuarios.toArray();
    const yaExisteUsuario = existentes.some((u) => u.usuario && u.usuario.toLowerCase() === usuario);
    if (yaExisteUsuario) {
      return { success: false, error: 'El nombre de usuario ya está registrado. Elige otro.' };
    }

    const yaExisteCorreo = existentes.some((u) => u.correo && u.correo.toLowerCase() === correo);
    if (yaExisteCorreo) {
      return { success: false, error: 'El correo electrónico ya está registrado.' };
    }

    // Limpiar datos de cuentas previas en este dispositivo
    await limpiarDatosLocalesSesion();

    const hashLocal = await generarHashLocal(contrasena, usuario);

    const nuevoUsuario: Usuario = {
      nombre,
      apellido,
      usuario,
      correo,
      hash_local: hashLocal,
      fecha_creacion: new Date().toISOString(),
    };

    const id = await db.usuarios.add(nuevoUsuario);
    const usuarioGuardado = { ...nuevoUsuario, id: Number(id) };

    await inicializarCategoriasPorDefecto(usuarioGuardado.id);
    setUsuarioActual(usuarioGuardado);
    localStorage.setItem(SESSION_STORAGE_KEY, String(id));

    return { success: true };
  };

  /**
   * P0-2: Paso 1 de recuperación segura - Solicitar código OTP criptográfico (sin codigoDemo)
   */
  const solicitarCodigoRecuperacion = async (correo: string): Promise<{ success: boolean; error?: string }> => {
    const emailNorm = correo.trim().toLowerCase();
    if (!emailNorm) {
      return { success: false, error: 'Ingresa tu correo electrónico registrado.' };
    }

    if (navigator.onLine) {
      try {
        const respuesta = await fetch('/api/auth/recover-request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ correo: emailNorm }),
        });

        const data = await respuesta.json().catch(() => ({}));
        if (respuesta.ok) {
          return { success: true };
        }
        return { success: false, error: data.error || 'No se pudo generar el código.' };
      } catch (err) {
        return { success: false, error: 'Error de red al solicitar el código de verificación.' };
      }
    }

    return { success: false, error: 'Se requiere conexión a internet para verificar el correo registrado.' };
  };

  /**
   * P0-2: Paso 2 de recuperación segura - Validar código OTP y actualizar contraseña con hash seguro
   */
  const recuperarContrasena = async (correo: string, codigo: string, nuevaContrasena: string): Promise<{ success: boolean; error?: string }> => {
    const emailNorm = correo.trim().toLowerCase();
    const codigoNorm = codigo.trim();

    if (!emailNorm || !codigoNorm || !nuevaContrasena || nuevaContrasena.trim() === '') {
      return { success: false, error: 'Ingresa correo, código de 6 dígitos y la nueva contraseña.' };
    }

    if (nuevaContrasena.length < 6) {
      return { success: false, error: 'La nueva contraseña debe tener al menos 6 caracteres.' };
    }

    if (navigator.onLine) {
      try {
        const respuesta = await fetch('/api/auth/recover-confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ correo: emailNorm, codigo: codigoNorm, nuevaContrasena }),
        });

        const data = await respuesta.json().catch(() => ({}));
        if (respuesta.ok) {
          return { success: true };
        }
        return { success: false, error: data.error || 'Código inválido o expirado.' };
      } catch (err) {
        return { success: false, error: 'Error de red al verificar el código de recuperación.' };
      }
    }

    return { success: false, error: 'Se requiere conexión a internet para restablecer la contraseña.' };
  };

  /**
   * P1-3: Cierre de sesión con revocación de token en el servidor y purga de caché local
   */
  const cerrarSesion = async () => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token && navigator.onLine) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (err) {
        console.warn('Aviso: no se pudo notificar la revocación de sesión al servidor:', err);
      }
    }
    await limpiarDatosLocalesSesion();
    setUsuarioActual(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem(AUTH_TOKEN_KEY);
  };

  const eliminarCuenta = async () => {
    if (usuarioActual?.id) {
      const { eliminarCuentaCompleta } = await import('../services/syncService');
      await eliminarCuentaCompleta(usuarioActual.id);
    } else {
      await limpiarDatosLocalesSesion();
    }
    setUsuarioActual(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem(AUTH_TOKEN_KEY);
  };

  return (
    <AuthContext.Provider
      value={{
        usuarioActual,
        cargando,
        iniciarSesion,
        iniciarComoPruebaLocal,
        registrarse,
        solicitarCodigoRecuperacion,
        recuperarContrasena,
        cerrarSesion,
        eliminarCuenta,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
}
