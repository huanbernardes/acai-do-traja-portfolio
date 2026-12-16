-- Permite abrir ou fechar a loja pelo painel sem remover o horário automático.
CREATE TABLE IF NOT EXISTS configuracoes_loja (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  modo_funcionamento VARCHAR(20) NOT NULL DEFAULT 'AUTOMATICO'
    CHECK (modo_funcionamento IN ('AUTOMATICO', 'ABERTA', 'FECHADA')),
  atualizado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO configuracoes_loja (id, modo_funcionamento)
VALUES (1, 'AUTOMATICO')
ON CONFLICT (id) DO NOTHING;
