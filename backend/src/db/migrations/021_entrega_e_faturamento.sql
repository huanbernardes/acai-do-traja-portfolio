-- O faturamento é reconhecido quando o pedido é efetivamente entregue.
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS entregue_em TIMESTAMPTZ;

-- Preserva pedidos históricos que já estavam entregues antes desta migration.
UPDATE pedidos
SET entregue_em = atualizado_em
WHERE status = 'ENTREGUE'
  AND entregue_em IS NULL;

CREATE INDEX IF NOT EXISTS idx_pedidos_entregue_em
  ON pedidos (entregue_em)
  WHERE entregue_em IS NOT NULL;
