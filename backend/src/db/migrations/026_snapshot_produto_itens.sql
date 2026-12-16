-- TASK-PROD-050 / TASK-PED-008
-- O item do pedido deve continuar legível mesmo se o produto ou tamanho for
-- renomeado, desativado ou removido depois da venda.
ALTER TABLE itens_pedido
  ADD COLUMN IF NOT EXISTS produto_nome_snapshot VARCHAR(120),
  ADD COLUMN IF NOT EXISTS produto_tipo_snapshot VARCHAR(30);

-- Recupera o produto dos itens históricos que ainda mantêm a referência ao
-- tamanho. A migration é segura para bases em que parte desse legado já foi
-- preenchida manualmente.
UPDATE itens_pedido item
SET
  produto_nome_snapshot = COALESCE(item.produto_nome_snapshot, produto.nome),
  produto_tipo_snapshot = COALESCE(item.produto_tipo_snapshot, produto.tipo)
FROM tamanhos tamanho
JOIN produtos produto ON produto.id = tamanho.produto_id
WHERE item.tamanho_id = tamanho.id
  AND (
    item.produto_nome_snapshot IS NULL
    OR item.produto_tipo_snapshot IS NULL
  );

-- Referências antigas podem já ter sido anuladas por ON DELETE SET NULL. Elas
-- recebem um marcador histórico explícito em vez de impedir a migration.
UPDATE itens_pedido
SET
  produto_nome_snapshot = COALESCE(produto_nome_snapshot, 'Produto'),
  produto_tipo_snapshot = COALESCE(produto_tipo_snapshot, 'DESCONHECIDO')
WHERE produto_nome_snapshot IS NULL OR produto_tipo_snapshot IS NULL;

ALTER TABLE itens_pedido
  ALTER COLUMN produto_nome_snapshot SET NOT NULL,
  ALTER COLUMN produto_tipo_snapshot SET NOT NULL;

ALTER TABLE itens_pedido
  DROP CONSTRAINT IF EXISTS itens_pedido_produto_snapshot_preenchido;

ALTER TABLE itens_pedido
  ADD CONSTRAINT itens_pedido_produto_snapshot_preenchido CHECK (
    btrim(produto_nome_snapshot) <> ''
    AND btrim(produto_tipo_snapshot) <> ''
  );
