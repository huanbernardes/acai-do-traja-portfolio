-- Valor para troco quando o pagamento é em dinheiro. NULL quando o cliente não
-- precisa de troco ou escolheu outra forma de pagamento; nunca inventamos um
-- valor para pedidos antigos, que ficam NULL.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS troco_para DECIMAL(10,2);
