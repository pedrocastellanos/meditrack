ALTER TABLE "Medicamento" ADD COLUMN "nombreNormalizado" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Medicamento" ADD COLUMN "presentacionNormalizada" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Medicamento" ADD COLUMN "laboratorioNormalizado" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Medicamento" ADD COLUMN "archivadoEn" DATETIME;

UPDATE "Medicamento"
SET "nombreNormalizado" = lower(trim("nombre")),
    "presentacionNormalizada" = lower(trim("presentacion")),
    "laboratorioNormalizado" = lower(trim("laboratorio"));

DROP INDEX IF EXISTS "Medicamento_nombre_key";
CREATE UNIQUE INDEX "Medicamento_nombreNormalizado_presentacion_laboratorio_key"
ON "Medicamento"("nombreNormalizado", "presentacionNormalizada", "laboratorioNormalizado");

CREATE TABLE "new_Movimiento" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "medicamentoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "observacion" TEXT,
    "fecha" TEXT NOT NULL,
    "stockResultante" INTEGER NOT NULL,
    "usuarioId" TEXT,
    "sucursalId" TEXT,
    "loteId" TEXT,
    CONSTRAINT "Movimiento_medicamentoId_fkey"
      FOREIGN KEY ("medicamentoId") REFERENCES "Medicamento" ("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "new_Movimiento" (
  "id", "medicamentoId", "tipo", "cantidad", "motivo", "observacion",
  "fecha", "stockResultante", "usuarioId", "sucursalId", "loteId"
)
SELECT
  "id", "medicamentoId", "tipo", "cantidad", "motivo", "observacion",
  "fecha", "stockResultante", "usuarioId", "sucursalId", "loteId"
FROM "Movimiento";

DROP TABLE "Movimiento";
ALTER TABLE "new_Movimiento" RENAME TO "Movimiento";
CREATE INDEX "Movimiento_medicamentoId_fecha_idx" ON "Movimiento"("medicamentoId", "fecha");
