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

let schemaMigrated = false;

/**
 * Asegura automáticamente que todas las columnas necesarias existan en Neon PostgreSQL
 * sin necesidad de correr scripts manuales si la base de datos tenía una versión previa.
 */
async function ensureDatabaseSchema(sql: any) {
  if (schemaMigrated) return;
  try {
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS apellido VARCHAR(100) DEFAULT ''`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS usuario VARCHAR(50)`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS correo VARCHAR(150)`;
    await sql`ALTER TABLE clientes ADD COLUMN IF NOT EXISTS tipo_deuda VARCHAR(50) DEFAULT 'Préstamo personal'`;
    schemaMigrated = true;
  } catch (err) {
    console.warn('Aviso al verificar migración automática de esquema:', err);
  }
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

  try {
    // 1. Endpoint de Salud: GET /api/health
    if (recurso === 'health') {
      const dbConfigured = isDbConfigured();
      let dbStatus = 'not_configured';

      if (dbConfigured) {
        try {
          const sql = getDb();
          await ensureDatabaseSchema(sql);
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

    // 2. AUTENTICACIÓN CENTRALIZADA EN LA NUBE (Multi-dispositivo)
    // POST /api/auth/register
    if (recurso === 'auth' && subrecurso === 'register' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada en el servidor (DATABASE_URL ausente).' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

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
      await ensureDatabaseSchema(sql);

      const body = event.body ? JSON.parse(event.body) : {};
      const { usuarioOEmail, contrasena } = body;

      if (!usuarioOEmail || !contrasena) {
        return respuestaJSON(400, { error: 'Ingresa tu usuario/correo y contraseña.' });
      }

      const termino = String(usuarioOEmail).trim().toLowerCase();

      // Buscar por usuario, correo o nombre
      const usuarios = await sql`
        SELECT id, nombre, apellido, usuario, correo, contrasena_hash, fecha_creacion
        FROM usuarios
        WHERE LOWER(COALESCE(usuario, '')) = ${termino}
           OR LOWER(COALESCE(correo, '')) = ${termino}
           OR LOWER(COALESCE(nombre, '')) = ${termino}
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

      // Descargar todos los datos asociados a este usuario en Neon
      const [clientes, tarjetas, categorias, deudas, pagos] = await Promise.all([
        sql`SELECT id, usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion FROM clientes WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL`,
        sql`SELECT id, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago, color_personalizado, fecha_creacion FROM tarjetas WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL`,
        sql`SELECT id, usuario_id, nombre FROM categorias_deuda WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL`,
        sql`SELECT id, cliente_id, categoria_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago, fecha_creacion FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL)`,
        sql`SELECT id, cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion, fecha_creacion FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId} OR usuario_id IS NULL)`,
      ]);

      return respuestaJSON(200, {
        success: true,
        usuario: {
          id: Number(usuarioDB.id),
          nombre: usuarioDB.nombre,
          apellido: usuarioDB.apellido || '',
          usuario: usuarioDB.usuario || usuarioDB.nombre.toLowerCase().replace(/\s+/g, ''),
          correo: usuarioDB.correo || '',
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

    // POST /api/auth/recover -> Restablecer contraseña
    if (recurso === 'auth' && subrecurso === 'recover' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada en el servidor (DATABASE_URL ausente).' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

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
        WHERE LOWER(COALESCE(correo, '')) = ${correoNorm} 
          AND LOWER(COALESCE(nombre, '')) = ${nombreNorm} 
          AND LOWER(COALESCE(apellido, '')) = ${apellidoNorm}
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
      await ensureDatabaseSchema(sql);
      const token = subrecurso;

      const clientes = await sql`
        SELECT id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion 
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
          tipo_cliente: cliente.tipo_deuda || cliente.tipo_cliente,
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

    // 4. Sincronización Bidireccional Segura: POST /api/sync
    if (recurso === 'sync' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, {
          error: 'Base de datos no configurada en el servidor. Configura DATABASE_URL en Netlify.',
        });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const body = event.body ? JSON.parse(event.body) : {};
      const { clientes = [], tarjetas = [], deudas = [], pagos = [], usuario = null } = body;

      let usuarioId = usuario?.id;

      // 4.1 Sincronizar o verificar usuario administrador (sin requerir constraint UNIQUE)
      if (usuario && usuario.nombre) {
        const userLogin = (usuario.usuario || usuario.nombre).toLowerCase().replace(/\s+/g, '');
        const userEmail = (usuario.correo || 'admin@kontia.app').toLowerCase().trim();

        const existente = await sql`
          SELECT id FROM usuarios
          WHERE LOWER(COALESCE(usuario, '')) = ${userLogin}
             OR LOWER(COALESCE(correo, '')) = ${userEmail}
             OR id = ${usuario.id || 0}
          LIMIT 1
        `;

        if (existente.length > 0) {
          usuarioId = existente[0].id;
          await sql`
            UPDATE usuarios SET
              nombre = ${usuario.nombre},
              apellido = ${usuario.apellido || ''},
              usuario = ${userLogin},
              correo = ${userEmail},
              contrasena_hash = COALESCE(${usuario.contrasena}, contrasena_hash)
            WHERE id = ${usuarioId}
          `;
        } else {
          const insertado = await sql`
            INSERT INTO usuarios (nombre, apellido, usuario, correo, contrasena_hash)
            VALUES (
              ${usuario.nombre},
              ${usuario.apellido || ''},
              ${userLogin},
              ${userEmail},
              ${usuario.contrasena || 'offline_hash'}
            )
            RETURNING id
          `;
          if (insertado.length > 0) {
            usuarioId = insertado[0].id;
          }
        }
      }

      // Mapa de ID local de cliente -> ID en Neon PostgreSQL
      const mapaClienteLocalARemoto = new Map<number, number>();

      // 4.2 Sincronizar clientes (cumpliendo el CHECK constraint: 'amigo', 'familiar', 'negocio', 'otro')
      for (const c of clientes) {
        if (!c.token_compartir || !c.nombre) continue;

        const tipoClientePermitido = ['amigo', 'familiar', 'negocio', 'otro'].includes(c.tipo_cliente)
          ? c.tipo_cliente
          : 'otro';

        const tipoDeudaStr = c.tipo_deuda || c.tipo_cliente || 'Préstamo personal';

        const clienteExistente = await sql`
          SELECT id FROM clientes WHERE token_compartir = ${c.token_compartir} LIMIT 1
        `;

        let idRemotoCliente: number;
        if (clienteExistente.length > 0) {
          idRemotoCliente = Number(clienteExistente[0].id);
          await sql`
            UPDATE clientes SET
              nombre = ${c.nombre},
              telefono = ${c.telefono || null},
              tipo_deuda = ${tipoDeudaStr},
              tipo_cliente = ${tipoClientePermitido},
              usuario_id = COALESCE(${usuarioId || c.usuario_id || null}, usuario_id)
            WHERE id = ${idRemotoCliente}
          `;
        } else {
          const nuevoCli = await sql`
            INSERT INTO clientes (usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir)
            VALUES (
              ${usuarioId || c.usuario_id || null},
              ${c.nombre},
              ${c.telefono || null},
              ${tipoDeudaStr},
              ${tipoClientePermitido},
              ${c.token_compartir}
            )
            RETURNING id
          `;
          idRemotoCliente = Number(nuevoCli[0].id);
        }

        if (c.id) {
          mapaClienteLocalARemoto.set(Number(c.id), idRemotoCliente);
        }
      }

      // Mapa de ID local de tarjeta -> ID en Neon PostgreSQL
      const mapaTarjetaLocalARemoto = new Map<number, number>();

      // 4.3 Sincronizar tarjetas sin duplicar
      for (const t of tarjetas) {
        if (!t.alias_tarjeta || !t.nombre_banco) continue;

        const tarjetaExistente = await sql`
          SELECT id FROM tarjetas 
          WHERE alias_tarjeta = ${t.alias_tarjeta} 
            AND nombre_banco = ${t.nombre_banco}
            AND (usuario_id = ${usuarioId || null} OR usuario_id IS NULL)
          LIMIT 1
        `;

        let idRemotoTarjeta: number;
        if (tarjetaExistente.length > 0) {
          idRemotoTarjeta = Number(tarjetaExistente[0].id);
          await sql`
            UPDATE tarjetas SET
              tipo_tarjeta = ${t.tipo_tarjeta || 'credito'},
              dia_corte = ${t.dia_corte || null},
              dia_limite_pago = ${t.dia_limite_pago || null},
              usuario_id = COALESCE(${usuarioId || t.usuario_id || null}, usuario_id)
            WHERE id = ${idRemotoTarjeta}
          `;
        } else {
          const nuevaTar = await sql`
            INSERT INTO tarjetas (usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago)
            VALUES (
              ${usuarioId || t.usuario_id || null},
              ${t.nombre_banco},
              ${t.tipo_tarjeta || 'credito'},
              ${t.alias_tarjeta},
              ${t.dia_corte || null},
              ${t.dia_limite_pago || null}
            )
            RETURNING id
          `;
          idRemotoTarjeta = Number(nuevaTar[0].id);
        }

        if (t.id) {
          mapaTarjetaLocalARemoto.set(Number(t.id), idRemotoTarjeta);
        }
      }

      // Mapa de ID local de deuda -> ID en Neon PostgreSQL
      const mapaDeudaLocalARemoto = new Map<number, number>();

      // 4.4 Sincronizar deudas asociadas al cliente remoto
      for (const d of deudas) {
        const idClienteRemoto = mapaClienteLocalARemoto.get(Number(d.cliente_id)) || Number(d.cliente_id);
        const idTarjetaRemota = d.tarjeta_id ? (mapaTarjetaLocalARemoto.get(Number(d.tarjeta_id)) || null) : null;

        // Verificar que el cliente exista en Neon
        const checkCli = await sql`SELECT id FROM clientes WHERE id = ${idClienteRemoto} LIMIT 1`;
        if (checkCli.length === 0) continue;

        // Evitar duplicar la misma deuda si ya se sincronizó antes
        const deudaExistente = await sql`
          SELECT id FROM deudas
          WHERE cliente_id = ${idClienteRemoto}
            AND monto_total = ${d.monto_total}
            AND COALESCE(descripcion, '') = ${d.descripcion || ''}
            AND fecha_registro = ${d.fecha_registro || new Date().toISOString().split('T')[0]}
          LIMIT 1
        `;

        let idDeudaRemota: number;
        if (deudaExistente.length > 0) {
          idDeudaRemota = Number(deudaExistente[0].id);
        } else {
          const nuevaDeuda = await sql`
            INSERT INTO deudas (cliente_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago)
            VALUES (
              ${idClienteRemoto},
              ${idTarjetaRemota},
              ${d.monto_total},
              ${d.descripcion || ''},
              ${d.fecha_registro || new Date().toISOString().split('T')[0]},
              ${d.fecha_limite_pago || null}
            )
            RETURNING id
          `;
          idDeudaRemota = Number(nuevaDeuda[0].id);
        }

        if (d.id) {
          mapaDeudaLocalARemoto.set(Number(d.id), idDeudaRemota);
        }
      }

      // 4.5 Sincronizar pagos asociados al cliente remoto
      for (const p of pagos) {
        const idClienteRemoto = mapaClienteLocalARemoto.get(Number(p.cliente_id)) || Number(p.cliente_id);
        const idDeudaRemota = p.deuda_id ? (mapaDeudaLocalARemoto.get(Number(p.deuda_id)) || null) : null;

        const checkCli = await sql`SELECT id FROM clientes WHERE id = ${idClienteRemoto} LIMIT 1`;
        if (checkCli.length === 0) continue;

        const pagoExistente = await sql`
          SELECT id FROM pagos
          WHERE cliente_id = ${idClienteRemoto}
            AND monto = ${p.monto}
            AND metodo_pago = ${p.metodo_pago || 'efectivo'}
            AND fecha_pago = ${p.fecha_pago || new Date().toISOString().split('T')[0]}
            AND COALESCE(descripcion, '') = ${p.descripcion || ''}
          LIMIT 1
        `;

        if (pagoExistente.length === 0) {
          await sql`
            INSERT INTO pagos (cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion)
            VALUES (
              ${idClienteRemoto},
              ${idDeudaRemota},
              ${p.monto},
              ${p.metodo_pago || 'efectivo'},
              ${p.fecha_pago || new Date().toISOString().split('T')[0]},
              ${p.descripcion || ''}
            )
          `;
        }
      }

      // 4.6 Sincronizar categorías de deuda personalizadas del usuario
      const categorias = body.categorias || [];
      for (const cat of categorias) {
        if (!cat.nombre) continue;
        const catExistente = await sql`
          SELECT id FROM categorias_deuda 
          WHERE nombre = ${cat.nombre} AND (usuario_id = ${usuarioId || null} OR usuario_id IS NULL)
          LIMIT 1
        `;
        if (catExistente.length === 0) {
          await sql`
            INSERT INTO categorias_deuda (usuario_id, nombre)
            VALUES (${usuarioId || cat.usuario_id || null}, ${cat.nombre})
          `;
        }
      }

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Datos sincronizados exitosamente con Neon PostgreSQL',
        timestamp: new Date().toISOString(),
      });
    }

    // 5. Eliminar cliente completo: DELETE /api/clientes/:id
    if (recurso === 'clientes' && subrecurso && event.httpMethod === 'DELETE') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }
      const sql = getDb();
      await ensureDatabaseSchema(sql);
      const clienteIdNum = Number(subrecurso);
      await sql`DELETE FROM deudas WHERE cliente_id = ${clienteIdNum}`;
      await sql`DELETE FROM pagos WHERE cliente_id = ${clienteIdNum}`;
      await sql`DELETE FROM clientes WHERE id = ${clienteIdNum}`;
      return respuestaJSON(200, { success: true, mensaje: 'Cliente eliminado correctamente en Neon' });
    }

    // 6. Eliminar cuenta de usuario completa: DELETE /api/usuarios/:id o DELETE /api/auth/account
    if (
      (recurso === 'usuarios' && subrecurso && event.httpMethod === 'DELETE') ||
      (recurso === 'auth' && subrecurso === 'account' && event.httpMethod === 'DELETE')
    ) {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }
      const sql = getDb();
      await ensureDatabaseSchema(sql);

      let usuarioIdNum = subrecurso && subrecurso !== 'account' ? Number(subrecurso) : 0;
      if (!usuarioIdNum && event.body) {
        try {
          const body = JSON.parse(event.body);
          usuarioIdNum = Number(body.usuarioId || body.id);
        } catch {}
      }

      if (!usuarioIdNum) {
        return respuestaJSON(400, { error: 'ID de usuario no especificado para eliminar cuenta.' });
      }

      // Borrado en cascada de todos los datos asociados en Neon PostgreSQL
      await sql`DELETE FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioIdNum})`;
      await sql`DELETE FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioIdNum})`;
      await sql`DELETE FROM clientes WHERE usuario_id = ${usuarioIdNum}`;
      await sql`DELETE FROM tarjetas WHERE usuario_id = ${usuarioIdNum}`;
      await sql`DELETE FROM categorias_deuda WHERE usuario_id = ${usuarioIdNum}`;
      await sql`DELETE FROM usuarios WHERE id = ${usuarioIdNum}`;

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Cuenta y todos sus datos asociados eliminados permanentemente de Neon PostgreSQL.',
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
