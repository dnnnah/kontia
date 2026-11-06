# Arquitectura del Proyecto y Base de Datos

## 1. Stack Tecnológico
*   **Frontend:** React 18 con Vite, Tailwind CSS y TypeScript.
*   **Almacenamiento Local (Offline-first):** IndexedDB mediante `Dexie.js` para persistencia inmediata en el dispositivo.
*   **PWA & Service Worker:** `vite-plugin-pwa` con Workbox para funcionamiento sin conexión y soporte nativo en iOS y navegadores móviles.
*   **Backend Serverless:** Netlify Functions (`netlify/functions/api.ts`) en TypeScript, integrado en el mismo repositorio sin costo adicional.
*   **Base de Datos en la Nube:** PostgreSQL Serverless en [Neon](https://neon.tech) (capa gratuita permanente, sin expiración a los 30 días y sin requerir tarjeta de crédito).
*   **Conector de Base de Datos:** `@neondatabase/serverless` para consultas directas sobre HTTP sin sobrecosto de poolers de conexiones.

## 2. Arquitectura de Dos Capas (Híbrida Offline-First)

1.  **Capa Local (IndexedDB / Dexie.js):**
    *   Todas las operaciones de creación de clientes, registro de deudas y abonos se escriben primero en el dispositivo.
    *   Garantiza latencia cero, disponibilidad total sin internet y privacidad inicial.
2.  **Capa Cloud (Neon PostgreSQL):**
    *   Alberga las tablas relacionales centralizadas para respaldo y consulta externa.
    *   Permite que el portal de transparencia (`/portal/:token`) se cargue desde cualquier dispositivo móvil o computadora de un cliente sin requerir acceso local a la base de datos del administrador.
3.  **Capa de API (Netlify Serverless Functions):**
    *   Expuesta en `/api/*` mediante redirección transparente en `netlify.toml`.
    *   Endpoints principales:
        *   `GET /api/health`: Verificación de salud y estado de conexión a la base de datos.
        *   `GET /api/portal/:token`: Consulta de estado de cuenta en tiempo real para clientes.
        *   `POST /api/sync`: Sincronización bidireccional automática desde Dexie al recuperar conexión.

## 3. Esquema de Base de Datos (PostgreSQL)

El script SQL completo y optimizado se encuentra en `scripts/init-neon-db.sql`.

```sql
-- 1. Tabla de Usuarios (Administradores)
CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    contrasena_hash VARCHAR(255) NOT NULL,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Tarjetas Bancarias
CREATE TABLE IF NOT EXISTS tarjetas (
    id SERIAL PRIMARY KEY,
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

-- 3. Tabla de Clientes / Deudores
CREATE TABLE IF NOT EXISTS clientes (
    id SERIAL PRIMARY KEY,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(150) NOT NULL,
    telefono VARCHAR(30),
    tipo_cliente VARCHAR(50) DEFAULT 'amigo' CHECK (tipo_cliente IN ('amigo', 'familiar', 'negocio', 'otro')),
    token_compartir VARCHAR(64) UNIQUE NOT NULL,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Categorías de Deuda
CREATE TABLE IF NOT EXISTS categorias_deuda (
    id SERIAL PRIMARY KEY,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL
);

-- 5. Tabla de Deudas
CREATE TABLE IF NOT EXISTS deudas (
    id SERIAL PRIMARY KEY,
    cliente_id INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    categoria_id INT REFERENCES categorias_deuda(id) ON DELETE SET NULL,
    tarjeta_id INT REFERENCES tarjetas(id) ON DELETE SET NULL,
    monto_total DECIMAL(12, 2) NOT NULL,
    descripcion TEXT,
    fecha_registro DATE DEFAULT CURRENT_DATE,
    fecha_limite_pago DATE,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Tabla de Pagos / Abonos
CREATE TABLE IF NOT EXISTS pagos (
    id SERIAL PRIMARY KEY,
    cliente_id INT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    deuda_id INT REFERENCES deudas(id) ON DELETE SET NULL,
    monto DECIMAL(12, 2) NOT NULL,
    metodo_pago VARCHAR(20) NOT NULL CHECK (metodo_pago IN ('efectivo', 'transferencia')),
    fecha_pago DATE DEFAULT CURRENT_DATE,
    descripcion TEXT,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Índices de Rendimiento
CREATE INDEX IF NOT EXISTS idx_clientes_token ON clientes(token_compartir);
CREATE INDEX IF NOT EXISTS idx_deudas_cliente ON deudas(cliente_id);
CREATE INDEX IF NOT EXISTS idx_pagos_cliente ON pagos(cliente_id);
```

## 4. Guía de Configuración en Neon y Netlify

1.  **Crear cuenta y base de datos:**
    *   Ingresa a [Neon](https://neon.tech) y crea una cuenta gratuita.
    *   Crea un nuevo proyecto con el nombre `kontia`.
2.  **Ejecutar el esquema:**
    *   Entra al **SQL Editor** en la consola de Neon.
    *   Copia y ejecuta el contenido del archivo `scripts/init-neon-db.sql`.
3.  **Obtener la cadena de conexión (`DATABASE_URL`):**
    *   En el panel principal de Neon (Dashboard), copia la cadena de conexión que luce así:
        `postgresql://neondb_owner:xyz123@ep-proud-water-123456.us-east-2.aws.neon.tech/neondb?sslmode=require`
4.  **Vincular con Netlify:**
    *   Entra a tu panel en [Netlify](https://app.netlify.com) y selecciona el sitio de `kontia`.
    *   Dirígete a **Site configuration** > **Environment variables**.
    *   Agrega una nueva variable llamada `DATABASE_URL` y pega la cadena de conexión de Neon.
    *   Haz clic en **Trigger deploy** > **Clear cache and deploy site**.
5.  **Verificación:**
    *   Abre en tu navegador `https://tu-sitio.netlify.app/api/health`.
    *   Deberá responder con `status: "ok"` y `database.status: "connected"`.
