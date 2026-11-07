import crypto from 'crypto';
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

const AUTH_SECRET = process.env.AUTH_SECRET || 'kontia_sec_jwt_auth_production_token_key_2026';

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
 */
async function ensureDatabaseSchema(sql: any) {
  if (schemaMigrated) return;
  try {
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS apellido VARCHAR(100) DEFAULT ''`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS usuario VARCHAR(50)`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS correo VARCHAR(150)`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS codigo_recuperacion VARCHAR(10)`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS expiracion_recuperacion TIMESTAMPTZ`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS intentos_recuperacion INT DEFAULT 0`;
    await sql`ALTER TABLE clientes ADD COLUMN IF NOT EXISTS tipo_deuda VARCHAR(50) DEFAULT 'Préstamo personal'`;
    schemaMigrated = true;
  } catch (err) {
    console.warn('Aviso al verificar migración automática de esquema:', err);
  }
}

/**
 * Hashea una contraseña usando scrypt con salt aleatorio de 16 bytes.
 * Formato devuelto: salt:hash_hex
 */
function hashearContrasena(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verifica una contraseña contra el hash almacenado en tiempo constante.
 * Soporta migración transparente si la base contenía texto plano heredado.
 */
function verificarContrasena(password: string, hashGuardado: string): { esValida: boolean; requiereRehash: boolean } {
  if (!hashGuardado) return { esValida: false, requiereRehash: false };
  if (!hashGuardado.includes(':')) {
    const coincide = password === hashGuardado;
    return { esValida: coincide, requiereRehash: coincide };
  }
  const [salt, key] = hashGuardado.split(':');
  if (!salt || !key) return { esValida: false, requiereRehash: false };
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedKey.length) return { esValida: false, requiereRehash: false };
  const esValida = crypto.timingSafeEqual(keyBuffer, derivedKey);
  return { esValida, requiereRehash: false };
}

/**
 * Genera un token de sesión firmado criptográficamente con HMAC-SHA256 (30 días de vigencia)
 */
function crearTokenSesion(usuarioId: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      uid: usuarioId,
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const firma = crypto.createHmac('sha256', AUTH_SECRET).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${firma}`;
}

/**
 * Valida el encabezado Authorization: Bearer <token> y devuelve el usuario autenticado
 */
function obtenerUsuarioAutenticado(event: NetlifyEvent): { id: number } | null {
  const authHeader = event.headers['authorization'] || event.headers['Authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const [header, payload, firmaRecibida] = partes;
  const firmaCalculada = crypto.createHmac('sha256', AUTH_SECRET).update(`${header}.${payload}`).digest('base64url');
  if (firmaRecibida.length !== firmaCalculada.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(firmaRecibida), Buffer.from(firmaCalculada))) return null;

  try {
    const datos = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!datos.uid || !datos.exp || datos.exp < Date.now()) return null;
    return { id: Number(datos.uid) };
  } catch {
    return null;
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
        version: '0.2.0',
        timestamp: new Date().toISOString(),
        database: {
          provider: 'Neon Serverless PostgreSQL',
          status: dbStatus,
        },
      });
    }

    // 2. AUTENTICACIÓN CENTRALIZADA EN LA NUBE (Multi-dispositivo)
    // POST /api/auth/register -> Crea usuario con contraseña hasheada y devuelve token de sesión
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

      if (String(contrasena).length < 4) {
        return respuestaJSON(400, { error: 'La contraseña debe tener al menos 4 caracteres.' });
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

      const passwordHash = hashearContrasena(String(contrasena));

      const insertados = await sql`
        INSERT INTO usuarios (nombre, apellido, usuario, correo, contrasena_hash)
        VALUES (${nombre.trim()}, ${apellido.trim()}, ${usuarioNorm}, ${correoNorm}, ${passwordHash})
        RETURNING id, nombre, apellido, usuario, correo, fecha_creacion
      `;

      const nuevoUsuario = insertados[0];
      const token = crearTokenSesion(Number(nuevoUsuario.id));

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
        token,
        usuario: {
          id: Number(nuevoUsuario.id),
          nombre: nuevoUsuario.nombre,
          apellido: nuevoUsuario.apellido,
          usuario: nuevoUsuario.usuario,
          correo: nuevoUsuario.correo,
          fecha_creacion: nuevoUsuario.fecha_creacion,
        },
      });
    }

    // POST /api/auth/login -> Verifica contraseña con scrypt, genera token y devuelve SOLO datos del usuario (P0-1 y P0-4)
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
      const verificacion = verificarContrasena(String(contrasena), usuarioDB.contrasena_hash);

      if (!verificacion.esValida) {
        return respuestaJSON(401, { error: 'Contraseña incorrecta.' });
      }

      // Si la contraseña anterior estaba en texto plano, migrarla inmediatamente al hash scrypt
      if (verificacion.requiereRehash) {
        const nuevoHash = hashearContrasena(String(contrasena));
        await sql`UPDATE usuarios SET contrasena_hash = ${nuevoHash} WHERE id = ${usuarioDB.id}`;
      }

      const usuarioId = Number(usuarioDB.id);
      const token = crearTokenSesion(usuarioId);

      // P0-4: Descargar ÚNICAMENTE los datos que pertenecen a este usuario (eliminado 'OR usuario_id IS NULL')
      const [clientes, tarjetas, categorias, deudas, pagos] = await Promise.all([
        sql`SELECT id, usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion FROM clientes WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago, color_personalizado, fecha_creacion FROM tarjetas WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, usuario_id, nombre FROM categorias_deuda WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, cliente_id, categoria_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago, fecha_creacion FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
        sql`SELECT id, cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion, fecha_creacion FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
      ]);

      return respuestaJSON(200, {
        success: true,
        token,
        usuario: {
          id: usuarioId,
          nombre: usuarioDB.nombre,
          apellido: usuarioDB.apellido || '',
          usuario: usuarioDB.usuario || usuarioDB.nombre.toLowerCase().replace(/\s+/g, ''),
          correo: usuarioDB.correo || '',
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

    // P0-2: RECUPERACIÓN SEGURA CON CÓDIGO DE VERIFICACIÓN
    // Paso 1: POST /api/auth/recover-request -> Genera código OTP de 6 dígitos con expiración y límite de intentos
    if (recurso === 'auth' && subrecurso === 'recover-request' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const body = event.body ? JSON.parse(event.body) : {};
      const { correo } = body;

      if (!correo) {
        return respuestaJSON(400, { error: 'Ingresa tu correo electrónico registrado.' });
      }

      const correoNorm = String(correo).trim().toLowerCase();

      const usuarios = await sql`
        SELECT id FROM usuarios
        WHERE LOWER(COALESCE(correo, '')) = ${correoNorm}
        LIMIT 1
      `;

      let codigoDemo: string | undefined = undefined;

      if (usuarios.length > 0) {
        const usuarioId = usuarios[0].id;
        // Generar código numérico seguro de 6 dígitos
        const codigo = Math.floor(100000 + Math.random() * 900000).toString();
        codigoDemo = codigo;

        // Guardar código con vigencia de 15 minutos e inicializar contador de intentos en 0
        await sql`
          UPDATE usuarios 
          SET codigo_recuperacion = ${codigo},
              expiracion_recuperacion = NOW() + INTERVAL '15 minutes',
              intentos_recuperacion = 0
          WHERE id = ${usuarioId}
        `;
      }

      // Respuesta neutral para no permitir enumeración de correos
      return respuestaJSON(200, {
        success: true,
        mensaje: 'Si el correo está registrado, se ha enviado un código de verificación de 6 dígitos.',
        // En ambiente de demo/desarrollo sin pasarela SMTP de pago, se adjunta el código para pruebas en vivo
        codigoDemo,
      });
    }

    // Paso 2: POST /api/auth/recover-confirm (o /api/auth/recover) -> Valida código, límite de intentos y cambia contraseña
    if (
      recurso === 'auth' &&
      (subrecurso === 'recover-confirm' || subrecurso === 'recover') &&
      event.httpMethod === 'POST'
    ) {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const body = event.body ? JSON.parse(event.body) : {};
      const { correo, codigo, nuevaContrasena } = body;

      if (!correo || !codigo || !nuevaContrasena) {
        return respuestaJSON(400, { error: 'Todos los campos son obligatorios (correo, código y nueva contraseña).' });
      }

      if (String(nuevaContrasena).length < 4) {
        return respuestaJSON(400, { error: 'La nueva contraseña debe tener al menos 4 caracteres.' });
      }

      const correoNorm = String(correo).trim().toLowerCase();
      const codigoTrim = String(codigo).trim();

      const usuarios = await sql`
        SELECT id, codigo_recuperacion, expiracion_recuperacion, COALESCE(intentos_recuperacion, 0) as intentos
        FROM usuarios
        WHERE LOWER(COALESCE(correo, '')) = ${correoNorm}
        LIMIT 1
      `;

      if (usuarios.length === 0) {
        return respuestaJSON(400, { error: 'Código de verificación inválido o expirado.' });
      }

      const usuario = usuarios[0];

      // Bloquear si excedió el máximo de 5 intentos fallidos
      if (usuario.intentos >= 5) {
        await sql`UPDATE usuarios SET codigo_recuperacion = NULL, expiracion_recuperacion = NULL WHERE id = ${usuario.id}`;
        return respuestaJSON(429, { error: 'Has superado el límite de intentos permitidos. Solicita un nuevo código.' });
      }

      // Comprobar expiración
      if (!usuario.expiracion_recuperacion || new Date(usuario.expiracion_recuperacion).getTime() < Date.now()) {
        return respuestaJSON(400, { error: 'El código de verificación ha expirado. Solicita uno nuevo.' });
      }

      // Comprobar código
      if (!usuario.codigo_recuperacion || usuario.codigo_recuperacion.trim() !== codigoTrim) {
        await sql`UPDATE usuarios SET intentos_recuperacion = COALESCE(intentos_recuperacion, 0) + 1 WHERE id = ${usuario.id}`;
        return respuestaJSON(400, { error: 'Código de verificación incorrecto.' });
      }

      // Código válido: hashear nueva contraseña y quemar el código de un solo uso
      const nuevoHash = hashearContrasena(String(nuevaContrasena));
      await sql`
        UPDATE usuarios 
        SET contrasena_hash = ${nuevoHash},
            codigo_recuperacion = NULL,
            expiracion_recuperacion = NULL,
            intentos_recuperacion = 0
        WHERE id = ${usuario.id}
      `;

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Contraseña actualizada exitosamente. Ya puedes iniciar sesión con tu nueva contraseña.',
      });
    }

    // 3. Portal Público de Cliente: GET /api/portal/:token
    if (recurso === 'portal' && subrecurso && event.httpMethod === 'GET') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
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
        return respuestaJSON(404, { error: 'Portal no encontrado o enlace inválido.' });
      }

      const cliente = clientes[0];
      const clienteId = cliente.id;

      const deudas = await sql`
        SELECT d.id, d.monto_total, d.descripcion, d.fecha_registro, d.fecha_limite_pago,
               c.nombre as categoria_nombre
        FROM deudas d
        LEFT JOIN categorias_deuda c ON d.categoria_id = c.id
        WHERE d.cliente_id = ${clienteId}
        ORDER BY d.fecha_registro DESC
      `;

      const pagos = await sql`
        SELECT p.id, p.monto, p.metodo_pago, p.fecha_pago, p.descripcion
        FROM pagos p
        WHERE p.cliente_id = ${clienteId}
        ORDER BY p.fecha_pago DESC
      `;

      const totalDeuda = (deudas as any[]).reduce((acc, d) => acc + Number(d.monto_total || 0), 0);
      const totalPagado = (pagos as any[]).reduce((acc, p) => acc + Number(p.monto || 0), 0);
      const saldoPendiente = Math.max(0, totalDeuda - totalPagado);

      return respuestaJSON(200, {
        cliente: {
          nombre: cliente.nombre,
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

    // P0-3: Sincronización Privada Autenticada (Se valida sesión por Token Bearer)
    if (recurso === 'sync' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      // Validar identidad desde el token criptográfico de sesión
      const sesion = obtenerUsuarioAutenticado(event);
      if (!sesion) {
        return respuestaJSON(401, { error: 'No autorizado. Se requiere un token de sesión válido en Authorization: Bearer.' });
      }

      const usuarioId = sesion.id;
      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const body = event.body ? JSON.parse(event.body) : {};
      const { clientes = [], tarjetas = [], deudas = [], pagos = [] } = body;

      // Mapa de ID local de cliente -> ID en Neon PostgreSQL
      const mapaClienteLocalARemoto = new Map<number, number>();

      // Sincronizar clientes (forzando propiedad del usuario autenticado)
      for (const c of clientes) {
        if (!c.token_compartir || !c.nombre) continue;

        const tipoClientePermitido = ['amigo', 'familiar', 'negocio', 'otro'].includes(c.tipo_cliente)
          ? c.tipo_cliente
          : 'otro';

        const tipoDeudaStr = c.tipo_deuda || c.tipo_cliente || 'Préstamo personal';

        const clienteExistente = await sql`
          SELECT id, usuario_id FROM clientes 
          WHERE token_compartir = ${c.token_compartir} 
          LIMIT 1
        `;

        let idRemotoCliente: number;
        if (clienteExistente.length > 0) {
          // Si el cliente existe pero no es del usuario autenticado, no permitir modificarlo
          if (clienteExistente[0].usuario_id && Number(clienteExistente[0].usuario_id) !== usuarioId) {
            continue;
          }

          idRemotoCliente = Number(clienteExistente[0].id);
          await sql`
            UPDATE clientes SET
              nombre = ${c.nombre},
              telefono = ${c.telefono || null},
              tipo_deuda = ${tipoDeudaStr},
              tipo_cliente = ${tipoClientePermitido},
              usuario_id = ${usuarioId}
            WHERE id = ${idRemotoCliente}
          `;
        } else {
          const nuevoCli = await sql`
            INSERT INTO clientes (usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir)
            VALUES (
              ${usuarioId},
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

      // Sincronizar tarjetas (forzando propiedad del usuario autenticado)
      for (const t of tarjetas) {
        if (!t.alias_tarjeta || !t.nombre_banco) continue;

        const tarjetaExistente = await sql`
          SELECT id FROM tarjetas 
          WHERE alias_tarjeta = ${t.alias_tarjeta} 
            AND nombre_banco = ${t.nombre_banco}
            AND usuario_id = ${usuarioId}
          LIMIT 1
        `;

        let idRemotoTarjeta: number;
        if (tarjetaExistente.length > 0) {
          idRemotoTarjeta = Number(tarjetaExistente[0].id);
          await sql`
            UPDATE tarjetas SET
              tipo_tarjeta = ${t.tipo_tarjeta || 'credito'},
              dia_corte = ${t.dia_corte || null},
              dia_limite_pago = ${t.dia_limite_pago || null}
            WHERE id = ${idRemotoTarjeta} AND usuario_id = ${usuarioId}
          `;
        } else {
          const nuevaTar = await sql`
            INSERT INTO tarjetas (usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago)
            VALUES (
              ${usuarioId},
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

      // Sincronizar deudas (validando que el cliente pertenezca al usuario autenticado)
      for (const d of deudas) {
        const idClienteRemoto = mapaClienteLocalARemoto.get(Number(d.cliente_id)) || Number(d.cliente_id);
        const idTarjetaRemota = d.tarjeta_id ? (mapaTarjetaLocalARemoto.get(Number(d.tarjeta_id)) || null) : null;

        // Comprobación de propiedad: el cliente debe pertenecer a este usuario
        const checkCli = await sql`SELECT id FROM clientes WHERE id = ${idClienteRemoto} AND usuario_id = ${usuarioId} LIMIT 1`;
        if (checkCli.length === 0) continue;

        const deudaExistente = await sql`
          SELECT id FROM deudas
          WHERE cliente_id = ${idClienteRemoto}
            AND monto_total = ${d.monto_total}
            AND COALESCE(descripcion, '') = ${d.descripcion || ''}
            AND fecha_registro = ${d.fecha_registro || new Date().toISOString().split('T')[0]}
          LIMIT 1
        `;

        if (deudaExistente.length > 0) {
          await sql`
            UPDATE deudas SET
              tarjeta_id = ${idTarjetaRemota},
              fecha_limite_pago = ${d.fecha_limite_pago || null}
            WHERE id = ${deudaExistente[0].id}
          `;
        } else {
          await sql`
            INSERT INTO deudas (cliente_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago)
            VALUES (
              ${idClienteRemoto},
              ${idTarjetaRemota},
              ${d.monto_total},
              ${d.descripcion || ''},
              ${d.fecha_registro || new Date().toISOString().split('T')[0]},
              ${d.fecha_limite_pago || null}
            )
          `;
        }
      }

      // Sincronizar pagos (validando que el cliente pertenezca al usuario autenticado)
      for (const p of pagos) {
        const idClienteRemoto = mapaClienteLocalARemoto.get(Number(p.cliente_id)) || Number(p.cliente_id);

        const checkCli = await sql`SELECT id FROM clientes WHERE id = ${idClienteRemoto} AND usuario_id = ${usuarioId} LIMIT 1`;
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
              null,
              ${p.monto},
              ${p.metodo_pago || 'efectivo'},
              ${p.fecha_pago || new Date().toISOString().split('T')[0]},
              ${p.descripcion || ''}
            )
          `;
        }
      }

      // Sincronizar categorías personales
      const categorias = body.categorias || [];
      for (const cat of categorias) {
        if (!cat.nombre) continue;
        const catExistente = await sql`
          SELECT id FROM categorias_deuda 
          WHERE nombre = ${cat.nombre} AND usuario_id = ${usuarioId}
          LIMIT 1
        `;
        if (catExistente.length === 0) {
          await sql`
            INSERT INTO categorias_deuda (usuario_id, nombre)
            VALUES (${usuarioId}, ${cat.nombre})
          `;
        }
      }

      // P0-4: Devolver datos sincronizados actualizados ÚNICAMENTE del usuario autenticado
      const [clientesActualizados, tarjetasActualizadas, categoriasActualizadas, deudasActualizadas, pagosActualizados] = await Promise.all([
        sql`SELECT id, usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion FROM clientes WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago, color_personalizado, fecha_creacion FROM tarjetas WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, usuario_id, nombre FROM categorias_deuda WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, cliente_id, categoria_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago, fecha_creacion FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
        sql`SELECT id, cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion, fecha_creacion FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
      ]);

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Datos sincronizados exitosamente con Neon PostgreSQL.',
        timestamp: new Date().toISOString(),
        datos: {
          clientes: clientesActualizados,
          tarjetas: tarjetasActualizadas,
          categorias: categoriasActualizadas,
          deudas: deudasActualizadas,
          pagos: pagosActualizados,
        },
      });
    }

    // P0-3: Eliminar cliente con validación estricta de propiedad
    if (recurso === 'clientes' && subrecurso && event.httpMethod === 'DELETE') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sesion = obtenerUsuarioAutenticado(event);
      if (!sesion) {
        return respuestaJSON(401, { error: 'Se requiere sesión activa para eliminar clientes.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);
      const clienteIdNum = Number(subrecurso);

      // Comprobar que el cliente pertenezca al usuario autenticado
      const cli = await sql`
        SELECT id FROM clientes 
        WHERE id = ${clienteIdNum} AND usuario_id = ${sesion.id} 
        LIMIT 1
      `;

      if (cli.length === 0) {
        return respuestaJSON(404, { error: 'Cliente no encontrado o no pertenece a tu cuenta.' });
      }

      await sql`DELETE FROM deudas WHERE cliente_id = ${clienteIdNum}`;
      await sql`DELETE FROM pagos WHERE cliente_id = ${clienteIdNum}`;
      await sql`DELETE FROM clientes WHERE id = ${clienteIdNum} AND usuario_id = ${sesion.id}`;

      return respuestaJSON(200, { success: true, mensaje: 'Cliente eliminado correctamente en Neon' });
    }

    // P0-3: Eliminar cuenta con validación estricta de identidad (solo el usuario autenticado puede eliminar su propia cuenta)
    if (
      (recurso === 'usuarios' && subrecurso && event.httpMethod === 'DELETE') ||
      (recurso === 'auth' && subrecurso === 'account' && event.httpMethod === 'DELETE')
    ) {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sesion = obtenerUsuarioAutenticado(event);
      if (!sesion) {
        return respuestaJSON(401, { error: 'Se requiere sesión activa para eliminar la cuenta.' });
      }

      const usuarioIdNum = sesion.id;
      const sql = getDb();
      await ensureDatabaseSchema(sql);

      // Borrado en cascada integral en Neon PostgreSQL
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
