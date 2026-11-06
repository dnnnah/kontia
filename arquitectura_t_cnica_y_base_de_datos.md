# Arquitectura del Proyecto y Base de Datos

## 1. Stack Tecnológico (Sugerido)
*   **Frontend:** React 18+ o Next.js (exportación estática) usando Tailwind CSS para los estilos.
*   **Backend:** Node.js con Express, proporcionando una API RESTful.
*   **Base de Datos:** PostgreSQL (alojado en plataformas como Railway, Neon o Render). No se utilizará Supabase por requerimiento explícito.
*   **ORM:** Prisma o Drizzle ORM para gestionar la base de datos tipada.
*   **Autenticación:** JSON Web Tokens (JWT) almacenados en cookies seguras (HttpOnly) para el control de acceso del usuario principal.

## 2. Arquitectura PWA (Progresiva) y Offline
*   **Service Workers:** Implementación con `Workbox` (o plugins como `vite-plugin-pwa`) para cachear recursos estáticos (HTML, CSS, JS).
*   **Almacenamiento Local (Offline-first):** Uso de `IndexedDB` (a través de la librería `Dexie.js`) para guardar operaciones cuando no hay conexión. Al recuperar internet, el Service Worker sincronizará los datos con la API de PostgreSQL.
*   **Soporte iOS:** 
    *   Archivo `manifest.json` configurado correctamente con iconos para Apple (`apple-touch-icon`).
    *   Etiquetas Meta específicas: `<meta name="apple-mobile-web-app-capable" content="yes">` y ajuste del status bar.
    *   Soporte para *Safe Areas* en CSS (`env(safe-area-inset-bottom)`) para evitar traslapes con el indicador de inicio del iPhone.

## 3. Esquema de Base de Datos (PostgreSQL)

```sql
-- Tabla de Usuarios (Administradores de la app)
CREATE TABLE usuarios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    correo VARCHAR(150) UNIQUE NOT NULL,
    contrasena_hash VARCHAR(255) NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Tarjetas (Característica Plus)
CREATE TABLE tarjetas (
    id SERIAL PRIMARY KEY,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre_banco VARCHAR(100) NOT NULL,
    tipo_tarjeta VARCHAR(20) CHECK (tipo_tarjeta IN ('debito', 'credito')),
    alias_tarjeta VARCHAR(100),
    tipo_servicio VARCHAR(100),
    dia_corte INT CHECK (dia_corte BETWEEN 1 AND 31),
    dia_limite_pago INT CHECK (dia_limite_pago BETWEEN 1 AND 31),
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Clientes / Deudores
CREATE TABLE clientes (
    id SERIAL PRIMARY KEY,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(150) NOT NULL,
    telefono VARCHAR(30),
    tipo_cliente VARCHAR(50) NOT NULL,
    token_compartir UUID UNIQUE DEFAULT gen_random_uuid(), -- Token para el portal público
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tipos de deuda personalizables por usuario
CREATE TABLE categorias_deuda (
    id SERIAL PRIMARY KEY,
    usuario_id INT REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL
);

-- Tabla de Deudas / Conceptos asignados a clientes
CREATE TABLE deudas (
    id SERIAL PRIMARY KEY,
    cliente_id INT REFERENCES clientes(id) ON DELETE CASCADE,
    categoria_id INT REFERENCES categorias_deuda(id) ON DELETE SET NULL,
    tarjeta_id INT REFERENCES tarjetas(id) ON DELETE SET NULL,
    monto_total DECIMAL(12, 2) NOT NULL,
    descripcion TEXT,
    fecha_registro DATE DEFAULT CURRENT_DATE,
    fecha_limite_pago DATE,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Pagos / Abonos recibidos
CREATE TABLE pagos (
    id SERIAL PRIMARY KEY,
    cliente_id INT REFERENCES clientes(id) ON DELETE CASCADE,
    monto DECIMAL(12, 2) NOT NULL,
    metodo_pago VARCHAR(20) CHECK (metodo_pago IN ('efectivo', 'transferencia')), -- Nuevo campo agregado
    fecha_pago DATE DEFAULT CURRENT_DATE,
    descripcion TEXT,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```