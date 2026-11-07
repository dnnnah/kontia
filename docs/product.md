# Documento de Producto (PRD) • kontia

## 1. Contexto y Visión del Producto

**Nombre de la Aplicación:** kontia  
**Eslogan:** Control inteligente de cobros, deudas y tarjetas bancarias offline-first.

**Visión:** Proporcionar una plataforma financiera personal y profesional, accesible y de alta velocidad, diseñada para gestionar cobros, deudas y el uso compartido de tarjetas bancarias. kontia elimina la fricción social y operativa del cobro a través de la transparencia de portales de consulta individuales en tiempo real, operando con total independencia de conexión a internet y respaldando la información de manera segura en la nube.

---

## 2. Público Objetivo

*   **Profesionales independientes y freelancers:** Que prestan servicios o adelantan gastos operativos por cuenta de clientes.
*   **Emprendedores y pequeños negocios:** Que requieren llevar un registro ordenado de cuentas por cobrar, abonos parciales y métodos de pago (efectivo y transferencias) sin incurrir en software contable complejo.
*   **Usuarios que comparten tarjetas de crédito o débito:** Personas que facilitan sus tarjetas bancarias a familiares o amigos para compras a meses o promociones y necesitan monitorear fechas de corte y límites de pago para cobrar a tiempo.
*   **Personas que gestionan préstamos personales:** Que buscan claridad, historial de abonos y comprobabilidad sin fricciones interpersonales.

---

## 3. Propuesta de Valor Principal

1.  **Operación Offline-First con sincronización en la nube:** Persistencia local instantánea con IndexedDB y réplica relacional automática en Neon PostgreSQL cuando hay conexión disponible.
2.  **Módulo integral de tarjetas bancarias mexicanas:** Reconocimiento visual y lógica de corte y pago para instituciones bancarias líderes (BBVA, Nu, Banamex, Santander, HSBC, etc.).
3.  **Portal público de transparencia con enlace seguro y revocable:** Los clientes consultan su balance y cargos en un enlace de solo lectura, con minimización estricta de datos y opción de compartir vía WhatsApp.
4.  **Seguridad y soberanía de datos:** Criptografía scrypt, sesiones seguras mediante tokens Bearer HMAC, verificación de recuperación en dos pasos y capacidad de eliminación integral de cuenta y datos en cascada.

---

## 4. Alcance Funcional y Estado de Implementación

### A. Funcionalidades Implementadas (Versión 0.1 – 0.2)

1.  **Arquitectura PWA y Operación Offline:**
    *   Instalación nativa como PWA en iOS (Safari), Android (Chrome) y navegadores de escritorio.
    *   Persistencia de datos con IndexedDB v3 (Dexie.js), garantizando funcionalidad total sin acceso a internet.
    *   Identificadores estables basados en UUIDv4 para clientes, tarjetas, categorías, deudas y pagos, previniendo duplicados o colisiones entre dispositivos.
    *   Cola de eliminaciones locales diferidas (`offline_deletions`) para aplicar borrados en la nube al reconectar.

2.  **Gestión de Clientes y Deudores:**
    *   CRUD completo de clientes (Nombre, Teléfono, Tipo de Cliente y Tipo de Deuda predeterminada).
    *   Filtros combinados por estado de adeudo (con saldo pendiente vs. saldados), tipo de cliente y rango de montos.
    *   Eliminación de clientes con borrado en cascada local y sincronizado en la nube.

3.  **Control de Tarjetas Bancarias (Crédito y Débito):**
    *   Alta y administración de tarjetas con alias, banco emisor, tipo (crédito/débito), día de corte y día límite de pago.
    *   Identidad visual adaptada a los principales bancos de México (BBVA, Nu, Banamex, Santander, Banorte, HSBC, Liverpool, etc.).
    *   Monitoreo preventivo con alertas visuales de tarjetas próximas a fecha de corte o límite de pago.
    *   Asociación directa entre deudas registradas y la tarjeta bancaria utilizada para la compra.

4.  **Gestión de Deudas y Abonos:**
    *   Registro de deudas con montos, fechas de registro, fechas límite de pago y vinculación opcional a tarjeta.
    *   Categorías de deuda personalizables por usuario con valores iniciales precargados.
    *   Registro de abonos con especificación obligatoria del método de pago (`efectivo` o `transferencia`).
    *   Cálculo dinámico y automático del balance (`Saldo Pendiente = Total Deudas - Total Abonos`).

5.  **Portal Público de Transparencia y Compartir:**
    *   Generación de enlaces públicos de solo lectura (`/portal/:token`) basados en tokens criptográficos únicos de 64 caracteres.
    *   Botón de revocación y regeneración inmediata de token en caso de requerir invalidar accesos previos.
    *   Minimización de datos: la API pública expone exclusivamente los movimientos indispensables para el deudor, protegiendo números telefónicos, alias de tarjetas y notas internas.
    *   Acceso directo para compartir el estado de cuenta por WhatsApp con texto formateado.

6.  **Panel de Control y Analítica Financiera:**
    *   KPIs ejecutivos: Total Clientes, Deuda Total Histórica, Total Cobrado/Abonado y Adeudo Pendiente Global.
    *   Gráficas interactivas: Comparativa mensual de deudas registradas contra pagos recuperados y distribución del adeudo.

7.  **Seguridad, Autenticación y Privacidad:**
    *   Hasheo de contraseñas en backend con `scrypt` y sal criptográfica de 16 bytes; sin almacenamiento de texto plano ni exposición de credenciales en respuestas HTTP o almacenamiento local.
    *   Sesiones basadas en tokens Bearer firmados con HMAC-SHA256 con expiración de 30 días, requeridos en todas las rutas privadas.
    *   Recuperación de contraseña en dos pasos con código numérico OTP de 6 dígitos temporal (15 minutos de vigencia), límite de intentos y protección anti-enumeración de usuarios.
    *   Aislamiento estricto de registros por `usuario_id`, impidiendo la visualización de datos entre cuentas.
    *   Eliminación definitiva de cuenta y datos asociados con confirmación de contraseña y borrado en cascada en la base de datos local y remota.

---

### B. Funcionalidades Planificadas (Roadmap Futuro)

1.  **Notificaciones Proactivas:**
    *   Recordatorios automáticos vía Web Push Notifications para fechas de corte y límites de pago de tarjetas.
    *   Alertas configurables de cobro para clientes con adeudos próximos a vencer.

2.  **Soporte Multimoneda:**
    *   Registro de deudas y abonos en dólares estadounidenses (USD) y euros (EUR).
    *   Conversión de saldos utilizando tasas de cambio oficiales en tiempo real.

3.  **Distribución Nativa en Tiendas:**
    *   Publicación en Google Play Store mediante Trusted Web Activity (TWA).
    *   Empaquetado para Apple App Store mediante Capacitor o herramientas PWA complementarias.

4.  **Módulo Ampliado de Finanzas Personales:**
    *   Registro de ingresos propios y gastos generales para ofrecer un balance de flujo de caja personal consolidado.
