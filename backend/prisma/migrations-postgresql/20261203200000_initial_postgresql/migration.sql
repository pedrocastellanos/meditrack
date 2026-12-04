CREATE TABLE "Medicamento" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "nombreNormalizado" TEXT NOT NULL DEFAULT '',
    "presentacionNormalizada" TEXT NOT NULL DEFAULT '',
    "laboratorioNormalizado" TEXT NOT NULL DEFAULT '',
    "principioActivo" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "presentacion" TEXT NOT NULL,
    "laboratorio" TEXT NOT NULL,
    "precioCompraCents" INTEGER NOT NULL,
    "precioVentaCents" INTEGER NOT NULL,
    "precioCompra" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "precioVenta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "stockMinimo" INTEGER NOT NULL DEFAULT 0,
    "fechaVencimiento" TEXT NOT NULL,
    "lote" TEXT NOT NULL,
    "requiereReceta" BOOLEAN NOT NULL DEFAULT false,
    "ubicacion" TEXT NOT NULL DEFAULT '',
    "notas" TEXT NOT NULL DEFAULT '',
    "fechaRegistroDateTime" TIMESTAMP(3) NOT NULL,
    "fechaRegistro" TEXT NOT NULL DEFAULT '',
    "codigoBarras" TEXT,
    "archivadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Medicamento_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "rol" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sucursalId" TEXT,
    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Sucursal" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Sucursal_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Usuario"
    ADD CONSTRAINT "Usuario_sucursalId_fkey"
    FOREIGN KEY ("sucursalId") REFERENCES "Sucursal" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "Proveedor" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT,
    "telefono" TEXT,
    "notas" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Proveedor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Movimiento" (
    "id" TEXT NOT NULL,
    "medicamentoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "observacion" TEXT,
    "fechaDateTime" TIMESTAMP(3) NOT NULL,
    "fecha" TEXT NOT NULL DEFAULT '',
    "stockResultante" INTEGER NOT NULL,
    "usuarioId" TEXT,
    "sucursalId" TEXT,
    "loteId" TEXT,
    CONSTRAINT "Movimiento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Movimiento_medicamentoId_fkey" FOREIGN KEY ("medicamentoId") REFERENCES "Medicamento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Sesion" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Sesion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Sesion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Auditoria" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "detalle" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Auditoria_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockSucursal" (
    "id" TEXT NOT NULL,
    "medicamentoId" TEXT NOT NULL,
    "sucursalId" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "StockSucursal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StockSucursal_medicamentoId_fkey" FOREIGN KEY ("medicamentoId") REFERENCES "Medicamento" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StockSucursal_sucursalId_fkey" FOREIGN KEY ("sucursalId") REFERENCES "Sucursal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Lote" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "medicamentoId" TEXT NOT NULL,
    "sucursalId" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 0,
    "fechaVencimiento" TEXT NOT NULL,
    "costoUnitarioCents" INTEGER NOT NULL,
    "costoUnitario" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Lote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Lote_medicamentoId_fkey" FOREIGN KEY ("medicamentoId") REFERENCES "Medicamento" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Lote_sucursalId_fkey" FOREIGN KEY ("sucursalId") REFERENCES "Sucursal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Compra" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT NOT NULL,
    "sucursalId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL DEFAULT 'RECIBIDA',
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Compra_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Compra_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Compra_sucursalId_fkey" FOREIGN KEY ("sucursalId") REFERENCES "Sucursal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "DetalleCompra" (
    "id" TEXT NOT NULL,
    "compraId" TEXT NOT NULL,
    "medicamentoId" TEXT NOT NULL,
    "loteId" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "costoUnitarioCents" INTEGER NOT NULL,
    "costoUnitario" DOUBLE PRECISION NOT NULL DEFAULT 0,
    CONSTRAINT "DetalleCompra_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DetalleCompra_compraId_fkey" FOREIGN KEY ("compraId") REFERENCES "Compra" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DetalleCompra_medicamentoId_fkey" FOREIGN KEY ("medicamentoId") REFERENCES "Medicamento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DetalleCompra_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "Lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Transferencia" (
    "id" TEXT NOT NULL,
    "origenId" TEXT NOT NULL,
    "destinoId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Transferencia_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Transferencia_origenId_fkey" FOREIGN KEY ("origenId") REFERENCES "Sucursal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Transferencia_destinoId_fkey" FOREIGN KEY ("destinoId") REFERENCES "Sucursal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Transferencia_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "DetalleTransferencia" (
    "id" TEXT NOT NULL,
    "transferenciaId" TEXT NOT NULL,
    "medicamentoId" TEXT NOT NULL,
    "codigoLote" TEXT,
    "fechaVencimiento" TEXT,
    "costoUnitarioCents" INTEGER,
    "costoUnitario" DOUBLE PRECISION,
    "cantidad" INTEGER NOT NULL,
    CONSTRAINT "DetalleTransferencia_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DetalleTransferencia_transferenciaId_fkey" FOREIGN KEY ("transferenciaId") REFERENCES "Transferencia" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DetalleTransferencia_medicamentoId_fkey" FOREIGN KEY ("medicamentoId") REFERENCES "Medicamento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Venta" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "sucursalId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "clienteNombre" TEXT,
    "subtotalCents" INTEGER NOT NULL,
    "descuentoCents" INTEGER NOT NULL DEFAULT 0,
    "impuestoCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "descuento" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "impuesto" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "moneda" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'COMPLETADA',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "recetaRef" TEXT,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Venta_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Venta_sucursalId_fkey" FOREIGN KEY ("sucursalId") REFERENCES "Sucursal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Venta_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "DetalleVenta" (
    "id" TEXT NOT NULL,
    "ventaId" TEXT NOT NULL,
    "medicamentoId" TEXT NOT NULL,
    "loteId" TEXT,
    "nombre" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precioUnitarioCents" INTEGER NOT NULL,
    "costoUnitarioCents" INTEGER NOT NULL DEFAULT 0,
    "descuentoCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "precioUnitario" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costoUnitario" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "descuento" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    CONSTRAINT "DetalleVenta_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DetalleVenta_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DetalleVenta_medicamentoId_fkey" FOREIGN KEY ("medicamentoId") REFERENCES "Medicamento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DetalleVenta_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "Lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Pago" (
    "id" TEXT NOT NULL,
    "ventaId" TEXT NOT NULL,
    "metodo" TEXT NOT NULL,
    "montoCents" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "referencia" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Pago_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Pago_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Caja" (
    "id" TEXT NOT NULL,
    "openKey" TEXT,
    "sucursalId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "aperturaCents" INTEGER NOT NULL,
    "cierreDeclaradoCents" INTEGER,
    "cierreEsperadoCents" INTEGER,
    "apertura" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cierreDeclarado" DOUBLE PRECISION,
    "cierreEsperado" DOUBLE PRECISION,
    "estado" TEXT NOT NULL DEFAULT 'ABIERTA',
    "abiertaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradaEn" TIMESTAMP(3),
    CONSTRAINT "Caja_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Caja_sucursalId_fkey" FOREIGN KEY ("sucursalId") REFERENCES "Sucursal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Caja_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "MovimientoCaja" (
    "id" TEXT NOT NULL,
    "cajaId" TEXT NOT NULL,
    "ventaId" TEXT,
    "tipo" TEXT NOT NULL,
    "montoCents" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "motivo" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MovimientoCaja_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MovimientoCaja_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "Caja" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MovimientoCaja_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Devolucion" (
    "id" TEXT NOT NULL,
    "ventaId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "metodoReembolso" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Devolucion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Devolucion_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "DetalleDevolucion" (
    "id" TEXT NOT NULL,
    "devolucionId" TEXT NOT NULL,
    "detalleVentaId" TEXT NOT NULL,
    "loteId" TEXT,
    "cantidad" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    CONSTRAINT "DetalleDevolucion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DetalleDevolucion_devolucionId_fkey" FOREIGN KEY ("devolucionId") REFERENCES "Devolucion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DetalleDevolucion_detalleVentaId_fkey" FOREIGN KEY ("detalleVentaId") REFERENCES "DetalleVenta" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DetalleDevolucion_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "Lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Medicamento_codigoBarras_key" ON "Medicamento"("codigoBarras");
CREATE UNIQUE INDEX "Medicamento_nombreNormalizado_presentacionNormalizada_laboratorioNormalizado_key" ON "Medicamento"("nombreNormalizado", "presentacionNormalizada", "laboratorioNormalizado");
CREATE INDEX "Medicamento_categoria_idx" ON "Medicamento"("categoria");
CREATE INDEX "Medicamento_fechaVencimiento_idx" ON "Medicamento"("fechaVencimiento");
CREATE INDEX "Medicamento_stock_stockMinimo_idx" ON "Medicamento"("stock", "stockMinimo");
CREATE INDEX "Movimiento_medicamentoId_fecha_idx" ON "Movimiento"("medicamentoId", "fechaDateTime");
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");
CREATE INDEX "Sesion_usuarioId_expiraEn_idx" ON "Sesion"("usuarioId", "expiraEn");
CREATE UNIQUE INDEX "Sesion_tokenHash_key" ON "Sesion"("tokenHash");
CREATE INDEX "Auditoria_entidad_entidadId_createdAt_idx" ON "Auditoria"("entidad", "entidadId", "createdAt");
CREATE UNIQUE INDEX "Sucursal_nombre_key" ON "Sucursal"("nombre");
CREATE UNIQUE INDEX "StockSucursal_medicamentoId_sucursalId_key" ON "StockSucursal"("medicamentoId", "sucursalId");
CREATE INDEX "StockSucursal_sucursalId_cantidad_idx" ON "StockSucursal"("sucursalId", "cantidad");
CREATE UNIQUE INDEX "Lote_codigo_medicamentoId_sucursalId_key" ON "Lote"("codigo", "medicamentoId", "sucursalId");
CREATE INDEX "Lote_medicamentoId_fechaVencimiento_cantidad_idx" ON "Lote"("medicamentoId", "fechaVencimiento", "cantidad");
CREATE UNIQUE INDEX "DetalleCompra_loteId_key" ON "DetalleCompra"("loteId");
CREATE INDEX "Transferencia_origenId_fecha_idx" ON "Transferencia"("origenId", "fecha");
CREATE INDEX "Transferencia_destinoId_fecha_idx" ON "Transferencia"("destinoId", "fecha");
CREATE UNIQUE INDEX "Venta_numero_key" ON "Venta"("numero");
CREATE INDEX "Venta_sucursalId_fecha_estado_idx" ON "Venta"("sucursalId", "fecha", "estado");
CREATE INDEX "Venta_usuarioId_fecha_idx" ON "Venta"("usuarioId", "fecha");
CREATE UNIQUE INDEX "Caja_openKey_key" ON "Caja"("openKey");
CREATE INDEX "Caja_sucursalId_estado_idx" ON "Caja"("sucursalId", "estado");
CREATE INDEX "Caja_usuarioId_abiertaEn_idx" ON "Caja"("usuarioId", "abiertaEn");
CREATE UNIQUE INDEX "MovimientoCaja_ventaId_key" ON "MovimientoCaja"("ventaId");
