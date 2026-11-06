import { getDb, isDbConfigured } from './db';

interface NetlifyEvent {
  httpMethod: string;
  path: string;
  headers: Record<string, string>;
  body: string | null;
  queryStringParameters: Record<string, string> | null;
}

interface NetlifyResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
};

function respuestaJSON(statusCode: number, data: unknown): NetlifyResponse {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(data),
  };
}

export const handler = async (event: NetlifyEvent): Promise<NetlifyResponse> => {
  // Manejo de pre-flight CORS
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  // Normalizar ruta: puede venir como /.netlify/functions/api/portal/abc o /api/portal/abc
  const rutaCompleta = event.path.replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '');
  const segmentos = rutaCompleta.split('/').filter(Boolean);
  const recurso = segmentos[0] || '';
  const parametro = segmentos[1] || '';

  try {
    // 1. Endpoint de Salud: GET /api/health
    if (recurso === 'health') {
      const dbConfigured = isDbConfigured();
      let dbStatus = 'not_configured';

      if (dbConfigured) {
        try {
          const sql = getDb();
          await sql`SELECT 1`;
          dbStatus = 'connected';
        } catch (error) {
          dbStatus = `error: ${error instanceof Error ? error.message : String(error)}`;
        }
      }

      return respuestaJSON(200, {
        status: 'ok',
        app: 'kontia',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        database: {
          provider: 'Neon Serverless PostgreSQL',
          status: dbStatus,
        },
      });
    }

    // 2. Portal Público de Cliente: GET /api/portal/:token
    if (recurso === 'portal' && parametro && event.httpMethod === 'GET') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, {
          error: 'Base de datos no configurada en el servidor. Configura DATABASE_URL en Netlify.',
        });
      }

      const sql = getDb();
      const token = parametro;

      // Obtener cliente
      const clientes = await sql`
        SELECT id, nombre, telefono, tipo_cliente, token_compartir, fecha_creacion 
        FROM clientes 
        WHERE token_compartir = ${token} 
        LIMIT 1
      `;

      if (!clientes || clientes.length === 0) {
        return respuestaJSON(404, { error: 'Cliente o cuenta no encontrada para el token proporcionado.' });
      }

      const cliente = clientes[0];
      const clienteId = cliente.id;

      // Consultar deudas y pagos asociados
      const deudas = await sql`
        SELECT d.id, d.monto_total, d.descripcion, d.fecha_registro, d.fecha_limite_pago,
               c.nombre as categoria_nombre,
               t.alias_tarjeta, t.nombre_banco
        FROM deudas d
        LEFT JOIN categorias_deuda c ON d.categoria_id = c.id
        LEFT JOIN tarjetas t ON d.tarjeta_id = t.id
        WHERE d.cliente_id = ${clienteId}
        ORDER BY d.fecha_registro DESC
      `;

      const pagos = await sql`
        SELECT p.id, p.monto, p.metodo_pago, p.fecha_pago, p.descripcion, p.deuda_id,
               d.descripcion as deuda_asociada_descripcion
        FROM pagos p
        LEFT JOIN deudas d ON p.deuda_id = d.id
        WHERE p.cliente_id = ${clienteId}
        ORDER BY p.fecha_pago DESC
      `;

      const totalDeuda = (deudas as any[]).reduce((acc, d) => acc + Number(d.monto_total || 0), 0);
      const totalPagado = (pagos as any[]).reduce((acc, p) => acc + Number(p.monto || 0), 0);
      const saldoPendiente = Math.max(0, totalDeuda - totalPagado);

      return respuestaJSON(200, {
        cliente: {
          id: cliente.id,
          nombre: cliente.nombre,
          telefono: cliente.telefono,
          tipo_cliente: cliente.tipo_cliente,
        },
        resumen: {
          totalDeuda,
          totalPagado,
          saldoPendiente,
          estaSaldada: saldoPendiente <= 0,
        },
        deudas,
        pagos,
      });
    }

    // 3. Sincronización Bidireccional: POST /api/sync
    if (recurso === 'sync' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, {
          error: 'Base de datos no configurada en el servidor. Configura DATABASE_URL en Netlify.',
        });
      }

      const sql = getDb();
      const body = event.body ? JSON.parse(event.body) : {};
      const { clientes = [], tarjetas = [], deudas = [], pagos = [], usuario = null } = body;

      // Sincronizar usuario administrador si viene en el payload
      if (usuario && usuario.nombre) {
        await sql`
          INSERT INTO usuarios (nombre, apellido, usuario, correo, contrasena_hash)
          VALUES (
            ${usuario.nombre},
            ${usuario.apellido || ''},
            ${usuario.usuario || usuario.nombre.toLowerCase().replace(/\s+/g, '')},
            ${usuario.correo || 'admin@kontia.app'},
            ${usuario.contrasena || 'offline_hash'}
          )
          ON CONFLICT (usuario) DO UPDATE SET
            nombre = EXCLUDED.nombre,
            apellido = EXCLUDED.apellido,
            correo = EXCLUDED.correo
        `;
      }

      // Sincronizar clientes
      for (const c of clientes) {
        if (!c.token_compartir) continue;
        await sql`
          INSERT INTO clientes (nombre, telefono, tipo_cliente, token_compartir)
          VALUES (${c.nombre}, ${c.telefono || null}, ${c.tipo_cliente || 'amigo'}, ${c.token_compartir})
          ON CONFLICT (token_compartir) 
          DO UPDATE SET nombre = EXCLUDED.nombre, telefono = EXCLUDED.telefono, tipo_cliente = EXCLUDED.tipo_cliente
        `;
      }

      // Sincronizar tarjetas
      for (const t of tarjetas) {
        if (!t.alias_tarjeta) continue;
        await sql`
          INSERT INTO tarjetas (nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago)
          VALUES (${t.nombre_banco}, ${t.tipo_tarjeta || 'credito'}, ${t.alias_tarjeta}, ${t.dia_corte || 1}, ${t.dia_limite_pago || 20})
          ON CONFLICT DO NOTHING
        `;
      }

      // Sincronizar deudas y pagos
      for (const d of deudas) {
        // Encontrar ID de cliente remoto por token o insertar
        const resCliente = await sql`SELECT id FROM clientes WHERE id = ${d.cliente_id} LIMIT 1`;
        if (resCliente.length > 0) {
          await sql`
            INSERT INTO deudas (cliente_id, monto_total, descripcion, fecha_registro, fecha_limite_pago)
            VALUES (${d.cliente_id}, ${d.monto_total}, ${d.descripcion || ''}, ${d.fecha_registro || new Date()}, ${d.fecha_limite_pago || null})
            ON CONFLICT DO NOTHING
          `;
        }
      }

      for (const p of pagos) {
        const resCliente = await sql`SELECT id FROM clientes WHERE id = ${p.cliente_id} LIMIT 1`;
        if (resCliente.length > 0) {
          await sql`
            INSERT INTO pagos (cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion)
            VALUES (${p.cliente_id}, ${p.deuda_id || null}, ${p.monto}, ${p.metodo_pago || 'efectivo'}, ${p.fecha_pago || new Date()}, ${p.descripcion || ''})
            ON CONFLICT DO NOTHING
          `;
        }
      }

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Datos sincronizados exitosamente con Neon PostgreSQL',
        timestamp: new Date().toISOString(),
      });
    }

    return respuestaJSON(404, { error: `Ruta no encontrada: ${event.httpMethod} ${event.path}` });
  } catch (error) {
    return respuestaJSON(500, {
      error: 'Error interno en la API serverless',
      detalles: error instanceof Error ? error.message : String(error),
    });
  }
};
