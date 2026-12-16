-- specs/produtos/design.md §6
CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(60) NOT NULL,
  icone VARCHAR(8),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE TRIGGER trg_categorias_atualizado_em
  BEFORE UPDATE ON categorias
  FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();