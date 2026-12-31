# kontia

![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-00E599?logo=postgresql&logoColor=black)
![License: MIT](https://img.shields.io/badge/License-MIT-slate)

> Aplicación Web Progresiva (PWA) offline-first para el control inteligente de cobros, deudas compartidas, tarjetas bancarias y portales públicos para deudores en tiempo real.

---

## Propuesta de Valor y Características

kontia elimina la fricción social y operativa de cobrar mediante la transparencia de portales de consulta individuales en tiempo real y el control riguroso de fechas de corte y límites de pago de tarjetas bancarias.

* **Arquitectura Offline-First:** Persistencia local instantánea mediante IndexedDB (Dexie.js v4, esquema v3) con funcionamiento autónomo y reactivo sin requerir conexión a internet.
* **Portal Público de Transparencia:** Cada cliente cuenta con un enlace de solo lectura (/portal/:token) con token criptográfico de 64 caracteres para consultar cargos, abonos y saldo en tiempo real.
* **Privacidad y Revocación de Enlaces:** Posibilidad de revocar y regenerar enlaces públicos inmediatamente desde el panel de administración, aplicando minimización estricta de datos (sin exponer teléfonos ni datos bancarios internos).
* **Módulo de Tarjetas Bancarias de México:** Identidad visual oficial y gradientes para instituciones financieras líderes (BBVA, Nu, Citibanamex, Santander, Banorte, HSBC, Hey Banco, Mercado Pago, Liverpool) con selección de red (VISA, Mastercard, AMEX).
* **Ciclo de Facturación Preciso:** Monitoreo dinámico de fechas de corte y límites de pago adaptado a los días de cada mes (28 a 31 días), con alertas visuales de proximidad y vencimiento.
* **Asociación de Deudas a Tarjetas:** Seguimiento directo de compras realizadas con tarjetas propias en beneficio de terceros para asegurar la recuperación de fondos antes del corte bancario.
* **Abonos y Métodos de Pago:** Registro de pagos especificando método (Efectivo o Transferencia SPEI), con cálculo automático de saldos pendientes y desglose porcentual.
* **Analítica Financiera:** Gráficas de barra comparativas mensuales (deuda generada vs. dinero recuperado) y distribución por tipo de deudor o categoría.
* **Compartir por WhatsApp:** Generación de enlaces con texto estructurado y balance actualizado para envío directo mediante la API de WhatsApp.
* **Seguridad y Privacidad:** Hasheo de contraseñas con scrypt y sal criptográfica, sesiones con tokens Bearer firmados con HMAC-SHA256, recuperación en 2 pasos con código OTP, aislamiento estricto multiusuario y borrado de cuenta en cascada.
* **Sincronización Bidireccional Robusta:** Uso de identificadores universales (UUIDv4) para evitar duplicados entre dispositivos y cola local de eliminaciones diferidas (offline_deletions) para aplicar cambios al reconectar.

---

## Stack Tecnológico

| Capa | Tecnología |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite |
| **Estilos** | Tailwind CSS (Paleta institucional Slate, Emerald, Amber, Crimson) y Lucide Icons |
| **Almacenamiento Local** | IndexedDB administrado con Dexie.js (esquema v3 con UUIDs) |
| **PWA & Caché** | vite-plugin-pwa con Workbox Service Worker |
| **Backend Serverless** | Netlify Functions (netlify/functions/api.ts) en TypeScript |
| **Base de Datos Cloud** | Neon Serverless PostgreSQL (@neondatabase/serverless) |
| **Criptografía** | Módulos nativos Node.js (scrypt, HMAC-SHA256, timingSafeEqual) |
| **Pruebas Unitarias** | Vitest, React Testing Library, JSDOM, fake-indexeddb |
| **Pruebas E2E** | Playwright (e2e/smoke.spec.ts) |
| **Despliegue** | Netlify con redirecciones transparentes /api/* y SPA fallback |

---

## Estructura del Proyecto

```text
├── docs/
│   ├── architecture.md           # Arquitectura técnica, capas y esquema SQL
│   ├── product.md                # PRD oficial, propuesta de valor y roadmap
│   ├── specs.md                  # Especificaciones funcionales y contratos de API
│   └── design.md                 # Sistema de diseño, tokens y estilos bancarios
├── e2e/
│   └── smoke.spec.ts             # Pruebas End-to-End con Playwright
├── netlify/
│   └── functions/
│       ├── api.ts                # API REST serverless (auth, sync, portal, clientes)
│       └── db.ts                 # Conexión cliente a Neon PostgreSQL
├── public/
│   ├── _redirects                # Reglas de redirección SPA y API
│   ├── logo.svg                  # Isotipo oficial de kontia
│   └── favicon.ico               # Favicon institucional
├── scripts/
│   └── init-neon-db.sql          # Script DDL de inicialización y migración Neon
├── src/
│   ├── components/               # Modales de clientes, deudas, abonos, tarjetas y auth
│   ├── context/                  # AuthContext y gestión de sesión Bearer
│   ├── db/                       # Definición de tablas y esquema Dexie v3
│   ├── services/                 # Servicios de sincronización y API remota
│   ├── test/                     # Pruebas unitarias de cálculo, tarjetas y auth
│   ├── types/                    # Modelos de datos TypeScript
│   ├── utils/                    # Validaciones, formateo, temas bancarios y WhatsApp
│   ├── views/                    # Vistas principales (Dashboard, Clientes, Tarjetas, Portal)
│   ├── App.tsx                   # Enrutador, navegación inferior y layout
│   └── main.tsx                  # Punto de entrada de la aplicación
├── netlify.toml                  # Configuración de compilación y headers
├── package.json                  # Dependencias y scripts
├── tsconfig.json                 # Configuración de TypeScript
└── vite.config.ts                # Configuración de Vite, PWA Manifest y Vitest
```

---

## Comandos de Desarrollo (Bun)

Para desarrollo local se utiliza **Bun** (mientras que CI/CD en GitHub Actions y el despliegue en Netlify ejecutan **Node.js / npm**):

```bash
# Instalar dependencias
bun install

# Iniciar servidor de desarrollo
bun run dev

# Validar tipado TypeScript
bun run lint

# Ejecutar suite de pruebas unitarias (Vitest)
bun run test

# Ejecutar pruebas E2E (Playwright)
bun run test:e2e

# Compilar para producción (Service Worker y precache PWA)
bun run build
```

---

## Variables de Entorno y Base de Datos

Para habilitar la sincronización en la nube con Neon PostgreSQL y Netlify Functions:

1. Copia el archivo de ejemplo:
   ```bash
   cp .env.example .env
   ```
2. Configura `DATABASE_URL` con tu cadena de conexión de Neon PostgreSQL y genera un `AUTH_SECRET` seguro:
   ```bash
   openssl rand -hex 32
   ```
3. Ejecuta el script de inicialización en tu base de datos Neon:
   ```bash
   psql "$DATABASE_URL" -f scripts/init-neon-db.sql
   ```

> **Modo Demo Offline:** Puedes probar la aplicación directamente en el navegador sin configurar base de datos usando la cuenta de prueba local desde la pantalla de inicio de sesión.
>
> **Recuperación de contraseña (OTP):** El endpoint `/api/auth/recover-request` genera y almacena el código criptográfico de 6 dígitos en Neon PostgreSQL; para envío automático por correo en producción, conecta un proveedor transaccional (como Resend o Postmark).

---

## Despliegue en Netlify y Diagnóstico de API

El despliegue está preconfigurado para Netlify:
* **Build command:** `npm run build`
* **Publish directory:** `dist`
* **Redirects:** Reglas SPA y redirecciones `/api/*` en `netlify.toml` y `public/_redirects`.
* **Security headers:** `X-Frame-Options`, `X-Content-Type-Options` y `Referrer-Policy`.

### Diagnóstico del Backend
La aplicación cuenta con un endpoint público para verificar el estado de la función serverless y la conexión con Neon PostgreSQL:
`GET /api/health`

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

---

## Licencia

Distribuido bajo la licencia [MIT](LICENSE).
