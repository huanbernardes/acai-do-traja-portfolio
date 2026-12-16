-- specs/produtos/design.md §5, §21
-- volume_ml é NULL para tamanhos da tigela (PP/P/M/G/GG não têm volume
-- comercial definido), e preenchido para o Melhorado (300ml/500ml).
CREATE TABLE IF NOT EXISTS tamanhos (
  id SERIAL PRIMARY KEY,
  produto_id INTEGER NOT NULL REFERENCES produtos(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  nome VARCHAR(30) NOT NULL,
  volume_ml INTEGER,
  preco DECIMAL(10,2) NOT NULL CHECK (preco > 0),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bancos iniciados antes da modelagem por produto podem já possuir a
-- tabela tamanhos. CREATE TABLE IF NOT EXISTS não altera tabelas legadas;
-- adicionamos a relação de forma não destrutiva para que a migration possa
-- prosseguir sem perder os tamanhos existentes. Os registros antigos ficam
-- com produto_id NULL até serem associados ao produto correto no catálogo.
ALTER TABLE tamanhos
  ADD COLUMN IF NOT EXISTS produto_id INTEGER REFERENCES produtos(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS idx_tamanhos_produto ON tamanhos(produto_id);

CREATE OR REPLACE TRIGGER trg_tamanhos_atualizado_em
  BEFORE UPDATE ON tamanhos
  FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();
