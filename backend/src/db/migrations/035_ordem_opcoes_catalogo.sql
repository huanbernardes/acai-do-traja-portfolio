-- Permite que a loja controle a ordem de exibição das opções de montagem.
ALTER TABLE opcoes_catalogo
  ADD COLUMN IF NOT EXISTS ordem INTEGER NOT NULL DEFAULT 0;

ALTER TABLE opcoes_catalogo
  DROP CONSTRAINT IF EXISTS opcoes_catalogo_ordem_nao_negativa;

ALTER TABLE opcoes_catalogo
  ADD CONSTRAINT opcoes_catalogo_ordem_nao_negativa CHECK (ordem >= 0);
