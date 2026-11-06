# Especificaciones de Diseño (UI/UX)

## 1. Identidad Visual y Tono
El enfoque debe ser **empresarial, institucional y profesional**. Hay que evitar estilos tipo "Neón", oscuros extremos o de inteligencia artificial, apostando por una interfaz limpia, similar a la banca electrónica o plataformas de gestión financiera corporativa (ej. Stripe, QuickBooks).

## 2. Paleta de Colores
*   **Fondo Principal:** `#F8FAFC` (Slate 50 - Gris muy claro).
*   **Fondo de Tarjetas (Cards):** `#FFFFFF` (Blanco puro con bordes sutiles en `#E2E8F0`).
*   **Textos Principales y Encabezados:** `#0F172A` (Slate 900 - Azul marino muy oscuro).
*   **Textos Secundarios:** `#475569` (Slate 600 - Gris neutro).
*   **Acentos y Estados (Semáforo):**
    *   *Éxito / Pagado:* `#059669` (Verde Esmeralda - Serio y confiable).
    *   *Advertencia / Pendiente próximo:* `#D97706` (Ámbar).
    *   *Peligro / Vencido:* `#DC2626` (Rojo Carmesí).

## 3. Tipografía
*   **Fuente Principal:** `Inter` o `Plus Jakarta Sans` (Fuentes sin serifa, legibles y de aspecto financiero).
*   **Pesos:** 
    *   Normal (400) para descripciones e historial.
    *   Medio (500) para botones y etiquetas de tablas.
    *   Semibold/Bold (600/700) para montos de dinero y encabezados principales.

## 4. Componentes y Layouts Especiales
*   **Dashboard de Gráficas:**
    *   **Gráfica de Barras:** Comparativa mensual de Deuda Generada vs. Dinero Recuperado (Pagos).
    *   **Gráfica de Pastel / Donut:** Distribución porcentual del adeudo por Tipo de Cliente o Tipo de Deuda.
*   **Indicadores de Tarjetas (Plus):** Un componente tipo "Banner" o "Alerta" en el Dashboard que muestre las tarjetas próximas a su fecha de corte o fecha límite de pago, usando los colores de advertencia y peligro.
*   **Diseño PWA:** Menú de navegación inferior (Bottom Navigation Bar) en dispositivos móviles para facilitar el uso a una mano, imitando el comportamiento de una app nativa.