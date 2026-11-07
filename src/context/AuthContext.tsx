import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, inicializarCategoriasPorDefecto, limpiarDatosLocalesSesion } from '../db';
import { Usuario } from '../types';
import { hidratarDatosDesdeNube } from '../services/syncService';

interface RegisterData {
  nombre: string;
  apellido: string;
  usuario: string;
  correo: string;
  contrasena: string;
}

interface RecoverData {
  correo: string;
  nombre: string;
  apellido: string;
  nuevaContrasena: string;
}

interface AuthContextType {
  usuarioActual: Usuario | null;
  cargando: boolean;
  iniciarSesion: (usuarioOEmail: string, contrasena: string) => Promise<{ success: boolean; error?: string }>;
  registrarse: (datos: RegisterData) => Promise<{ success: boolean; error?: string }>;
  recuperarContrasena: (datos: RecoverData) => Promise<{ success: boolean; error?: string }>;
  cerrarSesion: () => void;
  eliminarCuenta: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SESSION_STORAGE_KEY = 'kontia_active_user_id';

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

  const iniciarSesion = async (usuarioOEmail: string, contrasena: string) => {
    const termino = usuarioOEmail.trim().toLowerCase();
    if (!termino || !contrasena) {
      return { success: false, error: 'Ingresa tu usuario/correo y contraseña.' };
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
          const { usuario, datos } = resultado;

          const usuarioNormalizado: Usuario = {
            ...usuario,
            id: Number(usuario.id),
          };

          // Limpiar datos de cuentas previas en este dispositivo para asegurar aislamiento total
          await limpiarDatosLocalesSesion();

          // Guardar usuario en IndexedDB local
          await db.usuarios.put(usuarioNormalizado);

          // Descargar e hidratar todos los clientes, tarjetas, deudas y abonos con tipos numéricos normalizados
          if (datos) {
            await hidratarDatosDesdeNube(datos);
          }

          setUsuarioActual(usuarioNormalizado);
          localStorage.setItem(SESSION_STORAGE_KEY, String(usuarioNormalizado.id));
          return { success: true };
        } else if (respuesta.status === 401 || respuesta.status === 404) {
          const errData = await respuesta.json().catch(() => ({}));
          return { success: false, error: errData.error || 'Credenciales incorrectas.' };
        }
      } catch (err) {
        console.warn('Fallo de red con la API de Neon, intentando fallback local...', err);
      }
    }

    // 2. Fallback local en IndexedDB (si no hay internet o está en el mismo dispositivo offline)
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

    if (usuarioEncontrado.contrasena !== contrasena) {
      return { success: false, error: 'Contraseña incorrecta.' };
    }

    setUsuarioActual(usuarioEncontrado);
    if (usuarioEncontrado.id) {
      localStorage.setItem(SESSION_STORAGE_KEY, String(usuarioEncontrado.id));
    }

    return { success: true };
  };

  const registrarse = async (datos: RegisterData) => {
    const nombre = datos.nombre.trim();
    const apellido = datos.apellido.trim();
    const usuario = datos.usuario.trim().toLowerCase();
    const correo = datos.correo.trim().toLowerCase();
    const contrasena = datos.contrasena;

    if (!nombre || !apellido || !usuario || !correo || !contrasena) {
      return { success: false, error: 'Todos los campos son obligatorios.' };
    }

    if (contrasena.length < 4) {
      return { success: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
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
          const usuarioServidor: Usuario = {
            id: Number(resultado.usuario.id),
            nombre,
            apellido,
            usuario,
            correo,
            contrasena,
            fecha_creacion: resultado.usuario.fecha_creacion,
          };

          // Limpiar datos de cuentas previas en este dispositivo para empezar con cuenta totalmente limpia
          await limpiarDatosLocalesSesion();

          await db.usuarios.put(usuarioServidor);
          await inicializarCategoriasPorDefecto(usuarioServidor.id);

          setUsuarioActual(usuarioServidor);
          localStorage.setItem(SESSION_STORAGE_KEY, String(usuarioServidor.id));
          return { success: true };
        } else if (respuesta.status === 409) {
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

    const nuevoUsuario: Usuario = {
      nombre,
      apellido,
      usuario,
      correo,
      contrasena,
      fecha_creacion: new Date().toISOString(),
    };

    const id = await db.usuarios.add(nuevoUsuario);
    const usuarioGuardado = { ...nuevoUsuario, id: Number(id) };

    await inicializarCategoriasPorDefecto(usuarioGuardado.id);
    setUsuarioActual(usuarioGuardado);
    localStorage.setItem(SESSION_STORAGE_KEY, String(id));

    return { success: true };
  };

  const recuperarContrasena = async (datos: RecoverData) => {
    const correo = datos.correo.trim().toLowerCase();
    const nombre = datos.nombre.trim().toLowerCase();
    const apellido = datos.apellido.trim().toLowerCase();
    const nuevaContrasena = datos.nuevaContrasena;

    if (!correo || !nombre || !apellido || !nuevaContrasena) {
      return { success: false, error: 'Ingresa correo, nombre, apellido y la nueva contraseña.' };
    }

    if (nuevaContrasena.length < 4) {
      return { success: false, error: 'La nueva contraseña debe tener al menos 4 caracteres.' };
    }

    // 1. Actualizar en Neon PostgreSQL si hay internet
    if (navigator.onLine) {
      try {
        const respuesta = await fetch('/api/auth/recover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ correo, nombre, apellido, nuevaContrasena }),
        });

        if (respuesta.ok) {
          const usuarios = await db.usuarios.toArray();
          const match = usuarios.find((u) => u.correo && u.correo.toLowerCase() === correo);
          if (match && match.id) {
            await db.usuarios.update(match.id, { contrasena: nuevaContrasena });
          }
          return { success: true };
        } else if (respuesta.status === 404) {
          const errData = await respuesta.json().catch(() => ({}));
          return { success: false, error: errData.error || 'No coinciden los datos registrados.' };
        }
      } catch (err) {
        console.warn('Fallo de red al recuperar contraseña en Neon, intentando local...', err);
      }
    }

    // 2. Fallback local
    const usuarios = await db.usuarios.toArray();
    const match = usuarios.find(
      (u) =>
        u.correo &&
        u.correo.toLowerCase() === correo &&
        u.nombre.toLowerCase() === nombre &&
        u.apellido &&
        u.apellido.toLowerCase() === apellido
    );

    if (!match || !match.id) {
      return {
        success: false,
        error: 'No coincide el correo con el nombre y apellido registrados.',
      };
    }

    await db.usuarios.update(match.id, { contrasena: nuevaContrasena });
    return { success: true };
  };

  const cerrarSesion = async () => {
    await limpiarDatosLocalesSesion();
    setUsuarioActual(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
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
  };

  return (
    <AuthContext.Provider
      value={{
        usuarioActual,
        cargando,
        iniciarSesion,
        registrarse,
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
