# Especificaciones de Diseño (UI/UX) • kontia

## 1. Identidad Visual y Principios de Diseño

kontia adopta una estética **institucional, sobria y de grado financiero**. Se evitan estilos estridentes o modas pasajeras, priorizando la legibilidad, la confianza y la claridad numérica propias de aplicaciones de banca electrónica corporativa (ej. Stripe, Mercury o banca móvil contemporánea).

*   **Claridad Tipográfica:** Énfasis visual inmediato en cifras monetarias y fechas críticas.
*   **Diseño Mobile-First & PWA:** Interacción natural a una sola mano en pantallas táctiles con barra de navegación inferior (*Bottom Navigation Bar*).
*   **Jerarquía por Densidad de Información:** Tarjetas de contenido con fondos limpios y bordes sutiles para delimitar estados financieros.

---

## 2. Paleta de Colores y Tokens

### A. Paleta de Interfaz Neutra
*   **Fondo de Aplicación:** `#F8FAFC` (Slate 50 - Gris claro institucional).
*   **Superficie de Tarjetas (Cards):** `#FFFFFF` (Blanco puro con contorno `#E2E8F0`).
*   **Texto Principal / Encabezados:** `#0F172A` (Slate 900 - Azul noche profundo).
*   **Texto Secundario / Metadatos:** `#475569` (Slate 600 - Gris neutro equilibrado).
*   **Bordes y Separadores:** `#E2E8F0` (Slate 200).

### B. Sistema Semafórico de Estados Financieros
*   **Saldado / Éxito:** `#059669` (Esmeralda 600) — Aplicado a balances en cero, abonos registrados y confirmaciones.
*   **Pendiente Próximo / Alerta:** `#D97706` (Ámbar 600) — Tarjetas o deudas a menos de 5 días de corte o límite de pago.
*   **Vencido / Riesgo:** `#DC2626` (Rojo Carmesí 600) — Deudas con fecha límite excedida o acciones destructivas.

### C. Identidad Visual para Tarjetas Bancarias Mexicanas
Estilos y gradientes predefinidos para reconocimiento inmediato del emisor:
*   **BBVA:** Azul marino profundo (`#004481` a `#1464A5`).
*   **Nu:** Morado distintivo (`#820AD1` a `#5B0794`).
*   **Banamex:** Azul corporativo con acentos en rojo (`#002D72` a `#056DAE`).
*   **Santander:** Rojo bancario sólido (`#EC0000` a `#B80000`).
*   **Banorte:** Rojo y gris grafito (`#EB0029` a `#333333`).
*   **HSBC:** Rojo y blanco sobre fondo gris carbón (`#DB0011` a `#1F2937`).
*   **Genérica / Otras:** Gradiente neutro grafito (`#334155` a `#1E293B`).

---

## 3. Tipografía

*   **Familia Tipográfica:** `Inter` (Sans-serif optimizada para legibilidad en pantallas digitales y cifras tabulares).
*   **Escala de Pesos:**
    *   *Regular (400):* Párrafos descriptivos, notas internas e historial cronológico.
    *   *Medium (500):* Etiquetas de formulario, nombres de pestañas y botones secundarios.
    *   *Semibold (600):* Nombres de clientes, títulos de sección y subtotales.
    *   *Bold / ExtraBold (700/800):* Cifras de saldo pendiente, montos principales de KPI y títulos de vista.

---

## 4. Componentes y Patrones de Interacción

1.  **Dashboard Ejecutivo:**
    *   **Tarjetas KPI Superiores:** Resumen inmediato de Total Clientes, Total Histórico, Total Recuperado y Deuda Pendiente con badges de porcentaje.
    *   **Gráfica Comparativa Mensual:** Comparación visual directa de deuda emitida versus cobros recuperados por mes.
    *   **Banner de Alerta de Tarjetas:** Alerta destacada para tarjetas en fecha próxima de corte o límite de pago.

2.  **Portal Público para Clientes (`/portal/:token`):**
    *   Diseño limpio de solo lectura, accesible sin login.
    *   Desglose cronológico de movimientos con distinciones de pago en efectivo o transferencia.
    *   Encabezado con saldo actual y estado de la cuenta (Saldada / Pendiente).

3.  **Barra de Navegación Inferior (PWA Mobile):**
    *   Pestañas de navegación con iconos SVG (Dashboard, Clientes, Tarjetas, Movimientos, Configuración).
    *   Área segura (*safe area*) adaptada para la barra de inicio en dispositivos iOS y Android.
