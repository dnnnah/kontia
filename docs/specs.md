# Especificaciones Técnicas y Funcionales • kontia

## 1. Requerimientos Funcionales

### A. Gestión de Clientes y Deudores
*   **Campos del Cliente:** Nombre completo, Teléfono, Tipo de Deuda predeterminada (ej. Préstamo personal, Tarjeta compartida, Servicio) y Tipo de Cliente (`amigo`, `familiar`, `negocio`, `otro`).
*   **Identificador de Enlace:** Generación automática de un token criptográfico único de 64 caracteres (`token_compartir`) al dar de alta al cliente.
*   **Revocación y Renovación de Enlace:** Capacidad del administrador para revocar el enlace público en cualquier momento generando un nuevo token, invalidando inmediatamente el acceso anterior.
*   **Eliminación en Cascada:** Al eliminar un cliente, se eliminan automáticamente todas sus deudas y abonos asociados, tanto en la base de datos local (IndexedDB) como en la remota (PostgreSQL).

### B. Módulo de Tarjetas Bancarias (Crédito y Débito)
*   **Configuración de Tarjeta:** Alias identificador, Banco emisor (BBVA, Nu, Banamex, Santander, Banorte, HSBC, Liverpool, etc.), Tipo (`credito` o `debito`), Día de corte (1-31) y Día límite de pago (1-31).
*   **Cálculo de Fechas y Alertas:** Monitoreo dinámico del ciclo de facturación mensual para determinar el próximo corte y fecha límite de pago, desplegando alertas visuales de proximidad o vencimiento.
*   **Vinculación:** Asociación opcional pero directa de cualquier cargo o deuda registrada a una tarjeta específica para control de cobros cruzados.

### C. Registro de Deudas (Conceptos) y Abonos (Pagos)
*   **Conceptos de Deuda:** Monto total, Categoría (seleccionada del catálogo personalizado del usuario), Fecha de registro, Fecha límite de pago, Tarjeta bancaria asociada (opcional) y Descripción detallada.
*   **Abonos:** Monto abonado, Método de pago obligatorio (`efectivo` o `transferencia`), Fecha de pago y Descripción opcional.
*   **Cálculo Automático de Saldo:** El sistema calcula el saldo pendiente de manera estricta y dinámica:
    $$\text{Saldo Pendiente} = \sum \text{Deudas} - \sum \text{Abonos}$$
*   **Estados de Cuenta:**
    *   *Pendiente:* Adeudo mayor a cero.
    *   *Saldado:* Adeudo igual a cero o saldo a favor.

### D. Portal Público de Transparencia (`/portal/:token`)
*   **Acceso Sin Autenticación:** Consulta de solo lectura mediante token en la URL, sin requerir registro ni instalación de la app para el cliente final.
*   **Minimización de Datos:** La respuesta de la API no devuelve teléfonos, identificadores internos de usuario ni datos bancarios (como alias o institución de la tarjeta); únicamente se exponen los conceptos, fechas, montos y categorías estrictamente necesarios para validar la cuenta.
*   **Compartir Vía WhatsApp:** Generación de enlaces directos con texto formateado que incluye el resumen de deuda, abonos, saldo actual y el enlace directo al portal.

### E. Seguridad, Autenticación y Cuentas
*   **Registro e Inicio de Sesión:** Validación y almacenamiento de contraseñas mediante función de derivación `crypto.scryptSync` con sal aleatoria de 16 bytes.
*   **Sesiones:** Emisión de tokens Bearer firmados con HMAC-SHA256 con tiempo de expiración de 30 días.
*   **Recuperación Segura:** Proceso en dos pasos con código numérico OTP de 6 dígitos con caducidad de 15 minutos y límite de 5 intentos fallidos antes de invalidar el código.
*   **Aislamiento Multiusuario:** Cada consulta a la base de datos filtra estrictamente por el `usuario_id` del token autenticado.
*   **Eliminación de Cuenta:** Funcionalidad para eliminar definitivamente la cuenta del usuario en local y en la nube tras confirmar la contraseña, borrando todos sus clientes, tarjetas, deudas y abonos en cascada.

---

## 2. Requerimientos Técnicos y de Datos

### A. Persistencia Offline y Manejo de Identificadores (UUIDv4)
*   Uso de identificadores universales únicos (`uuid`) en todas las entidades locales y remotas.
*   Los registros creados sin conexión mantienen su `uuid` al sincronizarse con la base de datos en la nube, garantizando operaciones de inserción y actualización idempotentes.
*   Tabla local `offline_deletions` para registrar los borrados ocurridos fuera de línea y replicarlos en el backend al reconectar.

### B. Endpoints de la API Serverless

| Método | Ruta | Acceso | Propósito |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Público | Diagnóstico de salud de la función y conexión a PostgreSQL. |
| `POST` | `/api/auth/register` | Público | Registro de nuevos usuarios con contraseña hasheada. |
| `POST` | `/api/auth/login` | Público | Validación de credenciales con scrypt y retorno de sesión. |
| `POST` | `/api/auth/recover-request` | Público | Solicitud de código OTP de recuperación de contraseña. |
| `POST` | `/api/auth/recover-confirm` | Público | Verificación de código OTP y actualización de contraseña. |
| `GET` | `/api/portal/:token` | Público | Consulta de estado de cuenta para clientes con datos mínimos. |
| `POST` | `/api/clientes/:id/regenerar-token` | Privado | Revocación y regeneración de token de portal público. |
| `POST` | `/api/sync` | Privado | Sincronización bidireccional y aplicación de eliminaciones offline. |
| `DELETE` | `/api/clientes/:id` | Privado | Eliminación de cliente y sus movimientos en cascada. |
| `DELETE` | `/api/auth/account` | Privado | Eliminación definitiva de cuenta y todos los datos en cascada. |
