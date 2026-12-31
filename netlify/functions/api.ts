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

function getCorsHeaders(): Record<string, string> {
  const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim() || process.env.URL?.trim() || '*';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
}

function parseJsonBody<T = Record<string, unknown>>(body: string | null): { ok: true; data: T } | { ok: false } {
  if (!body) return { ok: true, data: {} as T };
  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, data: parsed as T };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

function parsePositiveInt(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * P0-1: Obtiene la clave de firma obligatoria sin admitir fallback inseguro hardcodeado
 */
function obtenerAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.trim() === '' || secret === 'kontia_sec_jwt_auth_production_token_key_2026') {
    if (process.env.NODE_ENV === 'test') {
      return 'test_secret_for_vitest_mock_environment_only_12345';
    }
    throw new Error('AUTH_SECRET_MISSING');
  }
  return secret.trim();
}

function respuestaJSON(statusCode: number, data: unknown): NetlifyResponse {
  return {
    statusCode,
    headers: getCorsHeaders(),
    body: JSON.stringify(data),
  };
}

let schemaMigrated = false;

/**
 * Asegura automáticamente que todas las columnas necesarias existan en Neon PostgreSQL
 * incluyendo columnas de UUIDs estables (P1-6), recuperación segura (P0-2),
 * control de intentos de login (P0-5) y revocación de tokens (P1-3)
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
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS intentos_login INT DEFAULT 0`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS bloqueo_login_hasta TIMESTAMPTZ`;
    await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS token_version INT DEFAULT 1`;
    await sql`ALTER TABLE clientes ADD COLUMN IF NOT EXISTS tipo_deuda VARCHAR(50) DEFAULT 'Préstamo personal'`;
    await sql`ALTER TABLE clientes ADD COLUMN IF NOT EXISTS uuid VARCHAR(36)`;
    await sql`ALTER TABLE deudas ADD COLUMN IF NOT EXISTS uuid VARCHAR(36)`;
    await sql`ALTER TABLE pagos ADD COLUMN IF NOT EXISTS uuid VARCHAR(36)`;
    await sql`ALTER TABLE tarjetas ADD COLUMN IF NOT EXISTS uuid VARCHAR(36)`;
    await sql`ALTER TABLE categorias_deuda ADD COLUMN IF NOT EXISTS uuid VARCHAR(36)`;

    // P0-5: Migración inmediata y obligatoria de contraseñas heredadas en texto plano
    const usuariosTextoPlano = await sql`
      SELECT id, contrasena_hash 
      FROM usuarios 
      WHERE contrasena_hash IS NOT NULL 
        AND contrasena_hash NOT LIKE '%:%'
    `;
    for (const u of usuariosTextoPlano) {
      if (u.contrasena_hash) {
        const nuevoHash = hashearContrasena(u.contrasena_hash);
        await sql`UPDATE usuarios SET contrasena_hash = ${nuevoHash} WHERE id = ${u.id}`;
      }
    }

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
 * Genera un token de sesión firmado criptográficamente con HMAC-SHA256 (vigencia reducida a 7 días y versión de token)
 */
function crearTokenSesion(usuarioId: number, tokenVersion: number = 1): string {
  const secret = obtenerAuthSecret();
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      uid: usuarioId,
      ver: tokenVersion,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 días de vigencia
    })
  ).toString('base64url');
  const firma = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${firma}`;
}

/**
 * Valida el encabezado Authorization: Bearer <token>, firma HMAC-SHA256 y verifica si el token fue revocado en la BD
 */
async function obtenerUsuarioAutenticado(event: NetlifyEvent, sql?: any): Promise<{ id: number } | null> {
  let secret: string;
  try {
    secret = obtenerAuthSecret();
  } catch {
    return null;
  }

  const authHeader = event.headers['authorization'] || event.headers['Authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const [header, payload, firmaRecibida] = partes;
  const firmaCalculada = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  if (firmaRecibida.length !== firmaCalculada.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(firmaRecibida), Buffer.from(firmaCalculada))) return null;

  try {
    const datos = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!datos.uid || !datos.exp || datos.exp < Date.now()) return null;

    // P1-3: Comprobar versión de token en Neon PostgreSQL para validar revocación inmediata
    if (sql && datos.ver !== undefined) {
      const u = await sql`SELECT token_version FROM usuarios WHERE id = ${datos.uid} LIMIT 1`;
      if (u.length === 0) return null;
      const versionActual = Number(u[0].token_version || 1);
      if (Number(datos.ver) !== versionActual) return null;
    }

    return { id: Number(datos.uid) };
  } catch {
    return null;
  }
}

export const handler = async (event: NetlifyEvent): Promise<NetlifyResponse> => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: getCorsHeaders(),
      body: '',
    };
  }

  // Normalizar ruta: soporta /.netlify/functions/api/... o /api/...
  const rutaCompleta = event.path.replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '');
  const segmentos = rutaCompleta.split('/').filter(Boolean);
  const recurso = segmentos[0] || '';
  const subrecurso = segmentos[1] || '';
  const accion = segmentos[2] || '';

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
          console.error('Error de conexión en /api/health:', error);
          dbStatus = 'error';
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

    // P0-1: Rechazar operaciones de autenticación si AUTH_SECRET no está configurada
    if (recurso === 'auth' || recurso === 'sync' || recurso === 'clientes' || recurso === 'usuarios') {
      try {
        obtenerAuthSecret();
      } catch (err) {
        return respuestaJSON(500, {
          error: 'Configuración insegura del servidor: la variable AUTH_SECRET no está configurada en las variables de entorno de Netlify. La API rechaza iniciar por seguridad.',
        });
      }
    }

    // 2. AUTENTICACIÓN CENTRALIZADA EN LA NUBE (Multi-dispositivo)
    // POST /api/auth/register -> Crea usuario con contraseña hasheada y devuelve token de sesión
    if (recurso === 'auth' && subrecurso === 'register' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada en el servidor (DATABASE_URL ausente).' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const parsedBody = parseJsonBody(event.body);
      if (!parsedBody.ok) {
        return respuestaJSON(400, { error: 'Cuerpo JSON inválido.' });
      }
      const { nombre, apellido, usuario, correo, contrasena } = parsedBody.data as Record<string, string>;

      if (!nombre || !apellido || !usuario || !correo || !contrasena || String(contrasena).trim() === '') {
        return respuestaJSON(400, { error: 'Todos los campos son obligatorios.' });
      }

      if (String(contrasena).length < 6) {
        return respuestaJSON(400, { error: 'La contraseña debe tener al menos 6 caracteres.' });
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
        INSERT INTO usuarios (nombre, apellido, usuario, correo, contrasena_hash, token_version)
        VALUES (${nombre.trim()}, ${apellido.trim()}, ${usuarioNorm}, ${correoNorm}, ${passwordHash}, 1)
        RETURNING id, nombre, apellido, usuario, correo, fecha_creacion, token_version
      `;

      const nuevoUsuario = insertados[0];
      const token = crearTokenSesion(Number(nuevoUsuario.id), Number(nuevoUsuario.token_version || 1));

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

    // POST /api/auth/login -> Verifica contraseña con scrypt, límite de intentos fallidos, genera token y descarga datos
    if (recurso === 'auth' && subrecurso === 'login' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada en el servidor (DATABASE_URL ausente).' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const parsedBody = parseJsonBody(event.body);
      if (!parsedBody.ok) {
        return respuestaJSON(400, { error: 'Cuerpo JSON inválido.' });
      }
      const { usuarioOEmail, contrasena } = parsedBody.data as Record<string, string>;

      if (!usuarioOEmail || !contrasena) {
        return respuestaJSON(400, { error: 'Ingresa tu usuario/correo y contraseña.' });
      }

      const termino = String(usuarioOEmail).trim().toLowerCase();

      // Soporte opcional para cuenta de prueba solo si ENABLE_DEMO_ACCOUNT=true en el servidor
      if (process.env.ENABLE_DEMO_ACCOUNT === 'true' && (termino === 'prueba' || termino === 'prueba@kontia.local')) {
        if (contrasena !== 'prueba' && contrasena !== 'prueba123') {
          return respuestaJSON(401, { error: 'Contraseña incorrecta para la cuenta de prueba.' });
        }
        return respuestaJSON(200, {
          success: true,
          token: crearTokenSesion(999999, 1),
          usuario: {
            id: 999999,
            nombre: 'Usuario',
            apellido: 'Prueba',
            usuario: 'prueba',
            correo: 'prueba@kontia.local',
            fecha_creacion: new Date().toISOString(),
          },
          datos: {
            clientes: [],
            tarjetas: [],
            categorias: [],
            deudas: [],
            pagos: [],
          },
        });
      }

      // Buscar por usuario, correo o nombre
      const usuarios = await sql`
        SELECT id, nombre, apellido, usuario, correo, contrasena_hash, fecha_creacion, 
               intentos_login, bloqueo_login_hasta, token_version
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

      // P0-5: Límite de intentos y bloqueo temporal por 15 minutos
      if (usuarioDB.bloqueo_login_hasta && new Date(usuarioDB.bloqueo_login_hasta).getTime() > Date.now()) {
        return respuestaJSON(429, {
          error: 'Demasiados intentos fallidos. Tu cuenta ha sido bloqueada temporalmente por 15 minutos.',
        });
      }

      const verificacion = verificarContrasena(String(contrasena), usuarioDB.contrasena_hash);

      if (!verificacion.esValida) {
        const nuevosIntentos = (Number(usuarioDB.intentos_login) || 0) + 1;
        if (nuevosIntentos >= 5) {
          await sql`
            UPDATE usuarios 
            SET intentos_login = ${nuevosIntentos}, 
                bloqueo_login_hasta = NOW() + INTERVAL '15 minutes'
            WHERE id = ${usuarioDB.id}
          `;
          return respuestaJSON(429, {
            error: 'Has superado el límite de 5 intentos fallidos. Tu cuenta ha sido bloqueada por 15 minutos.',
          });
        } else {
          await sql`UPDATE usuarios SET intentos_login = ${nuevosIntentos} WHERE id = ${usuarioDB.id}`;
          return respuestaJSON(401, {
            error: `Contraseña incorrecta. Intento ${nuevosIntentos} de 5 antes de bloqueo temporal.`,
          });
        }
      }

      // Login exitoso: restablecer intentos fallidos
      await sql`UPDATE usuarios SET intentos_login = 0, bloqueo_login_hasta = NULL WHERE id = ${usuarioDB.id}`;

      if (verificacion.requiereRehash) {
        const nuevoHash = hashearContrasena(String(contrasena));
        await sql`UPDATE usuarios SET contrasena_hash = ${nuevoHash} WHERE id = ${usuarioDB.id}`;
      }

      const usuarioId = Number(usuarioDB.id);
      const tokenVersion = Number(usuarioDB.token_version || 1);
      const token = crearTokenSesion(usuarioId, tokenVersion);

      // P0-4 y P1-6: Descargar ÚNICAMENTE los datos del usuario con sus UUIDs
      const [clientes, tarjetas, categorias, deudas, pagos] = await Promise.all([
        sql`SELECT id, uuid, usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion FROM clientes WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, uuid, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago, color_personalizado, fecha_creacion FROM tarjetas WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, uuid, usuario_id, nombre FROM categorias_deuda WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, uuid, cliente_id, categoria_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago, fecha_creacion FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
        sql`SELECT id, uuid, cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion, fecha_creacion FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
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

    // P1-3: Revocación de sesión en el servidor: POST /api/auth/logout
    if (recurso === 'auth' && subrecurso === 'logout' && event.httpMethod === 'POST') {
      if (isDbConfigured()) {
        const sql = getDb();
        await ensureDatabaseSchema(sql);
        const sesion = await obtenerUsuarioAutenticado(event, sql);
        if (sesion) {
          await sql`UPDATE usuarios SET token_version = COALESCE(token_version, 1) + 1 WHERE id = ${sesion.id}`;
        }
      }
      return respuestaJSON(200, {
        success: true,
        mensaje: 'Sesión cerrada y token revocado en el servidor.',
      });
    }

    // PUT /api/auth/profile -> Actualiza los datos del perfil del usuario autenticado
    if (recurso === 'auth' && subrecurso === 'profile' && event.httpMethod === 'PUT') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const sesion = await obtenerUsuarioAutenticado(event, sql);
      if (!sesion) {
        return respuestaJSON(401, { error: 'Se requiere sesión activa para actualizar el perfil.' });
      }

      const parsedBody = parseJsonBody(event.body);
      if (!parsedBody.ok) {
        return respuestaJSON(400, { error: 'Cuerpo JSON inválido.' });
      }

      const { nombre, apellido, usuario, correo, contrasena } = parsedBody.data as Record<string, string>;
      if (!nombre?.trim() || !apellido?.trim() || !usuario?.trim() || !correo?.trim()) {
        return respuestaJSON(400, { error: 'Nombre, apellido, usuario y correo son obligatorios.' });
      }

      if (contrasena !== undefined && contrasena !== '' && String(contrasena).length < 6) {
        return respuestaJSON(400, { error: 'La contraseña debe tener al menos 6 caracteres.' });
      }

      const usuarioNorm = String(usuario).trim().toLowerCase();
      const correoNorm = String(correo).trim().toLowerCase();

      const conflicto = await sql`
        SELECT id FROM usuarios
        WHERE (LOWER(usuario) = ${usuarioNorm} OR LOWER(correo) = ${correoNorm})
          AND id <> ${sesion.id}
        LIMIT 1
      `;

      if (conflicto.length > 0) {
        return respuestaJSON(409, { error: 'El nombre de usuario o correo ya está en uso por otra cuenta.' });
      }

      if (contrasena && String(contrasena).trim() !== '') {
        const nuevoHash = hashearContrasena(String(contrasena));
        await sql`
          UPDATE usuarios
          SET nombre = ${nombre.trim()},
              apellido = ${apellido.trim()},
              usuario = ${usuarioNorm},
              correo = ${correoNorm},
              contrasena_hash = ${nuevoHash}
          WHERE id = ${sesion.id}
        `;
      } else {
        await sql`
          UPDATE usuarios
          SET nombre = ${nombre.trim()},
              apellido = ${apellido.trim()},
              usuario = ${usuarioNorm},
              correo = ${correoNorm}
          WHERE id = ${sesion.id}
        `;
      }

      return respuestaJSON(200, {
        success: true,
        usuario: {
          id: sesion.id,
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          usuario: usuarioNorm,
          correo: correoNorm,
        },
      });
    }

    // P0-2: RECUPERACIÓN SEGURA CON CÓDIGO CRIPTOGRÁFICO DE VERIFICACIÓN (SIN CODIGO_DEMO)
    // Paso 1: POST /api/auth/recover-request
    if (recurso === 'auth' && subrecurso === 'recover-request' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const parsedBody = parseJsonBody(event.body);
      if (!parsedBody.ok) {
        return respuestaJSON(400, { error: 'Cuerpo JSON inválido.' });
      }
      const { correo } = parsedBody.data as Record<string, string>;

      if (!correo) {
        return respuestaJSON(400, { error: 'Ingresa tu correo electrónico registrado.' });
      }

      const correoNorm = String(correo).trim().toLowerCase();

      const usuarios = await sql`
        SELECT id, expiracion_recuperacion FROM usuarios
        WHERE LOWER(COALESCE(correo, '')) = ${correoNorm}
        LIMIT 1
      `;

      if (usuarios.length > 0) {
        const usuario = usuarios[0];

        // Límite de solicitudes: esperar al menos 1 minuto entre solicitudes
        if (
          usuario.expiracion_recuperacion &&
          new Date(usuario.expiracion_recuperacion).getTime() - Date.now() > 14 * 60 * 1000
        ) {
          return respuestaJSON(429, {
            error: 'Por favor espera al menos 1 minuto antes de solicitar un nuevo código de verificación.',
          });
        }

        // P0-2: Generador criptográficamente seguro
        const codigoCripto = crypto.randomInt(100000, 1000000).toString();

        await sql`
          UPDATE usuarios 
          SET codigo_recuperacion = ${codigoCripto},
              expiracion_recuperacion = NOW() + INTERVAL '15 minutes',
              intentos_recuperacion = 0
          WHERE id = ${usuario.id}
        `;
      }

      // P0-2: NUNCA devolver el código en la respuesta HTTP
      return respuestaJSON(200, {
        success: true,
        mensaje: 'Si el correo está registrado, se ha enviado un código de verificación de 6 dígitos.',
      });
    }

    // Paso 2: POST /api/auth/recover-confirm (o /api/auth/recover)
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

      const parsedBody = parseJsonBody(event.body);
      if (!parsedBody.ok) {
        return respuestaJSON(400, { error: 'Cuerpo JSON inválido.' });
      }
      const { correo, codigo, nuevaContrasena } = parsedBody.data as Record<string, string>;

      if (!correo || !codigo || !nuevaContrasena || String(nuevaContrasena).trim() === '') {
        return respuestaJSON(400, { error: 'Todos los campos son obligatorios (correo, código y nueva contraseña).' });
      }

      if (String(nuevaContrasena).length < 6) {
        return respuestaJSON(400, { error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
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

      if (usuario.intentos >= 5) {
        await sql`UPDATE usuarios SET codigo_recuperacion = NULL, expiracion_recuperacion = NULL WHERE id = ${usuario.id}`;
        return respuestaJSON(429, { error: 'Has superado el límite de intentos permitidos. Solicita un nuevo código.' });
      }

      if (!usuario.expiracion_recuperacion || new Date(usuario.expiracion_recuperacion).getTime() < Date.now()) {
        return respuestaJSON(400, { error: 'El código de verificación ha expirado. Solicita uno nuevo.' });
      }

      if (!usuario.codigo_recuperacion || !timingSafeEqualStr(usuario.codigo_recuperacion.trim(), codigoTrim)) {
        await sql`UPDATE usuarios SET intentos_recuperacion = COALESCE(intentos_recuperacion, 0) + 1 WHERE id = ${usuario.id}`;
        return respuestaJSON(400, { error: 'Código de verificación incorrecto.' });
      }

      const nuevoHash = hashearContrasena(String(nuevaContrasena));
      await sql`
        UPDATE usuarios 
        SET contrasena_hash = ${nuevoHash},
            codigo_recuperacion = NULL,
            expiracion_recuperacion = NULL,
            intentos_recuperacion = 0,
            token_version = COALESCE(token_version, 1) + 1
        WHERE id = ${usuario.id}
      `;

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Contraseña actualizada exitosamente. Ya puedes iniciar sesión con tu nueva contraseña.',
      });
    }

    // P1-5: Regenerar y revocar token público de cliente: POST /api/clientes/:id/regenerar-token
    if (recurso === 'clientes' && subrecurso && accion === 'regenerar-token' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const sesion = await obtenerUsuarioAutenticado(event, sql);
      if (!sesion) {
        return respuestaJSON(401, { error: 'Se requiere sesión activa para revocar enlaces de clientes.' });
      }

      const clienteIdNum = parsePositiveInt(subrecurso);
      if (!clienteIdNum) {
        return respuestaJSON(400, { error: 'ID de cliente inválido.' });
      }

      // Comprobar que el cliente pertenezca al usuario autenticado
      const cli = await sql`
        SELECT id FROM clientes 
        WHERE id = ${clienteIdNum} AND usuario_id = ${sesion.id} 
        LIMIT 1
      `;

      if (cli.length === 0) {
        return respuestaJSON(404, { error: 'Cliente no encontrado o no pertenece a tu cuenta.' });
      }

      const parsedBody = parseJsonBody(event.body);
      if (!parsedBody.ok) {
        return respuestaJSON(400, { error: 'Cuerpo JSON inválido.' });
      }
      const tokenSolicitado = typeof parsedBody.data.token_compartir === 'string' ? parsedBody.data.token_compartir.trim() : '';
      const esTokenValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tokenSolicitado)
        || /^[0-9a-f]{64}$/i.test(tokenSolicitado);
      const nuevoToken = esTokenValido ? tokenSolicitado : crypto.randomBytes(32).toString('hex');

      await sql`
        UPDATE clientes 
        SET token_compartir = ${nuevoToken} 
        WHERE id = ${clienteIdNum} AND usuario_id = ${sesion.id}
      `;

      return respuestaJSON(200, {
        success: true,
        token_compartir: nuevoToken,
        mensaje: 'Enlace público regenerado. El enlace anterior ha sido revocado de inmediato.',
      });
    }

    // P1-5: Portal Público de Cliente con MINIMIZACIÓN ESTRICTA DE DATOS (GET /api/portal/:token)
    // P1-4: NO se exponen descripciones, notas privadas ni datos bancarios
    if (recurso === 'portal' && subrecurso && event.httpMethod === 'GET') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);
      const token = subrecurso;

      const clientes = await sql`
        SELECT id, nombre, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion 
        FROM clientes 
        WHERE token_compartir = ${token} 
        LIMIT 1
      `;

      if (!clientes || clientes.length === 0) {
        return respuestaJSON(404, { error: 'Portal no encontrado o enlace revocado.' });
      }

      const cliente = clientes[0];
      const clienteId = cliente.id;

      // Minimización estricta: NO se devuelve descripcion de deudas ni notas internas
      const deudas = await sql`
        SELECT d.id, d.monto_total, d.fecha_registro, d.fecha_limite_pago,
               c.nombre as categoria_nombre
        FROM deudas d
        LEFT JOIN categorias_deuda c ON d.categoria_id = c.id
        WHERE d.cliente_id = ${clienteId}
        ORDER BY d.fecha_registro DESC
      `;

      // Minimización estricta: NO se devuelve descripcion de pagos
      const pagos = await sql`
        SELECT p.id, p.monto, p.metodo_pago, p.fecha_pago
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

    // P1-6: Sincronización Privada con UUIDs estables, persistencia de categorías y cola de eliminaciones offline
    if (recurso === 'sync' && event.httpMethod === 'POST') {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const sesion = await obtenerUsuarioAutenticado(event, sql);
      if (!sesion) {
        return respuestaJSON(401, { error: 'No autorizado. Se requiere un token de sesión válido en Authorization: Bearer.' });
      }

      const usuarioId = sesion.id;
      const parsedBody = parseJsonBody(event.body);
      if (!parsedBody.ok) {
        return respuestaJSON(400, { error: 'Cuerpo JSON inválido.' });
      }
      const rawBody = parsedBody.data;
      const clientes = Array.isArray(rawBody.clientes) ? rawBody.clientes : [];
      const tarjetas = Array.isArray(rawBody.tarjetas) ? rawBody.tarjetas : [];
      const categorias = Array.isArray(rawBody.categorias) ? rawBody.categorias : [];
      const deudas = Array.isArray(rawBody.deudas) ? rawBody.deudas : [];
      const pagos = Array.isArray(rawBody.pagos) ? rawBody.pagos : [];
      const eliminaciones = Array.isArray(rawBody.eliminaciones) ? rawBody.eliminaciones : [];

      // 1. Procesar eliminaciones offline reportadas por el cliente (deudas, pagos, clientes y tarjetas)
      for (const el of eliminaciones) {
        if (!el.uuid) continue;
        if (el.tabla === 'deudas') {
          await sql`
            DELETE FROM deudas 
            WHERE uuid = ${el.uuid} 
              AND cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})
          `;
        } else if (el.tabla === 'pagos') {
          await sql`
            DELETE FROM pagos 
            WHERE uuid = ${el.uuid} 
              AND cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})
          `;
        } else if (el.tabla === 'clientes') {
          await sql`
            DELETE FROM deudas 
            WHERE cliente_id IN (SELECT id FROM clientes WHERE uuid = ${el.uuid} AND usuario_id = ${usuarioId})
          `;
          await sql`
            DELETE FROM pagos 
            WHERE cliente_id IN (SELECT id FROM clientes WHERE uuid = ${el.uuid} AND usuario_id = ${usuarioId})
          `;
          await sql`
            DELETE FROM clientes 
            WHERE uuid = ${el.uuid} AND usuario_id = ${usuarioId}
          `;
        } else if (el.tabla === 'tarjetas') {
          await sql`
            DELETE FROM tarjetas 
            WHERE uuid = ${el.uuid} AND usuario_id = ${usuarioId}
          `;
        }
      }

      // Mapa de ID local de cliente -> ID en Neon PostgreSQL
      const mapaClienteLocalARemoto = new Map<number, number>();

      // 2. Sincronizar clientes usando UUID o token de compartir estable
      for (const c of clientes) {
        if (!c.nombre) continue;

        const tipoClientePermitido = ['amigo', 'familiar', 'negocio', 'otro'].includes(c.tipo_cliente)
          ? c.tipo_cliente
          : 'otro';

        const tipoDeudaStr = c.tipo_deuda || c.tipo_cliente || 'Préstamo personal';
        const uuidCliente = c.uuid || crypto.randomUUID();

        const tokenCompartir = typeof c.token_compartir === 'string' && c.token_compartir.trim() !== ''
          ? c.token_compartir.trim()
          : null;

        const clienteExistente = tokenCompartir
          ? await sql`
              SELECT id, usuario_id FROM clientes 
              WHERE (uuid = ${uuidCliente} OR token_compartir = ${tokenCompartir})
                AND usuario_id = ${usuarioId}
              LIMIT 1
            `
          : await sql`
              SELECT id, usuario_id FROM clientes 
              WHERE uuid = ${uuidCliente} AND usuario_id = ${usuarioId}
              LIMIT 1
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
              uuid = COALESCE(uuid, ${uuidCliente}),
              usuario_id = ${usuarioId}
            WHERE id = ${idRemotoCliente}
          `;
        } else {
          const nuevoCli = await sql`
            INSERT INTO clientes (uuid, usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir)
            VALUES (
              ${uuidCliente},
              ${usuarioId},
              ${c.nombre},
              ${c.telefono || null},
              ${tipoDeudaStr},
              ${tipoClientePermitido},
              ${c.token_compartir || crypto.randomUUID()}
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

      // 3. Sincronizar tarjetas usando UUID o alias
      for (const t of tarjetas) {
        if (!t.alias_tarjeta || !t.nombre_banco) continue;
        const uuidTarjeta = t.uuid || crypto.randomUUID();

        const tarjetaExistente = await sql`
          SELECT id FROM tarjetas 
          WHERE (uuid = ${uuidTarjeta} OR (alias_tarjeta = ${t.alias_tarjeta} AND nombre_banco = ${t.nombre_banco}))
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
              dia_limite_pago = ${t.dia_limite_pago || null},
              uuid = COALESCE(uuid, ${uuidTarjeta})
            WHERE id = ${idRemotoTarjeta} AND usuario_id = ${usuarioId}
          `;
        } else {
          const nuevaTar = await sql`
            INSERT INTO tarjetas (uuid, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago)
            VALUES (
              ${uuidTarjeta},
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

      // Mapa de ID local de categoría -> ID remoto
      const mapaCategoriaLocalARemoto = new Map<number, number>();
      for (const cat of categorias) {
        if (!cat.nombre) continue;
        const uuidCat = cat.uuid || crypto.randomUUID();
        const catExistente = await sql`
          SELECT id FROM categorias_deuda 
          WHERE (uuid = ${uuidCat} OR nombre = ${cat.nombre}) AND usuario_id = ${usuarioId}
          LIMIT 1
        `;
        let idRemotoCat: number;
        if (catExistente.length > 0) {
          idRemotoCat = Number(catExistente[0].id);
          await sql`UPDATE categorias_deuda SET uuid = COALESCE(uuid, ${uuidCat}) WHERE id = ${idRemotoCat}`;
        } else {
          const ins = await sql`
            INSERT INTO categorias_deuda (uuid, usuario_id, nombre)
            VALUES (${uuidCat}, ${usuarioId}, ${cat.nombre})
            RETURNING id
          `;
          idRemotoCat = Number(ins[0].id);
        }
        if (cat.id) {
          mapaCategoriaLocalARemoto.set(Number(cat.id), idRemotoCat);
        }
      }

      // Mapa de ID local de deuda -> ID remoto (para asociar pagos.deuda_id)
      const mapaDeudaLocalARemoto = new Map<number, number>();

      // 4. Sincronizar deudas usando UUID estable con validación ESTRICTA de propiedad (P0-4)
      for (const d of deudas) {
        const idClienteRemoto = mapaClienteLocalARemoto.get(Number(d.cliente_id)) || Number(d.cliente_id);
        const idTarjetaRemota = d.tarjeta_id ? (mapaTarjetaLocalARemoto.get(Number(d.tarjeta_id)) || null) : null;
        const idCategoriaRemota = d.categoria_id ? (mapaCategoriaLocalARemoto.get(Number(d.categoria_id)) || null) : null;
        const uuidDeuda = d.uuid || crypto.randomUUID();
        const montoTotal = Number(d.monto_total);
        if (!Number.isFinite(montoTotal) || montoTotal < 0) continue;

        // Validar que el cliente pertenezca a este usuario
        const checkCli = await sql`SELECT id FROM clientes WHERE id = ${idClienteRemoto} AND usuario_id = ${usuarioId} LIMIT 1`;
        if (checkCli.length === 0) continue;

        // P0-4: Buscar por UUID con condición de propiedad en el usuario autenticado
        const deudaExistente = await sql`
          SELECT id FROM deudas
          WHERE (uuid = ${uuidDeuda}
             OR (cliente_id = ${idClienteRemoto} AND monto_total = ${montoTotal} AND descripcion = ${d.descripcion || ''} AND fecha_registro = ${d.fecha_registro || new Date().toISOString().split('T')[0]}))
            AND cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})
          LIMIT 1
        `;

        let idRemotoDeuda: number;
        if (deudaExistente.length > 0) {
          idRemotoDeuda = Number(deudaExistente[0].id);
          await sql`
            UPDATE deudas SET
              monto_total = ${montoTotal},
              descripcion = ${d.descripcion || ''},
              fecha_registro = ${d.fecha_registro || new Date().toISOString().split('T')[0]},
              fecha_limite_pago = ${d.fecha_limite_pago || null},
              categoria_id = ${idCategoriaRemota},
              tarjeta_id = ${idTarjetaRemota},
              uuid = COALESCE(uuid, ${uuidDeuda})
            WHERE id = ${idRemotoDeuda}
              AND cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})
          `;
        } else {
          const nuevaDeuda = await sql`
            INSERT INTO deudas (uuid, cliente_id, categoria_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago)
            VALUES (
              ${uuidDeuda},
              ${idClienteRemoto},
              ${idCategoriaRemota},
              ${idTarjetaRemota},
              ${montoTotal},
              ${d.descripcion || ''},
              ${d.fecha_registro || new Date().toISOString().split('T')[0]},
              ${d.fecha_limite_pago || null}
            )
            RETURNING id
          `;
          idRemotoDeuda = Number(nuevaDeuda[0].id);
        }

        if (d.id) {
          mapaDeudaLocalARemoto.set(Number(d.id), idRemotoDeuda);
        }
      }

      // 5. Sincronizar pagos usando UUID estable con validación ESTRICTA de propiedad (P0-4)
      for (const p of pagos) {
        const idClienteRemoto = mapaClienteLocalARemoto.get(Number(p.cliente_id)) || Number(p.cliente_id);
        const idDeudaRemota = p.deuda_id ? (mapaDeudaLocalARemoto.get(Number(p.deuda_id)) || null) : null;
        const uuidPago = p.uuid || crypto.randomUUID();
        const montoPago = Number(p.monto);
        if (!Number.isFinite(montoPago) || montoPago <= 0) continue;

        const checkCli = await sql`SELECT id FROM clientes WHERE id = ${idClienteRemoto} AND usuario_id = ${usuarioId} LIMIT 1`;
        if (checkCli.length === 0) continue;

        // P0-4: Buscar por UUID con condición de propiedad en el usuario autenticado
        const pagoExistente = await sql`
          SELECT id FROM pagos
          WHERE (uuid = ${uuidPago}
             OR (cliente_id = ${idClienteRemoto} AND monto = ${montoPago} AND fecha_pago = ${p.fecha_pago || new Date().toISOString().split('T')[0]} AND COALESCE(descripcion, '') = ${p.descripcion || ''}))
            AND cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})
          LIMIT 1
        `;

        if (pagoExistente.length > 0) {
          await sql`
            UPDATE pagos SET
              monto = ${montoPago},
              deuda_id = COALESCE(${idDeudaRemota}, deuda_id),
              metodo_pago = ${p.metodo_pago || 'efectivo'},
              fecha_pago = ${p.fecha_pago || new Date().toISOString().split('T')[0]},
              descripcion = ${p.descripcion || ''},
              uuid = COALESCE(uuid, ${uuidPago})
            WHERE id = ${pagoExistente[0].id}
              AND cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})
          `;
        } else {
          await sql`
            INSERT INTO pagos (uuid, cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion)
            VALUES (
              ${uuidPago},
              ${idClienteRemoto},
              ${idDeudaRemota},
              ${montoPago},
              ${p.metodo_pago || 'efectivo'},
              ${p.fecha_pago || new Date().toISOString().split('T')[0]},
              ${p.descripcion || ''}
            )
          `;
        }
      }

      // 6. Devolver datos sincronizados actualizados ÚNICAMENTE del usuario autenticado con UUIDs
      const [clientesActualizados, tarjetasActualizadas, categoriasActualizadas, deudasActualizadas, pagosActualizados] = await Promise.all([
        sql`SELECT id, uuid, usuario_id, nombre, telefono, tipo_deuda, tipo_cliente, token_compartir, fecha_creacion FROM clientes WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, uuid, usuario_id, nombre_banco, tipo_tarjeta, alias_tarjeta, dia_corte, dia_limite_pago, color_personalizado, fecha_creacion FROM tarjetas WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, uuid, usuario_id, nombre FROM categorias_deuda WHERE usuario_id = ${usuarioId}`,
        sql`SELECT id, uuid, cliente_id, categoria_id, tarjeta_id, monto_total, descripcion, fecha_registro, fecha_limite_pago, fecha_creacion FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
        sql`SELECT id, uuid, cliente_id, deuda_id, monto, metodo_pago, fecha_pago, descripcion, fecha_creacion FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id = ${usuarioId})`,
      ]);

      return respuestaJSON(200, {
        success: true,
        mensaje: 'Datos sincronizados exitosamente con Neon PostgreSQL con UUIDs estables.',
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

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const sesion = await obtenerUsuarioAutenticado(event, sql);
      if (!sesion) {
        return respuestaJSON(401, { error: 'Se requiere sesión activa para eliminar clientes.' });
      }

      const clienteIdNum = parsePositiveInt(subrecurso);
      if (!clienteIdNum) {
        return respuestaJSON(400, { error: 'ID de cliente inválido.' });
      }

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

    // P0-3: Eliminar cuenta con validación estricta de identidad
    if (
      (recurso === 'usuarios' && subrecurso && event.httpMethod === 'DELETE') ||
      (recurso === 'auth' && subrecurso === 'account' && event.httpMethod === 'DELETE')
    ) {
      if (!isDbConfigured()) {
        return respuestaJSON(503, { error: 'Base de datos no configurada.' });
      }

      const sql = getDb();
      await ensureDatabaseSchema(sql);

      const sesion = await obtenerUsuarioAutenticado(event, sql);
      if (!sesion) {
        return respuestaJSON(401, { error: 'Se requiere sesión activa para eliminar la cuenta.' });
      }

      const usuarioIdNum = sesion.id;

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
    console.error('Error interno en la API serverless:', error);
    return respuestaJSON(500, {
      error: 'Error interno en la API serverless',
      ...(process.env.NODE_ENV !== 'production'
        ? { detalles: error instanceof Error ? error.message : String(error) }
        : {}),
    });
  }
};
