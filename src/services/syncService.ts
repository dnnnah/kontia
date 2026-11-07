import { db } from '../db';

export interface SyncResult {
  success: boolean;
  message: string;
  timestamp?: string;
}

const SESSION_STORAGE_KEY = 'kontia_active_user_id';
export const AUTH_TOKEN_KEY = 'kontia_auth_token';

/**
 * Obtiene el token de sesión criptográfico almacenado en el navegador
 */
export function obtenerTokenAutenticacion(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

/**
 * Sincroniza los registros locales de Dexie (IndexedDB) con la base de datos en Neon PostgreSQL
 * mediante la función serverless de Netlify (/api/sync) usando autenticación con token de sesión.
 */
export async function sincronizarConNube(): Promise<SyncResult> {
  if (!navigator.onLine) {
    return {
      success: false,
      message: 'Sin conexión a internet. Los cambios se mantienen guardados localmente.',
    };
  }

  try {
    const activeUserIdStr = localStorage.getItem(SESSION_STORAGE_KEY);
    const activeUserId = activeUserIdStr ? Number(activeUserIdStr) : undefined;

    const [todosClientes, todasTarjetas, todasCategorias, todasDeudas, todosPagos, usuario] = await Promise.all([
      db.clientes.toArray(),
      db.tarjetas.toArray(),
      db.categorias_deuda.toArray(),
      db.deudas.toArray(),
      db.pagos.toArray(),
      activeUserId ? db.usuarios.get(activeUserId) : db.usuarios.toCollection().first(),
    ]);

    if (!usuario) {
      return {
        success: false,
        message: 'No hay sesión de usuario activa para sincronizar.',
      };
    }

    const token = obtenerTokenAutenticacion();
    const clientes = todosClientes.filter((c) => !c.usuario_id || c.usuario_id === usuario.id);
    const clienteIdsSet = new Set(clientes.map((c) => c.id).filter(Boolean));
    const deudas = todasDeudas.filter((d) => clienteIdsSet.has(d.cliente_id));
    const pagos = todosPagos.filter((p) => clienteIdsSet.has(p.cliente_id));
    const tarjetas = todasTarjetas.filter((t) => !t.usuario_id || t.usuario_id === usuario.id);
    const categorias = todasCategorias.filter((cat) => !cat.usuario_id || cat.usuario_id === usuario.id);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const respuesta = await fetch('/api/sync', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        clientes,
        tarjetas,
        categorias,
        deudas,
        pagos,
      }),
    });

    if (!respuesta.ok) {
      const errorData = await respuesta.json().catch(() => ({}));
      return {
        success: false,
        message: errorData.error || `Error al sincronizar con el servidor (HTTP ${respuesta.status})`,
      };
    }

    const data = await respuesta.json();

    // Si el servidor devuelve los datos actualizados desde Neon, hidratar localmente
    if (data.datos) {
      await hidratarDatosDesdeNube(data.datos);
    }

    return {
      success: true,
      message: data.mensaje || 'Sincronización completada con éxito.',
      timestamp: data.timestamp,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Error inesperado de red al sincronizar.',
    };
  }
}

/**
 * Normaliza los tipos devueltos por PostgreSQL (ej. DECIMAL viene como string "1500.00")
 * y los guarda limpiamente en IndexedDB local.
 */
export async function hidratarDatosDesdeNube(datos: {
  clientes?: any[];
  tarjetas?: any[];
  categorias?: any[];
  deudas?: any[];
  pagos?: any[];
}): Promise<void> {
  if (datos.clientes && datos.clientes.length > 0) {
    const clientesLimpios = datos.clientes.map((c) => ({
      ...c,
      id: Number(c.id),
      usuario_id: c.usuario_id ? Number(c.usuario_id) : undefined,
      tipo_deuda: c.tipo_deuda || c.tipo_cliente || 'Préstamo personal',
      telefono: c.telefono || '',
    }));
    await db.clientes.bulkPut(clientesLimpios);
  }

  if (datos.tarjetas && datos.tarjetas.length > 0) {
    const tarjetasLimpias = datos.tarjetas.map((t) => ({
      ...t,
      id: Number(t.id),
      usuario_id: t.usuario_id ? Number(t.usuario_id) : undefined,
      dia_corte: t.dia_corte ? Number(t.dia_corte) : undefined,
      dia_limite_pago: t.dia_limite_pago ? Number(t.dia_limite_pago) : undefined,
    }));
    await db.tarjetas.bulkPut(tarjetasLimpias);
  }

  if (datos.categorias && datos.categorias.length > 0) {
    const categoriasLimpias = datos.categorias.map((cat) => ({
      ...cat,
      id: Number(cat.id),
      usuario_id: cat.usuario_id ? Number(cat.usuario_id) : undefined,
    }));
    await db.categorias_deuda.bulkPut(categoriasLimpias);
  }

  if (datos.deudas && datos.deudas.length > 0) {
    const deudasLimpias = datos.deudas.map((d) => ({
      ...d,
      id: Number(d.id),
      cliente_id: Number(d.cliente_id),
      categoria_id: d.categoria_id ? Number(d.categoria_id) : undefined,
      tarjeta_id: d.tarjeta_id ? Number(d.tarjeta_id) : undefined,
      monto_total: Number(d.monto_total),
      fecha_registro: typeof d.fecha_registro === 'string' ? d.fecha_registro.split('T')[0] : new Date().toISOString().split('T')[0],
      fecha_limite_pago: d.fecha_limite_pago && typeof d.fecha_limite_pago === 'string' ? d.fecha_limite_pago.split('T')[0] : undefined,
    }));
    await db.deudas.bulkPut(deudasLimpias);
  }

  if (datos.pagos && datos.pagos.length > 0) {
    const pagosLimpios = datos.pagos.map((p) => ({
      ...p,
      id: Number(p.id),
      cliente_id: Number(p.cliente_id),
      deuda_id: p.deuda_id ? Number(p.deuda_id) : undefined,
      monto: Number(p.monto),
      fecha_pago: typeof p.fecha_pago === 'string' ? p.fecha_pago.split('T')[0] : new Date().toISOString().split('T')[0],
    }));
    await db.pagos.bulkPut(pagosLimpios);
  }
}

/**
 * Verifica la conectividad con la API y la base de datos de Neon
 */
export async function verificarEstadoAPI(): Promise<{
  online: boolean;
  databaseStatus: string;
}> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { online: false, databaseStatus: 'unreachable' };
    const data = await res.json();
    return {
      online: true,
      databaseStatus: data?.database?.status || 'unknown',
    };
  } catch {
    return { online: false, databaseStatus: 'offline' };
  }
}

/**
 * Elimina un cliente localmente (en cascada deudas y pagos) y notifica a la nube en Neon con sesión autenticada
 */
export async function eliminarClienteCompleto(clienteId: number): Promise<void> {
  await db.deudas.where('cliente_id').equals(clienteId).delete();
  await db.pagos.where('cliente_id').equals(clienteId).delete();
  await db.clientes.delete(clienteId);

  if (navigator.onLine) {
    try {
      const token = obtenerTokenAutenticacion();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      await fetch(`/api/clientes/${clienteId}`, { method: 'DELETE', headers });
    } catch (err) {
      console.warn('Error al eliminar cliente en la nube:', err);
    }
  }
}

/**
 * Elimina una cuenta de usuario por completo:
 * 1. Borra en cascada deudas y pagos de sus clientes, clientes, tarjetas, categorías y el usuario en Dexie.
 * 2. Limpia los datos de la sesión local en el dispositivo.
 * 3. Notifica a Neon PostgreSQL (/api/usuarios/:id) para borrar permanentemente todos sus registros en la nube con sesión autenticada.
 */
export async function eliminarCuentaCompleta(usuarioId: number): Promise<void> {
  const clientes = await db.clientes.where('usuario_id').equals(usuarioId).toArray();
  for (const c of clientes) {
    if (c.id) {
      await db.deudas.where('cliente_id').equals(c.id).delete();
      await db.pagos.where('cliente_id').equals(c.id).delete();
    }
  }

  await db.clientes.where('usuario_id').equals(usuarioId).delete();
  await db.tarjetas.where('usuario_id').equals(usuarioId).delete();
  await db.categorias_deuda.where('usuario_id').equals(usuarioId).delete();
  await db.usuarios.delete(usuarioId);

  const { limpiarDatosLocalesSesion } = await import('../db');
  await limpiarDatosLocalesSesion();
  localStorage.removeItem(SESSION_STORAGE_KEY);

  if (navigator.onLine) {
    try {
      const token = obtenerTokenAutenticacion();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      await fetch(`/api/usuarios/${usuarioId}`, { method: 'DELETE', headers });
    } catch (err) {
      console.warn('Error al eliminar cuenta en la nube de Neon:', err);
    }
  }
  localStorage.removeItem(AUTH_TOKEN_KEY);
}
