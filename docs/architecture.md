# Arquitectura del Sistema y Base de Datos • kontia

## 1. Stack Tecnológico

*   **Frontend:** React 18 con Vite, TypeScript y Tailwind CSS.
*   **Almacenamiento Local (Offline-first):** IndexedDB administrado mediante `Dexie.js` (esquema v3) con soporte para UUIDs estables universales y cola de eliminaciones diferidas (`offline_deletions`).
*   **PWA & Service Worker:** `vite-plugin-pwa` con Workbox para funcionamiento autónomo sin conexión, caché de activos y soporte nativo en iOS, iPadOS y Android.
*   **Backend Serverless:** Netlify Functions (`netlify/functions/api.ts`) en TypeScript con enrutamiento RESTful transparente bajo `/api/*`.
*   **Base de Datos en la Nube:** PostgreSQL Serverless en [Neon](https://neon.tech) con escalado automático y alta disponibilidad.
*   **Conector de Base de Datos:** `@neondatabase/serverless` para ejecución directa de consultas SQL preparadas sobre HTTP/WebSockets con latencia mínima.
*   **Seguridad Criptográfica:** Criptografía nativa de Node.js (`crypto.scryptSync`, `crypto.randomBytes`, `crypto.createHmac`, `crypto.timingSafeEqual`).

---

## 2. Arquitectura de Cuatro Capas (Híbrida Offline-First)

```
┌─────────────────────────────────────────────────────────────┐
│               CAPA CLIENTE / FRONTEND (PWA)                │
│   React 18 + Tailwind CSS + Lucide Icons + Service Worker   │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
      (Offline / Inmediato)          (Online / Sincronización)
               │                              │
               ▼                              ▼
┌─────────────────────────────┐ ┌─────────────────────────────┐
│  CAPA DE PERSISTENCIA LOCAL │ │     CAPA DE API REST        │
│   IndexedDB vía Dexie v3    │ │  Netlify Serverless Function│
│  - Clientes, Deudas, Pagos  │ │  (/api/auth, /api/sync,     │
│  - Tarjetas y Categorías    │ │   /api/portal, /api/clientes│
│  - Cola offline_deletions   │ │  - Validación Bearer HMAC   │
│  - UUIDs estables v4        │ │  - Hasheo scrypt seguro     │
└─────────────────────────────┘ └──────────────┬──────────────┘
                                               │
                                               ▼
                                ┌─────────────────────────────┐
                                │   CAPA DE NUBE RELACIONAL   │
                                │   Neon PostgreSQL Serverless│
                                │   - Aislamiento usuario_id  │
                                │   - Claves foráneas ON DELETE│
                                │   - Índices de rendimiento  │
                                └─────────────────────────────┘
```

### 1. Capa Local (IndexedDB / Dexie.js v3)
*   Todas las operaciones de creación, edición y borrado de clientes, tarjetas, deudas y abonos se completan en milisegundos en el dispositivo.
*   Cada entidad se genera con un `uuid` universal estandarizado para evitar colisiones de identificadores autoincrementables.
*   Los borrados realizados sin conexión se encolan en la tabla `offline_deletions` para garantizar que se propaguen fielmente a la nube al restablecer la conectividad.

### 2. Capa de Seguridad y Autorización
*   **Hasheo de Contraseñas:** Procesamiento en el backend mediante `scrypt` con sal criptográfica única de 16 bytes (`salt:hash`). Las contraseñas en texto plano nunca se guardan en la base de datos, nunca se devuelven en respuestas HTTP y nunca se almacenan en el almacenamiento local del navegador.
*   **Sesiones Autenticadas:** Generación de tokens de sesión compactos firmados con HMAC-SHA256 con vigencia de 30 días. Los endpoints privados (`/api/sync`, `/api/clientes/:id/regenerar-token`, `/api/clientes/:id` DELETE, `/api/auth/account` DELETE) verifican la firma y extraen la identidad del usuario directamente del token de sesión en la cabecera `Authorization: Bearer <token>`.
*   **Aislamiento Estricto Multiusuario:** Todas las consultas SQL filtran explícitamente por el `usuario_id` del token autenticado, erradicando consultas permisivas o globales.
*   **Recuperación Segura de Contraseña:** Flujo de 2 pasos con código numérico OTP de 6 dígitos con vigencia de 15 minutos, límite de 5 intentos fallidos y mensajes genéricos que impiden la enumeración de usuarios.

### 3. Capa de Sincronización Bidireccional (`/api/sync`)
*   Sincronización manual o automática al recuperar la conexión.
*   Procesamiento previo de eliminaciones diferidas reportadas por el cliente.
*   Inserción o actualización idempotente basada en `uuid`, preservando vínculos de `categoria_id` y `tarjeta_id`.
*   Mapeo consistente entre identificadores locales y remotos para evitar duplicación de movimientos.

### 4. Capa del Portal Público de Transparencia (`/portal/:token`)
*   Acceso de solo lectura para clientes finales mediante token de 64 caracteres.
*   Revocación y regeneración instantánea del enlace desde la interfaz de administración mediante `/api/clientes/:id/regenerar-token`.
*   Minimización de datos: la API expone únicamente los conceptos, fechas y montos necesarios para el cálculo de saldo, excluyendo datos bancarios sensibles, teléfonos o notas internas.
*   Integración directa para compartir por WhatsApp con mensajes personalizados.

---

## 3. Esquema de Base de Datos (PostgreSQL en Neon)

El script SQL completo y verificado se encuentra en `scripts/init-neon-db.sql`.

```sql
-- 1. Tabla de Usuarios (Administradores de kontia)
CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    apellido VARCHAR(100) NOT NULL DEFAULT '',
    usuario VARCHAR(50) UNIQUE NOT NULL,
    correo VARCHAR(150) UNIQUE NOT NULL,
    contrasena_hash VARCHAR(255) NOT NULL,
    codigo_recuperacion VARCHAR(10),
    expiracion_recuperacion TIMESTAMPTZ,
    intentos_recuperacion INT DEFAULT 0,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Tarjetas Bancarias (Crédito y Débito)
CREATE TABLE IF NOT EXISTS tarjetas (
    id SERIAL PRIMARY KEY,
    uuid VARCHAR(36) UNIQUE,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre_banco VARCHAR(100) NOT NULL,
    tipo_tarjeta VARCHAR(20) DEFAULT 'credito' CHECK (tipo_tarjeta IN ('debito', 'credito')),
    alias_tarjeta VARCHAR(100) NOT NULL,
    tipo_servicio VARCHAR(100),
    dia_corte INT CHECK (dia_corte BETWEEN 1 AND 31),
    dia_limite_pago INT CHECK (dia_limite_pago BETWEEN 1 AND 31),
    color_personalizado VARCHAR(100),
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabla de Clientes
CREATE TABLE IF NOT EXISTS clientes (
    id SERIAL PRIMARY KEY,
    uuid VARCHAR(36) UNIQUE,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(150) NOT NULL,
    telefono VARCHAR(30),
    tipo_deuda VARCHAR(50) DEFAULT 'Préstamo personal',
    tipo_cliente VARCHAR(50) DEFAULT 'amigo' CHECK (tipo_cliente IN ('amigo', 'familiar', 'negocio', 'otro')),
    token_compartir VARCHAR(64) UNIQUE NOT NULL,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Categorías Personalizables de Deuda
CREATE TABLE IF NOT EXISTS categorias_deuda (
    id SERIAL PRIMARY KEY,
    uuid VARCHAR(36) UNIQUE,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL
);

-- 5. Tabla de Deudas y Cargos
CREATE TABLE IF NOT EXISTS deudas (
    id SERIAL PRIMARY KEY,
    uuid VARCHAR(36) UNIQUE,
    cliente_id INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    categoria_id INT REFERENCES categorias_deuda(id) ON DELETE SET NULL,
    tarjeta_id INT REFERENCES tarjetas(id) ON DELETE SET NULL,
    monto_total DECIMAL(12, 2) NOT NULL,
    descripcion TEXT,
    fecha_registro DATE DEFAULT CURRENT_DATE,
    fecha_limite_pago DATE,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Tabla de Abonos y Pagos
CREATE TABLE IF NOT EXISTS pagos (
    id SERIAL PRIMARY KEY,
    uuid VARCHAR(36) UNIQUE,
    cliente_id INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    deuda_id INT REFERENCES deudas(id) ON DELETE SET NULL,
    monto DECIMAL(12, 2) NOT NULL,
    metodo_pago VARCHAR(20) NOT NULL CHECK (metodo_pago IN ('efectivo', 'transferencia')),
    fecha_pago DATE DEFAULT CURRENT_DATE,
    descripcion TEXT,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Índices de Rendimiento y Búsqueda Rápida
CREATE INDEX IF NOT EXISTS idx_usuarios_correo ON usuarios(correo);
CREATE INDEX IF NOT EXISTS idx_clientes_token ON clientes(token_compartir);
CREATE INDEX IF NOT EXISTS idx_clientes_usuario ON clientes(usuario_id);
CREATE INDEX IF NOT EXISTS idx_clientes_uuid ON clientes(uuid);
CREATE INDEX IF NOT EXISTS idx_tarjetas_usuario ON tarjetas(usuario_id);
CREATE INDEX IF NOT EXISTS idx_tarjetas_uuid ON tarjetas(uuid);
CREATE INDEX IF NOT EXISTS idx_deudas_cliente ON deudas(cliente_id);
CREATE INDEX IF NOT EXISTS idx_deudas_uuid ON deudas(uuid);
CREATE INDEX IF NOT EXISTS idx_pagos_cliente ON pagos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_pagos_uuid ON pagos(uuid);
```

---

## 4. Guía de Configuración e Implementación

### 1. Base de datos en Neon PostgreSQL
1. Accede a [Neon Console](https://console.neon.tech/) y crea un proyecto llamado `kontia`.
2. En la sección **SQL Editor**, ejecuta el script `scripts/init-neon-db.sql`.
3. En el **Dashboard**, copia la cadena de conexión optimizada para conexión serverless:
   `postgresql://usuario:contrasena@ep-ejemplo.us-east-2.aws.neon.tech/neondb?sslmode=require`

### 2. Variables de Entorno en Netlify
Configura las siguientes variables en **Site configuration** > **Environment variables**:
*   `DATABASE_URL`: Cadena de conexión obtenida de Neon.
*   `AUTH_SECRET`: Llave secreta para la firma y validación de tokens HMAC-SHA256 (mínimo 32 caracteres).

### 3. Verificación de Salud del Sistema
Tras desplegar, verifica la disponibilidad de la API y la conexión a la base de datos consultando:
`https://tu-sitio.netlify.app/api/health`

Respuesta esperada:
```json
{
  "status": "ok",
  "app": "kontia",
  "version": "0.2.0",
  "database": {
    "provider": "Neon Serverless PostgreSQL",
    "status": "connected"
  }
}
```
