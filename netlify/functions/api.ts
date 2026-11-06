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
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  // Normalizar ruta: soporta /.netlify/functions/api/... o /api/...
  const rutaCompleta = event.path.replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '');
  const segmentos = rutaCompleta.split('/').filter(Boolean);
  const recurso = segmentos[0] || '';
  const subrecurso = segmentos[1] || '';
  const parametro = segmentos[2] || '';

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

    // 2. AUTENTICACIÓN CENTRALIZADA EN LA NUBE (Tipo Instagram / Multi-dispositivo)
    // POST /api/auth/register
    if (recurso === 'auth' && subrecurso === 'register' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada en el servidor (DATABASE_URL ausente).' });
      }

      const sql = getDb();
      const body = event.body ? JSON.parse(event.body) : {};
      const { nombre, apellido, usuario, correo, contrasena } = body;

      if (!nombre || !apellido || !usuario || !correo || !contrasena) {
        return respuestaJSON(400, { error: 'Todos los campos son obligatorios.' });
      }

      const usuarioNorm = String(usuario).trim().toLowerCase();
      const correoNorm = String(correo).trim().toLowerCase();

      // Verificar si ya existe usuario o correo
      const existentes = await sql`
        SELECT id FROM usuarios 
        WHERE LOWER(usuario) = ${usuarioNorm} OR LOWER(correo) = ${correoNorm}
        LIMIT 1
      `;

      if (existentes.length > 0) {
        return respuestaJSON(409, { error: 'El nombre de usuario o correo ya está registrado en kontia.' });
      }

      const insertados = await sql`
        INSERT INTO usuarios (nombre, apellido, usuario, correo, contrasena_hash)
        VALUES (${nombre.trim()}, ${apellido.trim()}, ${usuarioNorm}, ${correoNorm}, ${contrasena})
        RETURNING id, nombre, apellido, usuario, correo, fecha_creacion
      `;

      const nuevoUsuario = insertados[0];

      // Inicializar categorías por defecto para este usuario en Neon
      await sql`
        INSERT INTO categorias_deuda (usuario_id, nombre)
        VALUES 
          (${nuevoUsuario.id}, 'Préstamo de dinero'),
          (${nuevoUsuario.id}, 'Compra con tarjeta'),
          (${nuevoUsuario.id}, 'Pago de servicio'),
          (${nuevoUsuario.id}, 'Venta / Producto'),
          (${nuevoUsuario.id}, 'Otro')
      `;

      return respuestaJSON(201, {
        success: true,
        usuario: {
          id: nuevoUsuario.id,
          nombre: nuevoUsuario.nombre,
          apellido: nuevoUsuario.apellido,
          usuario: nuevoUsuario.usuario,
          correo: nuevoUsuario.correo,
          fecha_creacion: nuevoUsuario.fecha_creacion,
        },
      });
    }

    // POST /api/auth/login -> Iniciar sesión en cualquier dispositivo y descargar todos sus datos
    if (recurso === 'auth' && subrecurso === 'login' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada en el servidor (DATABASE_URL ausente).' });
      }

      const sql = getDb();
      const body = event.body ? JSON.parse(event.body) : {};
      const { usuarioOEmail, contrasena } = body;

      if (!usuarioOEmail || !contrasena) {
        return respuestaJSON(400, { error: 'Ingresa tu usuario/correo y contraseña.' });
      }

      const termino = String(usuarioOEmail).trim().toLowerCase();

      // Buscar usuario en Neon
      const usuarios = await sql`
        SELECT id, nombre, apellido, usuario, correo, contrasena_hash, fecha_creacion
        FROM usuarios
        WHERE LOWER(usuario) = ${termino} OR LOWER(correo) = ${termino}
        LIMIT 1
      `;

      if (usuarios.length === 0) {
        return respuestaJSON(404, { error: 'Usuario o correo no registrado.' });
      }

      const usuarioDB = usuarios[0];
      if (usuarioDB.contrasena_hash !== contrasena) {
        return respuestaJSON(401, { error: 'Contraseña incorrecta.' });
      }

      const usuarioId = usuarioDB.id;

      // Descargar todos los datos asociados a este usuario en Neon para hidratar el nuevo dispositivo
      const [clientes, tarjetas, categorias, deudas, pagos] = await Promise.all([
        sql`SELECT id, usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion FROM clientes WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL`,
        sql`SELECT id, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago, color_personalizado, fecha_creacion FROM tarjetas WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL`,
        sql`SELECT id, usuario_id, nombre FROM categorias_deuda WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL`,
        sql`SELECT id, cliente_id, categoria_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago, fecha_creacion FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
        sql`SELECT id, cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion, fecha_creacion FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
      ]);

      return respuestaJSON(200, {
        success: true,
        usuario: {
          id: usuarioDB.id,
          nombre: usuarioDB.nombre,
          apellido: usuarioDB.apellido,
          usuario: usuarioDB.usuario,
          correo: usuarioDB.correo,
          contrasena: usuarioDB.contrasena_hash,
          fecha_creacion: usuarioDB.fecha_creacion,
        },
        datos: {
          clientes,
          tarjetas,
          categorias,
          deudas,
          pagos,
        },
      });
    }

    // POST /api/auth/recover -> Restablecer contraseña con validación de correo, nombre y apellido
    if (recurso === 'auth' && subrecurso === 'recover' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada en el servidor (DATABASE_URL ausente).' });
      }

      const sql = getDb();
      const body = event.body ? JSON.parse(event.body) : {};
      const { correo, nombre, apellido, nuevaContrasena } = body;

      if (!correo || !nombre || !apellido || !nuevaContrasena) {
        return respuestaJSON(400, { error: 'Todos los campos son obligatorios.' });
      }

      const correoNorm = String(correo).trim().toLowerCase();
      const nombreNorm = String(nombre).trim().toLowerCase();
      const apellidoNorm = String(apellido).trim().toLowerCase();

      const usuarios = await sql`
        SELECT id FROM usuarios
        WHERE LOWER(correo) = ${correoNorm} 
          AND LOWER(nombre) = ${nombreNorm} 
          AND LOWER(apellido) = ${apellidoNorm}
        LIMIT 1
      `;

      if (usuarios.length === 0) {
        return respuestaJSON(404, { error: 'No coincide el correo con el nombre y apellido registrados en la base de datos.' });
      }

      const usuarioId = usuarios[0].id;
      await sql`
        UPDATE usuarios 
        SET contrasena_hash = ${nuevaContrasena}
        WHERE id = ${usuarioId}
      `;

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Contraseña actualizada con éxito en la base de datos.',
      });
    }

    // 3. Portal Público de Cliente: GET /api/portal/:token
    if (recurso === 'portal' && subrecurso && event.httpMethod === 'GET') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, {
          error: 'Base de datos no configurada en el servidor. Configura DATABASE_URL en Netlify.',
        });
      }

      const sql = getDb();
      const token = subrecurso;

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

    // 4. Sincronización Bidireccional: POST /api/sync
    if (recurso === 'sync' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, {
          error: 'Base de datos no configurada en el servidor. Configura DATABASE_URL en Netlify.',
        });
      }

      const sql = getDb();
      const body = event.body ? JSON.parse(event.body) : {};
      const { clientes = [], tarjetas = [], deudas = [], pagos = [], usuario = null } = body;

      let usuarioId = usuario?.id;

      // Sincronizar o verificar usuario administrador
      if (usuario && usuario.nombre && usuario.usuario) {
        const resUser = await sql`
          INSERT INTO usuarios (nombre, apellido, usuario, correo, contrasena_hash)
          VALUES (
            ${usuario.nombre},
            ${usuario.apellido || ''},
            ${usuario.usuario.toLowerCase().replace(/\s+/g, '')},
            ${usuario.correo || 'admin@kontia.app'},
            ${usuario.contrasena || 'offline_hash'}
          )
          ON CONFLICT (usuario) DO UPDATE SET
            nombre = EXCLUDED.nombre,
            apellido = EXCLUDED.apellido,
            correo = EXCLUDED.correo
          RETURNING id
        `;
        if (resUser.length > 0) {
          usuarioId = resUser[0].id;
        }
      }

      // Sincronizar clientes asociados a este usuario
      for (const c of clientes) {
        if (!c.token_compartir) continue;
        await sql`
          INSERT INTO clientes (usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir)
          VALUES (${usuarioId || c.usuario_id || null}, ${c.nombre}, ${c.telefono || null}, ${c.tipo_deuda || 'Préstamo personal'}, ${c.tipo_cliente || 'amigo'}, ${c.token_compartir})
          ON CONFLICT (token_compartir) 
          DO UPDATE SET 
            nombre = EXCLUDED.nombre, 
            telefono = EXCLUDED.telefono, 
            tipo_deuda = EXCLUDED.tipo_deuda,
            tipo_cliente = EXCLUDED.tipo_cliente,
            usuario_id = COALESCE(EXCLUDED.usuario_id, clientes.usuario_id)
        `;
      }

      // Sincronizar tarjetas
      for (const t of tarjetas) {
        if (!t.alias_tarjeta) continue;
        await sql`
          INSERT INTO tarjetas (usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago)
          VALUES (${usuarioId || t.usuario_id || null}, ${t.nombre_banco}, ${t.tipo_tarjeta || 'credito'}, ${t.alias_tarjeta}, ${t.dia_corte || 1}, ${t.dia_limite_pago || 20})
          ON CONFLICT DO NOTHING
        `;
      }

      // Sincronizar deudas y pagos
      for (const d of deudas) {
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
