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
 * mediante la función serverless de Netlify (/api/sync) usando autenticación con token de sesión,
 * UUIDs estables por registro y procesamiento de cola de eliminaciones offline (P1-6).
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

    const [todosClientes, todasTarjetas, todasCategorias, todasDeudas, todosPagos, eliminaciones, usuario] = await Promise.all([
      db.clientes.toArray(),
      db.tarjetas.toArray(),
      db.categorias_deuda.toArray(),
      db.deudas.toArray(),
      db.pagos.toArray(),
      db.eliminaciones_pendientes.toArray(),
      activeUserId ? db.usuarios.get(activeUserId) : db.usuarios.toCollection().first(),
    ]);

    if (!usuario) {
      return {
        success: false,
        message: 'No hay sesión de usuario activa para sincronizar.',
      };
    }

    if (usuario.es_local || usuario.correo?.endsWith('.local') || usuario.usuario === 'prueba') {
      return {
        success: true,
        message: 'Cuenta de prueba local: los registros se conservan exclusivamente en este dispositivo.',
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
        eliminaciones: eliminaciones.map((e) => ({ tabla: e.tabla, uuid: e.uuid })),
      }),
    });

    if (!respuesta.ok) {
      const errorData = await respuesta.json().catch(() => ({}));
      return {
        success: false,
        message: errorData.error || `Error al sincronizar con el servidor (HTTP ${respuesta.status})`,
      };
    }

    // Una vez confirmada la sincronización por el servidor, vaciar la cola de eliminaciones locales
    if (eliminaciones.length > 0) {
      await db.eliminaciones_pendientes.clear();
    }

    const data = await respuesta.json();

    // Si el servidor devuelve los datos actualizados desde Neon, hidratar localmente preservando UUIDs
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
 * Reconcilia los datos devueltos por PostgreSQL contra IndexedDB usando UUIDs estables
 * para evitar duplicación de filas por diferencias de ID numérico local vs remoto,
 * remapeando coherentemente las relaciones de cliente_id, tarjeta_id, categoria_id y deuda_id.
 */
export async function hidratarDatosDesdeNube(datos: {
  clientes?: any[];
  tarjetas?: any[];
  categorias?: any[];
  deudas?: any[];
  pagos?: any[];
}): Promise<void> {
  // 1. Mapeo de Clientes (UUID y Server ID -> Local ID)
  const mapaClienteServerIdALocalId = new Map<number, number>();
  const clientesLocales = await db.clientes.toArray();
  const mapaClienteUuidALocal = new Map<string, typeof clientesLocales[0]>();
  for (const c of clientesLocales) {
    if (c.uuid) mapaClienteUuidALocal.set(c.uuid, c);
  }

  if (datos.clientes && datos.clientes.length > 0) {
    for (const c of datos.clientes) {
      const uuid = c.uuid || crypto.randomUUID();
      const serverId = Number(c.id);
      const localExistente = mapaClienteUuidALocal.get(uuid);
      const localId = localExistente?.id;

      const clienteLimpio = {
        ...c,
        id: localId !== undefined ? localId : serverId,
        uuid,
        usuario_id: c.usuario_id ? Number(c.usuario_id) : undefined,
        tipo_deuda: c.tipo_deuda || c.tipo_cliente || 'Préstamo personal',
        telefono: c.telefono || '',
      };

      const finalId = await db.clientes.put(clienteLimpio);
      mapaClienteServerIdALocalId.set(serverId, Number(finalId));
    }
  }

  // 2. Mapeo de Tarjetas (UUID y Server ID -> Local ID)
  const mapaTarjetaServerIdALocalId = new Map<number, number>();
  const tarjetasLocales = await db.tarjetas.toArray();
  const mapaTarjetaUuidALocal = new Map<string, typeof tarjetasLocales[0]>();
  for (const t of tarjetasLocales) {
    if (t.uuid) mapaTarjetaUuidALocal.set(t.uuid, t);
  }

  if (datos.tarjetas && datos.tarjetas.length > 0) {
    for (const t of datos.tarjetas) {
      const uuid = t.uuid || crypto.randomUUID();
      const serverId = Number(t.id);
      const localExistente = mapaTarjetaUuidALocal.get(uuid);
      const localId = localExistente?.id;

      const tarjetaLimpia = {
        ...t,
        id: localId !== undefined ? localId : serverId,
        uuid,
        usuario_id: t.usuario_id ? Number(t.usuario_id) : undefined,
        dia_corte: t.dia_corte ? Number(t.dia_corte) : undefined,
        dia_limite_pago: t.dia_limite_pago ? Number(t.dia_limite_pago) : undefined,
      };

      const finalId = await db.tarjetas.put(tarjetaLimpia);
      mapaTarjetaServerIdALocalId.set(serverId, Number(finalId));
    }
  }

  // 3. Mapeo de Categorías (UUID y Server ID -> Local ID)
  const mapaCategoriaServerIdALocalId = new Map<number, number>();
  const categoriasLocales = await db.categorias_deuda.toArray();
  const mapaCategoriaUuidALocal = new Map<string, typeof categoriasLocales[0]>();
  for (const cat of categoriasLocales) {
    if (cat.uuid) mapaCategoriaUuidALocal.set(cat.uuid, cat);
  }

  if (datos.categorias && datos.categorias.length > 0) {
    for (const cat of datos.categorias) {
      const uuid = cat.uuid || crypto.randomUUID();
      const serverId = Number(cat.id);
      const localExistente = mapaCategoriaUuidALocal.get(uuid);
      const localId = localExistente?.id;

      const catLimpia = {
        ...cat,
        id: localId !== undefined ? localId : serverId,
        uuid,
        usuario_id: cat.usuario_id ? Number(cat.usuario_id) : undefined,
      };

      const finalId = await db.categorias_deuda.put(catLimpia);
      mapaCategoriaServerIdALocalId.set(serverId, Number(finalId));
    }
  }

  // 4. Mapeo de Deudas (UUID y Server ID -> Local ID, remapeando relaciones)
  const mapaDeudaServerIdALocalId = new Map<number, number>();
  const deudasLocales = await db.deudas.toArray();
  const mapaDeudaUuidALocal = new Map<string, typeof deudasLocales[0]>();
  for (const d of deudasLocales) {
    if (d.uuid) mapaDeudaUuidALocal.set(d.uuid, d);
  }

  if (datos.deudas && datos.deudas.length > 0) {
    for (const d of datos.deudas) {
      const uuid = d.uuid || crypto.randomUUID();
      const serverId = Number(d.id);
      const localExistente = mapaDeudaUuidALocal.get(uuid);
      const localId = localExistente?.id;

      const clienteIdRemapeado = mapaClienteServerIdALocalId.get(Number(d.cliente_id)) || Number(d.cliente_id);
      const tarjetaIdRemapeado = d.tarjeta_id ? (mapaTarjetaServerIdALocalId.get(Number(d.tarjeta_id)) || Number(d.tarjeta_id)) : undefined;
      const categoriaIdRemapeada = d.categoria_id ? (mapaCategoriaServerIdALocalId.get(Number(d.categoria_id)) || Number(d.categoria_id)) : undefined;

      const deudaLimpia = {
        ...d,
        id: localId !== undefined ? localId : serverId,
        uuid,
        cliente_id: clienteIdRemapeado,
        categoria_id: categoriaIdRemapeada,
        tarjeta_id: tarjetaIdRemapeado,
        monto_total: Number(d.monto_total),
        fecha_registro: typeof d.fecha_registro === 'string' ? d.fecha_registro.split('T')[0] : new Date().toISOString().split('T')[0],
        fecha_limite_pago: d.fecha_limite_pago && typeof d.fecha_limite_pago === 'string' ? d.fecha_limite_pago.split('T')[0] : undefined,
      };

      const finalId = await db.deudas.put(deudaLimpia);
      mapaDeudaServerIdALocalId.set(serverId, Number(finalId));
    }
  }

  // 5. Mapeo de Pagos (UUID y Server ID -> Local ID, remapeando relaciones)
  const pagosLocales = await db.pagos.toArray();
  const mapaPagoUuidALocal = new Map<string, typeof pagosLocales[0]>();
  for (const p of pagosLocales) {
    if (p.uuid) mapaPagoUuidALocal.set(p.uuid, p);
  }

  if (datos.pagos && datos.pagos.length > 0) {
    for (const p of datos.pagos) {
      const uuid = p.uuid || crypto.randomUUID();
      const serverId = Number(p.id);
      const localExistente = mapaPagoUuidALocal.get(uuid);
      const localId = localExistente?.id;

      const clienteIdRemapeado = mapaClienteServerIdALocalId.get(Number(p.cliente_id)) || Number(p.cliente_id);
      const deudaIdRemapeada = p.deuda_id ? (mapaDeudaServerIdALocalId.get(Number(p.deuda_id)) || Number(p.deuda_id)) : undefined;

      const pagoLimpio = {
        ...p,
        id: localId !== undefined ? localId : serverId,
        uuid,
        cliente_id: clienteIdRemapeado,
        deuda_id: deudaIdRemapeada,
        monto: Number(p.monto),
        fecha_pago: typeof p.fecha_pago === 'string' ? p.fecha_pago.split('T')[0] : new Date().toISOString().split('T')[0],
      };

      await db.pagos.put(pagoLimpio);
    }
  }
}

/**
 * Elimina una tarjeta bancaria registrando su UUID en la cola de eliminaciones offline para que se propague a la nube
 */
export async function eliminarTarjetaLocal(tarjetaId: number): Promise<void> {
  const tarjeta = await db.tarjetas.get(tarjetaId);
  if (tarjeta?.uuid) {
    await db.eliminaciones_pendientes.add({
      tabla: 'tarjetas',
      uuid: tarjeta.uuid,
      fecha: new Date().toISOString(),
    });
  }
  await db.tarjetas.delete(tarjetaId);
  if (navigator.onLine) {
    sincronizarConNube().catch(() => {});
  }
}

/**
 * Elimina una deuda registrando su UUID en la cola de eliminaciones offline para que se propague a la nube
 */
export async function eliminarDeudaLocal(deudaId: number): Promise<void> {
  const deuda = await db.deudas.get(deudaId);
  if (deuda?.uuid) {
    await db.eliminaciones_pendientes.add({
      tabla: 'deudas',
      uuid: deuda.uuid,
      fecha: new Date().toISOString(),
    });
  }
  await db.deudas.delete(deudaId);
  if (navigator.onLine) {
    sincronizarConNube().catch(() => {});
  }
}

/**
 * Elimina un abono registrando su UUID en la cola de eliminaciones offline para que se propague a la nube
 */
export async function eliminarPagoLocal(pagoId: number): Promise<void> {
  const pago = await db.pagos.get(pagoId);
  if (pago?.uuid) {
    await db.eliminaciones_pendientes.add({
      tabla: 'pagos',
      uuid: pago.uuid,
      fecha: new Date().toISOString(),
    });
  }
  await db.pagos.delete(pagoId);
  if (navigator.onLine) {
    sincronizarConNube().catch(() => {});
  }
}

/**
 * P1-5: Regenera y revoca el token del portal público de un cliente en Neon y localmente
 */
export async function regenerarTokenCompartirCliente(clienteId: number): Promise<string> {
  const nuevoToken = crypto.randomUUID();
  await db.clientes.update(clienteId, { token_compartir: nuevoToken });

  if (navigator.onLine) {
    try {
      const token = obtenerTokenAutenticacion();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/clientes/${clienteId}/regenerar-token`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ token_compartir: nuevoToken }),
      });

      if (res.ok) {
        const data = await res.json();
        return data.token_compartir || nuevoToken;
      }
    } catch (err) {
      console.warn('Aviso: no se pudo sincronizar de inmediato la revocación del token en la nube:', err);
    }
  }

  return nuevoToken;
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
 * Elimina una cuenta de usuario por completo en Dexie y en Neon PostgreSQL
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

/**
 * Sincroniza la actualización del perfil del usuario autenticado con Neon PostgreSQL
 */
export async function actualizarPerfilEnNube(datos: {
  nombre: string;
  apellido: string;
  usuario: string;
  correo: string;
  contrasena?: string;
}): Promise<{ success: boolean; error?: string }> {
  const token = obtenerTokenAutenticacion();
  if (!navigator.onLine || !token) {
    return { success: true };
  }

  try {
    const res = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(datos),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return { success: false, error: errData.error || 'No se pudo actualizar el perfil en la nube.' };
    }

    return { success: true };
  } catch {
    return { success: true };
  }
}
