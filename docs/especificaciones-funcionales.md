# Especificaciones Técnicas y Funcionales (Specs)

## 1. Requerimientos Funcionales Clave

### A. Gestión de Clientes
*   El usuario debe poder registrar clientes con: Nombre, Teléfono y Tipo de Cliente (Familia, Amigos, Conocidos, Tienda en línea, etc.).
*   La aplicación debe generar automáticamente un identificador único (Token/Hash) por cada cliente al momento de su creación para el enlace público.

### B. Gestión de Deudas (Conceptos) y Pagos
*   **Conceptos de Deuda:** El usuario debe poder registrar deudas asignadas a un cliente. Los campos incluyen: Tipo de deuda (categorías guardadas por el usuario que se puedan seleccionar o eliminar posteriormente), Monto Total, Fecha de Registro, Fecha Límite de Pago y Tarjeta Asociada (opcional).
*   **Pagos:** El usuario debe poder abonar a la cuenta de un cliente ingresando: Monto, **Método de pago (Efectivo o Transferencia)**, Fecha de Pago y Descripción (opcional).

### C. Dashboard y Vistas
*   **Métricas Generales:** Mostrar el Total de Clientes, Deuda Total General (histórica), Total Pagado General y Adeudo Pendiente General.
*   **Vista por Cliente (Card):** Mostrar información de contacto, resumen financiero individual (Deuda, Pagado, Adeudo) y lista de conceptos recientes (mostrando si se pagó en efectivo o transferencia).

### D. Filtros y Búsquedas
*   Filtrar clientes para ver solo los que tienen adeudo pendiente.
*   Filtros combinados por: Tipo de cliente, Rango de montos y Tipo de deuda.

### E. Portal Público para Deudores
*   Acceso mediante un link único (ej. `midominio.com/estado/hash-unico`).
*   Vista de **solo lectura**. El cliente verá su historial cronológico de cargos, abonos (incluyendo el método de pago utilizado) y el saldo actual pendiente. No requiere inicio de sesión.

## 2. Reglas de Negocio
*   **Cálculo Automático:** El sistema NUNCA pedirá al usuario ingresar el saldo pendiente a mano. Este siempre será el resultado de: `Sumatoria de Deudas - Sumatoria de Pagos`.
*   **Estados Implícitos:** Una cuenta se considera "Saldada" o "Pagada" cuando el Adeudo Pendiente es igual a 0.