-- Use real DATETIME-affinity columns: the original String columns are TEXT,
-- and Prisma's SQLite DateTime codec cannot safely round-trip values through them.
ALTER TABLE "Medicamento" ADD COLUMN "fechaRegistroDateTime" DATETIME;
UPDATE "Medicamento"
SET "fechaRegistroDateTime" = strftime('%Y-%m-%dT%H:%M:%fZ', "fechaRegistro");

ALTER TABLE "Movimiento" ADD COLUMN "fechaDateTime" DATETIME;
UPDATE "Movimiento"
SET "fechaDateTime" = strftime('%Y-%m-%dT%H:%M:%fZ', "fecha");

CREATE TRIGGER IF NOT EXISTS "Medicamento_fechaRegistro_required_insert"
BEFORE INSERT ON "Medicamento"
WHEN NEW."fechaRegistroDateTime" IS NULL
BEGIN
  SELECT RAISE(ABORT, 'Medicamento.fechaRegistro is required');
END;

CREATE TRIGGER IF NOT EXISTS "Movimiento_fecha_required_insert"
BEFORE INSERT ON "Movimiento"
WHEN NEW."fechaDateTime" IS NULL
BEGIN
  SELECT RAISE(ABORT, 'Movimiento.fecha is required');
END;
