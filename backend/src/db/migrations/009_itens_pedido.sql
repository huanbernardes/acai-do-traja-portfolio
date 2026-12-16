-- specs/pedidos/design.md (tabela ITENS_PEDIDO)
-- FK para tamanho é referência, não fonte de verdade: o *_snapshot é o
-- que qualquer tela de histórico deve ler.
CREATE TABLE IF NOT EXISTS itens_pedido (
  id SERIAL PRIMARY KEY,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  tamanho_id INTEGER REFERENCES tamanhos(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  nome_snapshot VARCHAR(120) NOT NULL,
  volume_snapshot INTEGER,
  preco_snapshot DECIMAL(10,2) NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1 CHECK (quantidade > 0)
);

CREATE INDEX IF NOT EXISTS idx_itens_pedido_pedido ON itens_pedido(pedido_id);