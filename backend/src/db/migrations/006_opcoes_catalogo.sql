-- specs/produtos/design.md §7, §8, §21
-- Substitui a antiga tabela `acompanhamentos`. Centraliza FRUTA, CALDA,
-- ACOMPANHAMENTO, CREME e ADICIONAL em uma única tabela, como definido
-- na seção 3 ("Não serão criadas tabelas separadas para cada tipo").
CREATE TABLE IF NOT EXISTS opcoes_catalogo (
  id SERIAL PRIMARY KEY,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  tipo VARCHAR(30) NOT NULL
    CHECK (tipo IN ('FRUTA', 'CALDA', 'ACOMPANHAMENTO', 'CREME', 'ADICIONAL')),
  nome VARCHAR(80) NOT NULL,
  descricao VARCHAR(160),
  preco_adicional DECIMAL(10,2),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_preco_adicional_por_tipo CHECK (
    (tipo IN ('FRUTA', 'CALDA', 'ACOMPANHAMENTO') AND preco_adicional IS NULL)
    OR (tipo IN ('CREME', 'ADICIONAL') AND preco_adicional IS NOT NULL AND preco_adicional > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_opcoes_catalogo_categoria ON opcoes_catalogo(categoria_id);
CREATE INDEX IF NOT EXISTS idx_opcoes_catalogo_tipo ON opcoes_catalogo(tipo);

CREATE OR REPLACE TRIGGER trg_opcoes_catalogo_atualizado_em
  BEFORE UPDATE ON opcoes_catalogo
  FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();