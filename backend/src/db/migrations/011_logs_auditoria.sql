-- specs/seguranca/design.md
-- entidade_id é NULL porque eventos como LOGIN_FALHA não têm uma
-- entidade concreta para referenciar (ex.: e-mail que nem existe).
CREATE TABLE IF NOT EXISTS logs_auditoria (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  acao VARCHAR(40) NOT NULL,
  entidade VARCHAR(40) NOT NULL,
  entidade_id INTEGER,
  dados_antes JSONB,
  dados_depois JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_logs_auditoria_entidade ON logs_auditoria(entidade, entidade_id);
CREATE INDEX IF NOT EXISTS idx_logs_auditoria_criado_em ON logs_auditoria(criado_em);