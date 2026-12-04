-- Existing date values are ISO strings, which are compatible with Prisma DateTime.
-- Normalize date-only/legacy values to UTC midnight before changing the Prisma types.
UPDATE "Medicamento"
SET "fechaRegistro" = "fechaRegistro" || 'T00:00:00.000Z'
WHERE "fechaRegistro" NOT LIKE '%T%';

UPDATE "Movimiento"
SET "fecha" = "fecha" || 'Z'
WHERE "fecha" LIKE '%T%' AND "fecha" NOT LIKE '%Z' AND "fecha" NOT LIKE '%+%';

UPDATE "Movimiento"
SET "fecha" = "fecha" || 'T00:00:00.000Z'
WHERE "fecha" NOT LIKE '%T%';

CREATE INDEX IF NOT EXISTS "Medicamento_categoria_idx" ON "Medicamento"("categoria");
CREATE INDEX IF NOT EXISTS "Medicamento_fechaVencimiento_idx" ON "Medicamento"("fechaVencimiento");
CREATE INDEX IF NOT EXISTS "Medicamento_stock_stockMinimo_idx" ON "Medicamento"("stock", "stockMinimo");

-- Keep enum-like values constrained even though SQLite/Prisma model these columns as String.
CREATE TRIGGER IF NOT EXISTS "Movimiento_tipo_check_insert"
BEFORE INSERT ON "Movimiento"
WHEN NEW."tipo" NOT IN ('entrada', 'salida')
BEGIN
  SELECT RAISE(ABORT, 'Movimiento.tipo must be entrada or salida');
END;

CREATE TRIGGER IF NOT EXISTS "Movimiento_tipo_check_update"
BEFORE UPDATE OF "tipo" ON "Movimiento"
WHEN NEW."tipo" NOT IN ('entrada', 'salida')
BEGIN
  SELECT RAISE(ABORT, 'Movimiento.tipo must be entrada or salida');
END;

CREATE TRIGGER IF NOT EXISTS "Medicamento_categoria_check_insert"
BEFORE INSERT ON "Medicamento"
WHEN length(trim(NEW."categoria")) = 0 OR length(NEW."categoria") > 80
BEGIN
  SELECT RAISE(ABORT, 'Medicamento.categoria must contain 1 to 80 characters');
END;

CREATE TRIGGER IF NOT EXISTS "Medicamento_categoria_check_update"
BEFORE UPDATE OF "categoria" ON "Medicamento"
WHEN length(trim(NEW."categoria")) = 0 OR length(NEW."categoria") > 80
BEGIN
  SELECT RAISE(ABORT, 'Medicamento.categoria must contain 1 to 80 characters');
END;

CREATE TRIGGER IF NOT EXISTS "Pago_metodo_check_insert"
BEFORE INSERT ON "Pago"
WHEN NEW."metodo" NOT IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA')
BEGIN
  SELECT RAISE(ABORT, 'Pago.metodo is invalid');
END;

CREATE TRIGGER IF NOT EXISTS "Pago_metodo_check_update"
BEFORE UPDATE OF "metodo" ON "Pago"
WHEN NEW."metodo" NOT IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA')
BEGIN
  SELECT RAISE(ABORT, 'Pago.metodo is invalid');
END;
