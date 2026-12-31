-- ==============================================================================
-- kontia • Script de Inicialización y Migración de Base de Datos (Neon PostgreSQL)
-- ==============================================================================

-- 1. Tabla de Usuarios (Administrador de la PWA)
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
    intentos_login INT DEFAULT 0,
    bloqueo_login_hasta TIMESTAMPTZ,
    token_version INT DEFAULT 1,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Migraciones para tablas de usuarios preexistentes
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS apellido VARCHAR(100) DEFAULT '';
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS usuario VARCHAR(50);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS correo VARCHAR(150);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS codigo_recuperacion VARCHAR(10);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS expiracion_recuperacion TIMESTAMPTZ;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS intentos_recuperacion INT DEFAULT 0;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS intentos_login INT DEFAULT 0;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS bloqueo_login_hasta TIMESTAMPTZ;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS token_version INT DEFAULT 1;

-- 2. Tabla de Tarjetas de Crédito / Débito Bancarias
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

ALTER TABLE tarjetas ADD COLUMN IF NOT EXISTS uuid VARCHAR(36);

-- 3. Tabla de Clientes / Deudores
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

ALTER TABLE clientes ADD COLUMN IF NOT EXISTS tipo_deuda VARCHAR(50) DEFAULT 'Préstamo personal';
ALTER TABLE clientes ADD COLUMN IF NOT EXISTS uuid VARCHAR(36);

-- 4. Categorías de Deuda
CREATE TABLE IF NOT EXISTS categorias_deuda (
    id SERIAL PRIMARY KEY,
    uuid VARCHAR(36) UNIQUE,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL
);

ALTER TABLE categorias_deuda ADD COLUMN IF NOT EXISTS uuid VARCHAR(36);

-- 5. Tabla de Deudas / Cargos Asignados a Clientes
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

ALTER TABLE deudas ADD COLUMN IF NOT EXISTS uuid VARCHAR(36);

-- 6. Tabla de Pagos / Abonos Recibidos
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

ALTER TABLE pagos ADD COLUMN IF NOT EXISTS uuid VARCHAR(36);

-- Índices de Rendimiento para Consultas Rápidas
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
CREATE INDEX IF NOT EXISTS idx_deudas_tarjeta ON deudas(tarjeta_id);
CREATE INDEX IF NOT EXISTS idx_pagos_deuda ON pagos(deuda_id);

-- Opcional: Limpieza preventiva de registros huérfanos sin usuario_id (P0-4)
-- DELETE FROM pagos WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id IS NULL);
-- DELETE FROM deudas WHERE cliente_id IN (SELECT id FROM clientes WHERE usuario_id IS NULL);
-- DELETE FROM clientes WHERE usuario_id IS NULL;
-- DELETE FROM tarjetas WHERE usuario_id IS NULL;
-- DELETE FROM categorias_deuda WHERE usuario_id IS NULL;
