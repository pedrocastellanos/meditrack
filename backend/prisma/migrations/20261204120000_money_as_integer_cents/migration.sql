-- Move authoritative monetary values to integer cents. SQLite keeps the old
-- NOT NULL REAL columns as compatibility shadows with Prisma-side defaults;
-- application reads and writes use only the new integer columns.
ALTER TABLE "Medicamento" ADD COLUMN "precioCompraCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Medicamento" ADD COLUMN "precioVentaCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Medicamento" SET
  "precioCompraCents" = CAST(ROUND("precioCompra" * 100) AS INTEGER),
  "precioVentaCents" = CAST(ROUND("precioVenta" * 100) AS INTEGER);

ALTER TABLE "Lote" ADD COLUMN "costoUnitarioCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Lote" SET "costoUnitarioCents" = CAST(ROUND("costoUnitario" * 100) AS INTEGER);

ALTER TABLE "Compra" ADD COLUMN "totalCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Compra" SET "totalCents" = CAST(ROUND("total" * 100) AS INTEGER);

ALTER TABLE "DetalleCompra" ADD COLUMN "costoUnitarioCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "DetalleCompra" SET "costoUnitarioCents" = CAST(ROUND("costoUnitario" * 100) AS INTEGER);

ALTER TABLE "DetalleTransferencia" ADD COLUMN "costoUnitarioCents" INTEGER;
UPDATE "DetalleTransferencia" SET "costoUnitarioCents" = CAST(ROUND("costoUnitario" * 100) AS INTEGER)
WHERE "costoUnitario" IS NOT NULL;

ALTER TABLE "Venta" ADD COLUMN "subtotalCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Venta" ADD COLUMN "descuentoCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Venta" ADD COLUMN "impuestoCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Venta" ADD COLUMN "totalCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Venta" SET
  "subtotalCents" = CAST(ROUND("subtotal" * 100) AS INTEGER),
  "descuentoCents" = CAST(ROUND("descuento" * 100) AS INTEGER),
  "impuestoCents" = CAST(ROUND("impuesto" * 100) AS INTEGER),
  "totalCents" = CAST(ROUND("total" * 100) AS INTEGER);

ALTER TABLE "DetalleVenta" ADD COLUMN "precioUnitarioCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "DetalleVenta" ADD COLUMN "costoUnitarioCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "DetalleVenta" ADD COLUMN "descuentoCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "DetalleVenta" ADD COLUMN "totalCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "DetalleVenta" SET
  "precioUnitarioCents" = CAST(ROUND("precioUnitario" * 100) AS INTEGER),
  "costoUnitarioCents" = CAST(ROUND("costoUnitario" * 100) AS INTEGER),
  "descuentoCents" = CAST(ROUND("descuento" * 100) AS INTEGER),
  "totalCents" = CAST(ROUND("total" * 100) AS INTEGER);

ALTER TABLE "Pago" ADD COLUMN "montoCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Pago" SET "montoCents" = CAST(ROUND("monto" * 100) AS INTEGER);

ALTER TABLE "Caja" ADD COLUMN "aperturaCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Caja" ADD COLUMN "cierreDeclaradoCents" INTEGER;
ALTER TABLE "Caja" ADD COLUMN "cierreEsperadoCents" INTEGER;
UPDATE "Caja" SET
  "aperturaCents" = CAST(ROUND("apertura" * 100) AS INTEGER),
  "cierreDeclaradoCents" = CASE WHEN "cierreDeclarado" IS NULL THEN NULL ELSE CAST(ROUND("cierreDeclarado" * 100) AS INTEGER) END,
  "cierreEsperadoCents" = CASE WHEN "cierreEsperado" IS NULL THEN NULL ELSE CAST(ROUND("cierreEsperado" * 100) AS INTEGER) END;

ALTER TABLE "MovimientoCaja" ADD COLUMN "montoCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "MovimientoCaja" SET "montoCents" = CAST(ROUND("monto" * 100) AS INTEGER);

ALTER TABLE "Devolucion" ADD COLUMN "totalCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "Devolucion" SET "totalCents" = CAST(ROUND("total" * 100) AS INTEGER);

ALTER TABLE "DetalleDevolucion" ADD COLUMN "totalCents" INTEGER NOT NULL DEFAULT 0;
UPDATE "DetalleDevolucion" SET "totalCents" = CAST(ROUND("total" * 100) AS INTEGER);
