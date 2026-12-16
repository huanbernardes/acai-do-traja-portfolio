-- Pino opcional enviado pelo cliente. O endereço textual continua obrigatório
-- no delivery porque número, complemento e referência não vêm do GPS.
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS latitude DECIMAL(9,6),
  ADD COLUMN IF NOT EXISTS longitude DECIMAL(9,6);

ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_localizacao_completa_check;
ALTER TABLE pedidos ADD CONSTRAINT pedidos_localizacao_completa_check CHECK (
  (latitude IS NULL AND longitude IS NULL)
  OR
  (latitude IS NOT NULL AND longitude IS NOT NULL
   AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
);
