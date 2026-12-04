# MediTrack — Gestión de inventario de farmacia

MediTrack es una aplicación web para registrar y controlar el inventario de medicamentos de una farmacia. El proyecto busca que el personal pueda conocer con rapidez qué productos tiene, cuántas unidades quedan, cuáles necesitan reposición y cuáles están vencidos o próximos a vencer.

## 1. Problema que resuelve

En una farmacia pequeña, el inventario puede llevarse en hojas de cálculo, registros en papel o en la memoria del personal. Esto dificulta mantener datos consistentes y responder preguntas cotidianas: ¿qué productos están agotados?, ¿qué medicamentos deben retirarse por vencimiento?, ¿cuánto capital está inmovilizado en existencias?, ¿cómo cambió el stock y por qué?

La falta de una fuente central puede provocar reposiciones tardías o duplicadas, pérdidas por vencimiento y poca trazabilidad al corregir cantidades. MediTrack concentra el catálogo, los niveles de stock, las fechas de vencimiento y el historial de entradas y salidas; el dashboard resume las métricas necesarias para supervisar el inventario.

El alcance actual es el **control de inventario**. No gestiona recetas, pacientes, ventas, proveedores ni órdenes de compra, y no sustituye los controles profesionales o regulatorios aplicables a una farmacia.

## 2. Arquitectura

Se utiliza una arquitectura cliente-servidor con una SPA React que consume una API REST, y un backend modular desplegado como una sola aplicación (monolito modular):

```text
Navegador (React + TypeScript)
        │ HTTP/JSON (/api)
        ▼
API REST (Express + Zod)
        │ Prisma Client
        ▼
PostgreSQL (servidor relacional)
```

El frontend presenta las vistas y gestiona el estado de interfaz. Express expone los recursos, valida las entradas, ejecuta las reglas de negocio y usa Prisma para acceder a PostgreSQL. Los cambios que combinan actualización de stock y creación de movimiento se ejecutan en una transacción.

## 3. Por qué esta arquitectura es adecuada

- **Separación clara de responsabilidades:** presentación, reglas y persistencia pueden evolucionar sin mezclar el acceso a datos con los componentes visuales.
- **Adecuada para una SPA pequeña o mediana:** la API JSON permite mantener navegación y filtros ágiles en el cliente, a la vez que centraliza las mutaciones persistentes.
- **Prisma con TypeScript:** proporciona un esquema explícito, consultas tipadas y migraciones reproducibles.
- **PostgreSQL:** ofrece transacciones y concurrencia adecuadas para despliegues con varias cajas y sucursales.
- **Monolito modular:** mantiene simple la operación y el despliegue en este alcance, sin la sobrecarga de microservicios.

## 4. Bloques del sistema

### Frontend

Ubicación: `frontend/`. React 19, TypeScript y Vite implementan dashboard, inventario, formularios, detalle del medicamento, historial y alertas. React Router gestiona las rutas. Zustand conserva el inventario cargado en memoria y se actualiza tras las respuestas exitosas de la API. `frontend/src/utils/api.ts` centraliza las peticiones HTTP; `VITE_API_URL` permite configurar su prefijo.

React Hook Form y Zod validan los formularios en el cliente para dar feedback inmediato. Los filtros avanzados, ordenamiento y exportación CSV se aplican en el frontend sobre el listado recibido. El POS incorpora búsqueda por código de barras, carrito, pagos combinados, ticket imprimible y cierre de caja. Las vistas de usuarios, lotes/compras, reportes, auditoría y sesiones están habilitadas según el rol.

### Backend

Ubicación: `backend/`. Express sirve la API bajo `/api`, Zod valida parámetros y cuerpos de las solicitudes, y Prisma conecta el dominio con PostgreSQL. Las rutas separan autenticación, catálogo/inventario, POS/caja, alertas/reportes y administración. El middleware centraliza autenticación, permisos y errores. El seed importa datos demostrativos del frontend y crea el lote inicial de cada medicamento sin sobrescribir existencias al ejecutarse de nuevo.

El backend separa el adaptador HTTP de los casos de uso: `routes/` valida la solicitud, verifica permisos y define el código/respuesta HTTP; `services/` contiene consultas, reglas de negocio y transacciones, usando Prisma como acceso a datos. `inventoryStates.ts` es la fuente única de estados de inventario y provee tanto los cálculos de respuesta como los predicados SQL reutilizados por alertas y dashboard. Las alertas seleccionan candidatos en PostgreSQL antes de cargar sus detalles; el dashboard devuelve agregados SQL sin materializar el inventario completo.

El acceso se realiza mediante sesiones aleatorias persistidas como hashes en la base de datos y entregadas en una cookie HttpOnly/SameSite. Los roles son `CAJERO`, `ALMACENERO` y `ADMIN`; la API comprueba permisos en cada operación. El primer administrador se configura con `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` (al menos 12 caracteres) antes de iniciar el backend.

| Permiso | Cajero | Almacenero | Administrador |
|---|---:|---:|---:|
| Consultar inventario, precios de venta y alertas de su sucursal | Sí | Sí | Sí |
| Vender, cobrar, ver/anular/devolver sus ventas | Sí, sujeto a caja abierta y antes del cierre | No | Sí, todas las sucursales |
| Descuento | Hasta `CASHIER_MAX_DISCOUNT_PERCENT` (10% por defecto) | No vende | Configurable, hasta 100% |
| Crear/editar medicamentos | No | Sí; precios y stock quedan fuera de su permiso | Sí |
| Recibir compras, administrar proveedores/lotes y transferir existencias | No | Sí, sin ver costos | Sí |
| Consultar costos, márgenes y reportes de ventas | No | No | Sí |
| Gestionar usuarios, sucursales, respaldos y auditoría | No | No | Sí |

Endpoints principales:

| Método | Ruta | Función |
|---|---|---|
| POST/GET | `/api/auth/login`, `/api/auth/me` | Inicio de sesión y usuario de sesión |
| POST | `/api/auth/logout`, `/api/auth/password` | Cierre de sesión y cambio de contraseña |
| GET/POST/PATCH | `/api/auth/users` | Gestión de usuarios; solo administrador |
| GET/POST/PUT/DELETE | `/api/medicamentos` | Catálogo con permisos según rol; la eliminación se rechaza si hay ventas/compras históricas vinculadas |
| POST | `/api/medicamentos/:id/movimientos` | Ajuste de stock e historial |
| GET/POST/PATCH | `/api/sucursales`, `/api/lotes`, `/api/proveedores` | Sucursales, lotes y proveedores |
| POST/GET | `/api/compras` | Recepción de compras por lote |
| POST/GET | `/api/sucursales/:id/transferencias`, `/api/transferencias` | Transferencia FEFO de stock entre sucursales |
| POST | `/api/pos/ventas` | Venta, pagos combinados y descuento |
| POST/GET | `/api/pos/caja/*` | Apertura, movimientos, consulta y cierre/arqueo |
| POST | `/api/pos/ventas/:id/devoluciones` | Devolución parcial o total |
| GET | `/api/alertas`, `/api/dashboard` | Alertas por stock/lotes y métricas (dashboard financiero solo ADMIN) |
| GET | `/api/reportes/ventas`, `/api/reportes/inventario` | Reportes con alcance por sucursal y rol |
| GET | `/api/auditoria` | Registro de operaciones; solo administrador |
| GET/POST | `/api/admin/backups` | Listar y crear respaldos; solo administrador |

### Base de datos

PostgreSQL almacena medicamentos, existencias por sucursal, lotes, compras/proveedores, usuarios/sesiones, movimientos de inventario, ventas/detalles/pagos, cajas/devoluciones y auditoría. El esquema es `backend/prisma/schema.prisma`; Prisma CLI usa `backend/prisma.config.ts` y las migraciones PostgreSQL versionadas en `backend/prisma/migrations-postgresql/`. La carpeta `backend/prisma/migrations/` conserva el historial SQLite anterior y no se ejecuta con la configuración actual. El stock del medicamento es el agregado; `StockSucursal` contiene el stock operativo de cada local.

## 5. Esquema de datos

### `Medicamento`

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | String, PK | Identificador generado por la API; el seed usa identificadores `med-*` |
| `nombre` | String, único | Nombre comercial |
| `principioActivo` | String | Principio activo |
| `categoria`, `presentacion`, `laboratorio` | String | Clasificación y datos descriptivos |
| `precioCompra`, `precioVenta` | Float | Precios por unidad de inventario |
| `stock`, `stockMinimo` | Int | Cantidad disponible y umbral de reposición |
| `fechaVencimiento` | String | Fecha de vencimiento en formato ISO `YYYY-MM-DD` |
| `lote` | String | Código del lote registrado |
| `requiereReceta` | Boolean | Indicador informativo de receta |
| `ubicacion`, `notas` | String | Ubicación física y observaciones |
| `fechaRegistro` | String | Fecha de creación en ISO |
| `codigoBarras` | String, único y opcional | Identificación para búsqueda rápida en POS |
| `createdAt`, `updatedAt` | DateTime | Marcas de auditoría técnica |

### `Movimiento`

Cada movimiento contiene `id`, `medicamentoId`, `tipo` (`entrada` o `salida`), `cantidad`, `motivo`, `fecha` y `stockResultante`. Existe una relación muchos-a-uno con `Medicamento` y un índice por medicamento y fecha. La creación del movimiento y la actualización de `stock` se confirman juntas o se revierten juntas.

### Usuarios y seguridad

`Usuario` guarda correo único, nombre, hash de contraseña, rol (`CAJERO`, `ALMACENERO`, `ADMIN`), estado activo y sucursal opcional. `Sesion` almacena un hash del token aleatorio, usuario y caducidad; el token original solo vive en una cookie HttpOnly. `Auditoria` conserva usuario, acción, entidad, detalle, IP y fecha.

### Operación por sucursal

`Sucursal` representa cada local; `StockSucursal` relaciona medicamento y local con su cantidad. `Lote` lleva código, sucursal, unidades restantes, vencimiento y costo unitario. Las salidas por venta descuentan primero los lotes vigentes con vencimiento más próximo (FEFO). `Proveedor`, `Compra` y `DetalleCompra` representan recepciones de mercadería y su lote.

### Ventas y caja

`Venta` guarda cajero, sucursal, importes, descuento, impuesto, moneda, estado y referencia de receta opcional. `DetalleVenta` conserva nombre, precio/costo unitario y lote al momento de vender; `Pago` permite dividir el cobro entre efectivo, tarjeta y transferencia. `Caja` conserva apertura, cierre esperado/declarado y operador; `MovimientoCaja` registra cobros en efectivo, entradas, retiros y reembolsos. `Devolucion` y `DetalleDevolucion` mantienen las devoluciones parciales vinculadas a los artículos vendidos.

## 6. Decisiones técnicas

1. **React + TypeScript + Vite:** desarrollo rápido de la SPA con tipado estático y compilación optimizada.
2. **Express y REST/JSON:** interfaz HTTP sencilla para separar cliente y servidor y facilitar futuros clientes.
3. **Prisma + PostgreSQL:** esquema declarativo, migraciones y consultas tipadas para un motor relacional multiusuario.
4. **Zod en formularios y API:** validación próxima a la captura en el cliente y validación independiente en el servidor, que nunca debe confiar en datos del navegador.
5. **Zustand en memoria:** comparte el inventario entre vistas y sincroniza el estado solo después de que el backend confirme la operación; la persistencia real reside en PostgreSQL.
6. **Transacciones para movimientos:** evita que el stock se actualice sin registrar su historial o viceversa; las salidas que superan el stock disponible se rechazan con HTTP 422.
7. **Carga demostrativa vía seed:** los datos de ejemplo se cargan explícitamente en la base de datos; el frontend ya no los toma como fuente de datos.
8. **Cálculos de inventario:** filtros detallados y CSV permanecen en el cliente; dashboard y alertas usan endpoints agregados del backend.
9. **Sesiones persistidas, no JWT en localStorage:** token aleatorio con hash en PostgreSQL, cookie HttpOnly/SameSite, caducidad y revocación de sesiones.
10. **Sucursal y lotes:** existencias se operan por local y los lotes se consumen por FEFO; productos recibidos requieren fecha de vencimiento no expirada.
11. **Pagos y caja:** pagos combinados deben sumar exactamente el total; descuentos de cajero están limitados al porcentaje configurable (10% por defecto). La moneda y el impuesto también son configurables.

## 7. Flujos principales

### Inicio y lectura

1. La SPA solicita `GET /api/medicamentos` al iniciar.
2. Express obtiene medicamentos e historial mediante Prisma.
3. Zustand mantiene la respuesta para que inventario, detalle y edición la compartan.
4. Dashboard y alertas consultan adicionalmente `GET /api/dashboard` y `GET /api/alertas`.

### Alta o edición

1. El formulario valida campos y reglas de negocio en el navegador.
2. Envía `POST` o `PUT` en JSON.
3. La API vuelve a validar la entrada y ejecuta la operación con Prisma.
4. El cliente refleja el resultado devuelto por el servidor o informa el error sin simular éxito.

### Movimiento de inventario

1. El usuario selecciona entrada o salida, cantidad y motivo.
2. El cliente envía `POST /api/medicamentos/:id/movimientos`.
3. El backend comprueba la existencia del medicamento y que la salida no exceda el stock.
4. En una transacción actualiza el stock e inserta el movimiento con su stock resultante.
5. La API responde con el movimiento y el frontend actualiza stock e historial.

### Eliminación

La interfaz pide confirmación; el backend archiva el producto con stock cero y conserva los movimientos y relaciones históricas. Si la petición falla, el estado local no se elimina.

### Inicio de sesión y permisos

1. El primer administrador se provisiona mediante `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD`.
2. Al iniciar sesión, el backend compara el hash bcrypt, persiste una sesión y entrega el token en una cookie HttpOnly.
3. Cada petición protegida comprueba sesión activa y permiso del rol. El cajero no recibe costos/márgenes; el almacenero puede recibir y ajustar stock, pero no cambiar precios; el administrador gestiona todo.
4. El administrador puede crear/desactivar cuentas, cambiar roles/sucursales y restablecer contraseñas. El usuario también puede cambiar su contraseña y revocar sesiones.

### Compra y recepción de un lote

El almacenero o administrador selecciona proveedor, sucursal, medicamento, código de lote, cantidad y vencimiento. El backend registra compra/lote, incrementa stock de la sucursal y agregado, crea movimiento y auditoría en una transacción. El almacenero no ve costos; el costo interno se conserva para reportes administrativos.

### Venta, cobro y cierre

1. Cajero abre su caja con el efectivo inicial y busca productos o escanea el código de barras.
2. La venta requiere caja abierta; el servidor verifica sucursal, stock, lotes vigentes, receta de referencia y límite de descuento.
3. Los pagos combinados deben coincidir con el total. En una transacción se crean venta/detalles/pagos, se descuentan lotes y stock, se registra el efectivo en caja y auditoría.
4. Se muestra/imprime un ticket no fiscal. El cajero cierra la caja con el monto contado y el sistema informa diferencia contra lo esperado.
5. Devoluciones parciales y anulaciones deben referenciar una venta. El cajero solo gestiona las propias antes de cerrar; administrador puede gestionar cualquier venta.

## 8. Retos del proceso

- **Conservar un contrato común entre frontend y API:** los nombres, tipos y fechas del JSON deben coincidir con los usados en componentes y formularios.
- **Evitar divergencia del stock:** se requiere que movimiento e inventario cambien atómicamente y que el servidor, no solo la vista, impida salidas imposibles.
- **Migrar desde persistencia local/datos de muestra:** el navegador no debe considerarse fuente de verdad; el seed permite iniciar una base coherente y repetible.
- **Fechas de vencimiento:** se representan como fechas ISO sin hora para evitar desplazamientos de zona horaria al comparar días.
- **Experiencia ante fallos de red:** la carga inicial presenta reintento y las mutaciones solo actualizan el estado tras éxito; dashboard y alertas muestran su estado de carga/error.
- **Escala de consultas:** la lista completa funciona para el volumen esperado de una farmacia de barrio; para catálogos grandes se debería añadir paginación y mover filtros al servidor.
- **Datos monetarios por lote:** se guarda precio/costo en la venta para que el reporte histórico no dependa del precio actual del catálogo.
- **Concurrencia de caja/devoluciones:** claves únicas, transacciones e incrementos de revisión evitan aperturas simultáneas duplicadas y devoluciones concurrentes por encima de lo vendido.
- **Adecuación fiscal:** al desconocer país y normativa, el POS produce un ticket imprimible no fiscal; impuesto se configura, pero no se implementa facturación electrónica oficial.

## 9. Calidad

- TypeScript en frontend y backend con opciones estrictas en la configuración del servidor.
- Esquemas Zod para validar los datos que entran a la API y formularios del cliente.
- Reglas centrales para cantidades no negativas, valores requeridos y movimientos positivos; saldo insuficiente devuelve 422.
- Operaciones relacionadas con el stock dentro de transacciones Prisma.
- Manejo de errores HTTP consistente: 400 para validación, 404 para inexistentes, 409 para conflictos de unicidad y 422 para stock insuficiente.
- Suites frontend y backend con Vitest; Testing Library comprueba interfaz/estado, mientras el backend prueba permisos, descuentos, pagos, FEFO y limitación de intentos.
- Comandos pnpm del workspace para desarrollo, construcción, pruebas, migraciones y seed.

Para ejecutar la suite: `pnpm test`. Las pruebas y build requieren haber instalado previamente las dependencias.

## 10. Seguridad

- El backend valida entradas JSON con Zod; el navegador nunca es fuente de autoridad para precios, roles, descuentos, sucursal ni cantidades vendidas.
- Contraseñas se guardan con bcrypt (factor 12); sesiones usan tokens aleatorios de 256 bits cuyo hash SHA-256 se almacena en la base y tienen vencimiento/revocación.
- Los intentos de acceso fallidos se limitan a cinco por IP cada 15 minutos. Los mensajes de credenciales no revelan si existe el correo.
- Cookies de sesión HttpOnly, SameSite Strict y Secure en producción; CORS usa origen configurable y credenciales explícitas.
- La API aplica autorización en servidor, limita el dashboard financiero y costos a administradores y restringe existencias a la sucursal asignada.
- Respaldos PostgreSQL en formato custom (`pg_dump`) se crean al arrancar y cada 24 horas por defecto, además de permitir creación manual; se retienen los 10 más recientes y se descargan solo con rol ADMIN.
- La API restringe CORS mediante `CORS_ORIGIN`, configurable en `backend/.env`.
- Los mensajes al cliente evitan exponer detalles internos de errores de base de datos; el detalle técnico se registra en el servidor.
- PostgreSQL y el archivo `.env` deben permanecer fuera del control de versiones. `.env.example` solo contiene valores de ejemplo; los datos se conservan en volúmenes Docker.
- Prisma consulta mediante parámetros en lugar de concatenar SQL manualmente.

**Límites de seguridad actuales:** la lista de intentos y sesiones está diseñada para una instancia; el limitador por IP es en memoria y no se sincroniza entre varias réplicas. No hay segundo factor, proveedor de recuperación de contraseña por correo, TLS terminado por esta aplicación ni cifrado de respaldos. En producción se debe terminar TLS en un proxy confiable, proteger `BACKUP_DIR`, definir secretos propios, mantener respaldos fuera del mismo disco y adoptar facturación/controles farmacéuticos locales. CORS no reemplaza autorización.

## Instalación y ejecución

Requisitos: Node.js compatible con las dependencias y pnpm.

```bash
pnpm install

# Preparar variables y PostgreSQL local
cp .env.docker.example .env
docker compose up -d db
cp backend/.env.example backend/.env
# Hacer coincidir la contraseña en DATABASE_URL con POSTGRES_PASSWORD y configurar el administrador.
# Generar el cliente Prisma antes de compilar o ejecutar la API
pnpm --filter @meditrack/backend db:generate
pnpm --filter @meditrack/backend db:migrate
pnpm --filter @meditrack/backend db:seed

# Ejecutar frontend y backend en paralelo
pnpm dev

# Pruebas y build
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

`pnpm test` ejecuta pruebas de frontend y backend. Para la suite backend inicia antes la base PostgreSQL aislada: `docker compose --profile test up -d --wait db-test`. El runner solo acepta una URL de pruebas cuyo nombre termine en `_test`; define `TEST_DATABASE_URL` para usar otra instancia. Al terminar, puedes retirar solo ese servicio temporal con `docker compose --profile test rm -sf db-test`. Nunca apuntes `TEST_DATABASE_URL` a producción.

En despliegues, ejecutar `pnpm --filter @meditrack/backend db:deploy` (no `migrate dev`) para aplicar las migraciones ya versionadas. Ejecutar `db:generate` después de instalar dependencias y antes de compilar.

### Despliegue con Docker

El frontend usa Nginx para servir la SPA y proxificar `/api` al servicio backend en el mismo origen. Desde la raíz:

```bash
cp .env.docker.example .env
# Editar .env: usar un email válido, una contraseña segura y el origen público real.
docker compose up --build -d
```

La interfaz queda en `http://localhost:8080` (ajustable con `WEB_PORT`). PostgreSQL persiste en el volumen `postgres-data` y los respaldos en `meditrack-backups`; el puerto de PostgreSQL, si se necesita para desarrollo, solo se publica en loopback. Las migraciones se aplican al iniciar el backend. No expongas el puerto del backend directamente ni uses las credenciales de ejemplo en producción. La contraseña de PostgreSQL debe usar caracteres URL-safe (`A-Z`, `a-z`, dígitos, `_` o `-`).

La instalación PostgreSQL inicia una base nueva. No convierte ni importa automáticamente una antigua base SQLite; conserva el archivo original y planifica su exportación/importación antes de cambiar un despliegue existente.

En despliegues fuera de Compose, termina HTTPS en un proxy inverso y configura `CORS_ORIGIN` con el/los orígenes exactos (sin `*`); con el proxy del mismo origen, CORS no interviene en las llamadas del navegador. Si la API queda detrás de exactamente un proxy de confianza, configura `TRUST_PROXY=1` para identificar correctamente el cliente en el rate limit. No habilites esa opción si el backend es accesible directamente.

Ejecuta `pnpm audit` antes de publicar; las versiones transitivas con avisos de seguridad se fuerzan a versiones corregidas en `pnpm-workspace.yaml`. Mantén las imágenes Docker reconstruidas periódicamente para recibir actualizaciones de las etiquetas base.

Los importes activos se almacenan en PostgreSQL como enteros en céntimos. La capa Prisma convierte automáticamente las unidades monetarias de la API a céntimos al escribir y de nuevo a unidades al leer; no enviar ni consumir valores en céntimos desde el frontend. Las columnas `DOUBLE PRECISION` legadas se mantienen por compatibilidad, pero la aplicación no las usa.

El frontend utiliza `VITE_API_URL` (por defecto `http://localhost:3000/api`); se puede copiar `frontend/.env.example` a `frontend/.env.local`. En `backend/.env` establece `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` con una contraseña de 12 caracteres o más antes del primer arranque. También se configuran `PORT`, `CORS_ORIGIN`, `DATABASE_URL`, `CURRENCY`, `TAX_RATE_PERCENT`, `CASHIER_MAX_DISCOUNT_PERCENT`, `DEFAULT_BRANCH_NAME`, `BACKUP_DIR` y `BACKUP_INTERVAL_HOURS`.

## Estructura

```text
meditrack/
├── frontend/
│   └── src/              # SPA, vistas, componentes, store, API client y pruebas
├── backend/
│   ├── prisma/           # Esquema y seed
│   └── src/              # Aplicación Express, rutas, middleware y Prisma client
├── package.json          # Scripts del workspace pnpm
└── pnpm-workspace.yaml
```
