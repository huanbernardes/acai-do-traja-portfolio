-- Preserva os dados do cliente exibidos no momento da compra.
-- O cadastro identificado pelo telefone pode mudar em checkouts futuros,
-- mas o histórico do pedido não pode ser reescrito por essa atualização.
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS cliente_nome_snapshot VARCHAR(120),
  ADD COLUMN IF NOT EXISTS cliente_telefone_snapshot VARCHAR(30);

UPDATE pedidos p
SET
  cliente_nome_snapshot = COALESCE(p.cliente_nome_snapshot, c.nome),
  cliente_telefone_snapshot = COALESCE(p.cliente_telefone_snapshot, c.telefone)
FROM clientes c
WHERE c.id = p.cliente_id
  AND (p.cliente_nome_snapshot IS NULL OR p.cliente_telefone_snapshot IS NULL);

UPDATE pedidos
SET
  cliente_nome_snapshot = COALESCE(cliente_nome_snapshot, 'Cliente não informado'),
  cliente_telefone_snapshot = COALESCE(cliente_telefone_snapshot, 'Não informado');

ALTER TABLE pedidos
  ALTER COLUMN cliente_nome_snapshot SET NOT NULL,
  ALTER COLUMN cliente_telefone_snapshot SET NOT NULL;
