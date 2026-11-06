# kontia

> Aplicación Web Progresiva (PWA) offline-first para la gestión inteligente de cuentas por cobrar, deudas compartidas, tarjetas bancarias y portales públicos para deudores en tiempo real.

---

## 🚀 Propuesta de Valor y Características

**kontia** elimina la fricción de cobrar mediante la transparencia de un portal compartido y el control riguroso de fechas de corte y límites de pago de tarjetas bancarias.

* **Persistencia Offline-First:** Almacenamiento local mediante IndexedDB (`Dexie.js`) con funcionamiento autónomo y reactivo.
* **Portal Público de Transparencia:** Cada cliente cuenta con un enlace seguro (`/portal/:token`) de solo lectura para consultar su saldo en tiempo real sin requerir inicio de sesión.
* **Tarjetas Bancarias de México:** Identidad visual oficial y gradientes para bancos de México (Nu, BBVA, Santander, Citibanamex, Banorte, Hey Banco, Mercado Pago, HSBC) con selección de red de pago (**VISA**, **Mastercard** y **AMEX**).
* **Ciclo de Facturación Preciso:** Cálculo de fechas de corte y límites de pago adaptado a los días de cada mes (28, 29, 30 y 31 días) y detección de vencimientos.
* **Registro Financiero por Tarjeta:** Seguimiento de deuda total, dinero pagado y saldo pendiente por cada plástico.
* **Balance por Método de Pago:** Desglose del total recaudado en **Efectivo** vs. **Transferencia SPEI** con porcentajes y barra comparativa.
* **Gráficas Financieras:** Comparativa de deuda generada vs. abonos recuperados con vista configurable a **3 meses** o **12 meses**.
* **Compartir por WhatsApp:** Generación de enlaces con mensaje estructurado y número telefónico validado (restringido a solo dígitos).
* **Registro de Administrador:** Módulo de perfil para nombre y contraseña.

---

## 🛠️ Stack Tecnológico

| Capa | Tecnología |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite |
| **Estilos** | Tailwind CSS (Paleta corporativa Slate / Emerald / Amber / Crimson) |
| **Persistencia** | Dexie.js (IndexedDB) |
| **PWA & Cache** | `vite-plugin-pwa` con Workbox Service Worker |
| **Pruebas Unitarias** | Vitest + React Testing Library + JSDOM + fake-indexeddb |
| **Pruebas E2E** | Playwright (`e2e/smoke.spec.ts`) |
| **CI / CD** | GitHub Actions (`.github/workflows/ci.yml`) |
| **Despliegue** | Netlify (`netlify.toml` y `public/_redirects`) |

---

## 📁 Estructura del Proyecto

```text
├── docs/
│   ├── architecture.md                     # Arquitectura técnica y esquema SQL
│   ├── product.md                          # PRD, propuesta de valor y roadmap
│   ├── design.md                           # Paleta, componentes y UX
│   └── specs.md                            # Reglas de negocio y flujos
├── e2e/
│   └── smoke.spec.ts                       # Pruebas End-to-End con Playwright
├── public/
│   └── _redirects                          # Redirección SPA para Netlify
├── src/
│   ├── components/                         # Modales, filtros y componentes de tarjetas
│   ├── db/                                 # Esquema tipado Dexie.js
│   ├── test/                               # Pruebas unitarias de negocio y vistas
│   ├── types/                              # Modelos de datos TypeScript
│   ├── utils/                              # Cálculos, temas de tarjetas y WhatsApp
│   ├── views/                              # Vistas principales SPA
│   ├── App.tsx                             # Enrutamiento, Navbar y Layout
│   └── main.tsx                            # Entrada principal
├── netlify.toml                            # Configuración de compilación y headers
├── package.json                            # Dependencias y scripts
├── tsconfig.json                           # Configuración tipada de TypeScript
└── vite.config.ts                          # Vite + PWA Manifest + Vitest
```

---

## ⚙️ Comandos de Desarrollo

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

## 🌐 Despliegue en Netlify

El despliegue está preconfigurado para Netlify:
* **Build command:** `npm run build`
* **Publish directory:** `dist`
* **Redirects:** `/* /index.html 200` en `netlify.toml` y `public/_redirects` para compatibilidad con React Router.
* **Security headers:** `X-Frame-Options`, `X-Content-Type-Options` y `Referrer-Policy`.
