-- specs/pedidos/design.md
-- Status usa EM_PREPARO (com underscore), forma canônica do design.md;
-- o requirements.md do mesmo módulo escreve "EM PREPARO" com espaço no
-- texto corrido, inconsistência entre os dois documentos que vale
-- corrigir no requirements.md.
CREATE TABLE IF NOT EXISTS pedidos (
  id SERIAL PRIMARY KEY,
  numero VARCHAR(20) NOT NULL UNIQUE,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  cliente_id INTEGER REFERENCES clientes(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  status TEXT NOT NULL DEFAULT 'RECEBIDO'
    CHECK (status IN ('RECEBIDO', 'EM_PREPARO', 'PRONTO', 'ENTREGUE', 'CANCELADO')),
  valor_total DECIMAL(10,2) NOT NULL,
  idempotency_key VARCHAR(64) NOT NULL UNIQUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pedidos_status ON pedidos(status);
CREATE INDEX IF NOT EXISTS idx_pedidos_criado_em ON pedidos(criado_em);

CREATE OR REPLACE TRIGGER trg_pedidos_atualizado_em
  BEFORE UPDATE ON pedidos
  FOR EACH ROW EXECUTE FUNCTION set_atualizado_em();