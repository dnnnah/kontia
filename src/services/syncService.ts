import { db } from '../db';

export interface SyncResult {
  success: boolean;
  message: string;
  timestamp?: string;
}

/**
 * Sincroniza los registros locales de Dexie (IndexedDB) con la base de datos en Neon PostgreSQL
 * mediante la función serverless de Netlify (/api/sync).
 */
export async function sincronizarConNube(): Promise<SyncResult> {
  if (!navigator.onLine) {
    return {
      success: false,
      message: 'Sin conexión a internet. Los cambios se mantienen guardados localmente.',
    };
  }

  try {
    const [clientes, tarjetas, deudas, pagos, usuario] = await Promise.all([
      db.clientes.toArray(),
      db.tarjetas.toArray(),
      db.deudas.toArray(),
      db.pagos.toArray(),
      db.usuarios.toCollection().first(),
    ]);

    const respuesta = await fetch('/api/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clientes,
        tarjetas,
        deudas,
        pagos,
        usuario,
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
