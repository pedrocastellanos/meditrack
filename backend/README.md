# MediTrack API

API REST para el inventario de medicamentos. Está implementada con Express 5, Prisma y PostgreSQL, y utiliza los mismos nombres de campos del frontend.

## Preparación

Desde la raíz, cuando estén instaladas las dependencias:

```bash
pnpm install
# Copiar .env.docker.example a .env y backend/.env.example a backend/.env
# Iniciar db local: docker compose up -d db; igualar DATABASE_URL y POSTGRES_PASSWORD
# Establecer email/clave admin en backend/.env
pnpm --filter @meditrack/backend db:generate
pnpm --filter @meditrack/backend db:migrate
pnpm --filter @meditrack/backend db:seed
pnpm dev:backend
```

`db:migrate` aplica las migraciones versionadas en desarrollo. En producción, generar el cliente durante el proceso de build (`db:generate`) y aplicar las migraciones con `pnpm --filter @meditrack/backend db:deploy`; no crear migraciones en el servidor.

Los importes activos se guardan como enteros en céntimos en PostgreSQL. La API conserva su contrato en unidades monetarias normales; la conversión se realiza en la capa Prisma. Las antiguas columnas `DOUBLE PRECISION` permanecen como columnas legadas no mapeadas.

`pnpm --filter @meditrack/backend test` ejecuta las pruebas de API contra PostgreSQL aislado (`docker compose --profile test up -d --wait db-test`). El runner lee `TEST_DATABASE_URL` desde el `.env` raíz si existe y exige que el nombre de la base termine en `_test`. Para retirar solo ese servicio temporal: `docker compose --profile test rm -sf db-test`. `pnpm --filter @meditrack/backend typecheck` valida el TypeScript del backend sin emitir archivos.

Para iniciar la interfaz junto a la API, usa `pnpm dev` desde la raíz. El frontend usa `VITE_API_URL` (ejemplo en `frontend/.env.example`); por defecto apunta a `http://localhost:3000/api`.

La API escucha en `http://localhost:3000`. Configure `DATABASE_URL` (PostgreSQL), `PORT`, `CORS_ORIGIN` y las credenciales iniciales `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` (mínimo 12 caracteres) en `backend/.env`. El usuario administrador se crea al primer arranque; el sistema no incluye una contraseña inicial conocida. Inicie primero PostgreSQL y aplique las migraciones con Prisma.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Estado del servicio |
| POST | `/api/auth/login` | Inicia sesión y crea cookie HttpOnly |
| GET | `/api/auth/me` | Devuelve el usuario de la sesión |
| POST | `/api/auth/logout` | Revoca la sesión actual |
| GET/POST/PATCH | `/api/auth/users` | Administración de cuentas, solo ADMIN |
| GET/DELETE | `/api/auth/sessions` | Consultar o revocar sesiones |
| POST | `/api/auth/password` | Cambio de contraseña con revocación de sesiones |
| GET | `/api/medicamentos?search=&categoria=` | Listado, búsqueda y filtro por categoría; incluye historial |
| GET | `/api/medicamentos/:id` | Detalle e historial cronológico |
| POST | `/api/medicamentos` | Alta de medicamento |
| PUT | `/api/medicamentos/:id` | Actualización parcial |
| DELETE | `/api/medicamentos/:id` | Baja; se protege frente a ventas/compras históricas vinculadas |
| POST | `/api/medicamentos/:id/movimientos` | Registrar entrada o salida atómica |
| GET/POST/PATCH | `/api/sucursales`, `/api/lotes`, `/api/proveedores` | Gestión de locales, lotes y proveedores según rol |
| POST/GET | `/api/compras` | Recepción de compras y consulta del historial |
| POST/GET | `/api/sucursales/:id/transferencias`, `/api/transferencias` | Transferencias de inventario con trazabilidad de lotes |
| POST/GET | `/api/pos/ventas` | Registrar ventas y consultar tickets propios/todos según rol |
| POST | `/api/pos/ventas/:id/anular` | Anulación con motivo obligatorio |
| POST | `/api/pos/ventas/:id/devoluciones` | Devoluciones parciales con motivo y medio de reembolso |
| POST/GET | `/api/pos/caja/abrir`, `/actual`, `/movimientos`, `/cerrar` | Turnos de caja y arqueo |
| GET | `/api/alertas` | Listas de stock bajo, agotados, vencidos y próximos a vencer |
| GET | `/api/dashboard` | Métricas administrativas |
| GET | `/api/reportes/ventas`, `/api/reportes/inventario` | Reportes según rol/sucursal |
| GET | `/api/auditoria` | Auditoría; solo ADMIN |
| GET/POST | `/api/admin/backups` | Consultar y generar volcados PostgreSQL con `pg_dump`; solo ADMIN |

Las altas usan los campos definidos en `MedicamentoFormData`; el stock se aumenta mediante recepción/movimiento, no editando el medicamento. Las ventas se cobran solo con caja abierta, validan existencia de receta cuando corresponde, impiden descontar lotes vencidos y usan FEFO. Los pagos divididos deben sumar el total. Descuentos de cajero tienen un máximo configurable. Los errores de validación usan HTTP 400, recursos inexistentes HTTP 404, conflictos HTTP 409 y stock insuficiente HTTP 422.

El seed crea si faltan los 15 medicamentos, movimientos, la sucursal principal y el lote demostrativo desde `frontend/src/data/initialData.ts`; volverlo a ejecutar no reemplaza las existencias ya operativas.

Las sesiones duran `SESSION_DAYS` (12 por defecto); el acceso usa cookie HttpOnly/SameSite y limita cinco intentos erróneos por IP cada quince minutos. Los respaldos se crean al iniciar el servidor y cada `BACKUP_INTERVAL_HOURS` (24 por defecto), además de poder generarlos manualmente; se guardan en `BACKUP_DIR` y el servicio conserva los diez más recientes. Moneda, impuesto y máximo de descuento se configuran con `CURRENCY`, `TAX_RATE_PERCENT` y `CASHIER_MAX_DISCOUNT_PERCENT`.
