-- Pivot de autenticação: clientes compram sem conta; somente o backoffice
-- possui usuário autenticado. Pedidos online não têm usuário responsável no
-- momento da criação, portanto usuario_id precisa aceitar NULL.
ALTER TABLE clientes ADD COLUMN IF NOT EXISTS endereco TEXT;
ALTER TABLE clientes ADD COLUMN IF NOT EXISTS telefone_normalizado VARCHAR(30);

UPDATE clientes
SET telefone_normalizado = regexp_replace(telefone, '[^0-9]', '', 'g')
WHERE telefone_normalizado IS NULL;

ALTER TABLE clientes ALTER COLUMN telefone_normalizado SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_clientes_telefone_normalizado
  ON clientes(telefone_normalizado);

ALTER TABLE pedidos ALTER COLUMN usuario_id DROP NOT NULL;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS origem VARCHAR(20) NOT NULL DEFAULT 'BACKOFFICE'
  CHECK (origem IN ('CHECKOUT', 'BACKOFFICE'));
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS endereco_entrega TEXT;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS forma_pagamento VARCHAR(30);

-- Cada item do carrinho pode possuir opções próprias.
ALTER TABLE pedido_opcoes ADD COLUMN IF NOT EXISTS item_pedido_id INTEGER
  REFERENCES itens_pedido(id) ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS idx_pedido_opcoes_item ON pedido_opcoes(item_pedido_id);
