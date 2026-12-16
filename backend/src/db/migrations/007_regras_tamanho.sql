-- specs/produtos/design.md §9
CREATE TABLE IF NOT EXISTS regras_tamanho (
  id SERIAL PRIMARY KEY,
  tamanho_id INTEGER NOT NULL UNIQUE REFERENCES tamanhos(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  max_frutas INTEGER NOT NULL CHECK (max_frutas >= 0),
  max_caldas INTEGER NOT NULL CHECK (max_caldas >= 0),
  max_acompanhamentos INTEGER NOT NULL CHECK (max_acompanhamentos >= 0),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE TRIGGER trg_regras_tamanho_atualizado_em
  BEFORE UPDATE ON regras_tamanho
  FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();