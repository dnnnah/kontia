# FinanzasControl PWA

> Aplicación Web Progresiva (PWA) offline-first para gestión de deudas, cobros, tarjetas bancarias y portales públicos de clientes en tiempo real.

## 🛠️ Stack Tecnológico
* **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (Paleta Slate / Emerald / Amber / Crimson)
* **PWA & Offline:** `vite-plugin-pwa`, Workbox, `Dexie.js` (IndexedDB) con soporte de Safe Areas para iOS
* **Testing:** Vitest + React Testing Library + JSDOM y Playwright para E2E
* **CI/CD & Deploy:** GitHub Actions (`.github/workflows/ci.yml`) y Netlify (`netlify.toml` con SPA redirects)

## 📁 Estructura
```text
├── .github/workflows/ci.yml   # Workflow CI de GitHub Actions
├── e2e/smoke.spec.ts          # Pruebas End-to-End con Playwright
├── src/                       # Código fuente (App, Dashboard, estilos y pruebas)
├── netlify.toml               # Configuración de despliegue en Netlify
├── package.json               # Dependencias y scripts
├── tailwind.config.js         # Tema empresarial y diseño UI
└── vite.config.ts             # Vite + PWA Manifest + Vitest
```

## ⚙️ Scripts
```bash
npm install        # Instalar dependencias
npm run dev        # Servidor de desarrollo
npm run test       # Pruebas unitarias con Vitest
npm run test:e2e   # Pruebas E2E con Playwright
npm run build      # Compilación de producción y service worker
```

## 🌐 Despliegue en Netlify
El archivo `netlify.toml` incluye configuración de compilación a `dist`, redirección SPA (`/* -> /index.html 200`) y cabeceras de seguridad.
