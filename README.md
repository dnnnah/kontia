# kontia

> Aplicación Web Progresiva (PWA) offline-first para el control inteligente de cobros, deudas compartidas, tarjetas bancarias y portales públicos para deudores en tiempo real.

---

## Propuesta de Valor y Características

kontia elimina la fricción social y operativa de cobrar mediante la transparencia de portales de consulta individuales en tiempo real y el control riguroso de fechas de corte y límites de pago de tarjetas bancarias.

* **Arquitectura Offline-First:** Persistencia local instantánea mediante IndexedDB (Dexie.js v3) con funcionamiento autónomo y reactivo sin requerir conexión a internet.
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

## Comandos de Desarrollo

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Validar tipado TypeScript
npm run lint

# Ejecutar suite de pruebas unitarias (Vitest)
npm run test

# Ejecutar pruebas E2E (Playwright)
npm run test:e2e

# Compilar para producción (Service Worker y precache PWA)
npm run build
```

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
