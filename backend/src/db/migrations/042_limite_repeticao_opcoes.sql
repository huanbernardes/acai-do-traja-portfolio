-- Cada opção pode definir quantas unidades iguais cabem em um item.
-- O padrão mantém o comportamento anterior; Bis começa limitado a uma unidade.
ALTER TABLE opcoes_catalogo
  ADD COLUMN IF NOT EXISTS max_por_item INTEGER NOT NULL DEFAULT 2;

ALTER TABLE opcoes_catalogo
  DROP CONSTRAINT IF EXISTS opcoes_catalogo_max_por_item_valido;

ALTER TABLE opcoes_catalogo
  ADD CONSTRAINT opcoes_catalogo_max_por_item_valido
  CHECK (max_por_item BETWEEN 1 AND 20);

UPDATE opcoes_catalogo
SET max_por_item = 1
WHERE tipo = 'ACOMPANHAMENTO' AND lower(trim(nome)) = 'bis';
