-- specs/pedidos/design.md + specs/produtos/design.md §20
-- Generaliza a antiga PEDIDO_ACOMPANHAMENTOS para cobrir os 5 tipos de
-- OPCOES_CATALOGO (frutas, caldas, acompanhamentos, cremes, adicionais),
-- exigido pelo design.md de produtos v5.0 (mais recente que o de pedidos).
CREATE TABLE IF NOT EXISTS pedido_opcoes (
  id SERIAL PRIMARY KEY,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  opcao_id INTEGER REFERENCES opcoes_catalogo(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  tipo VARCHAR(30) NOT NULL
    CHECK (tipo IN ('FRUTA', 'CALDA', 'ACOMPANHAMENTO', 'CREME', 'ADICIONAL')),
  nome_snapshot VARCHAR(120) NOT NULL,
  preco_snapshot DECIMAL(10,2) NOT NULL DEFAULT 0,
  quantidade INTEGER NOT NULL DEFAULT 1 CHECK (quantidade > 0)
);

CREATE INDEX IF NOT EXISTS idx_pedido_opcoes_pedido ON pedido_opcoes(pedido_id);
CREATE INDEX IF NOT EXISTS idx_pedido_opcoes_tipo ON pedido_opcoes(tipo);