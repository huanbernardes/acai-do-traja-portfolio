-- Registra de forma inequívoca se o Açaí com creme é meio a meio ou creme completo.
ALTER TABLE itens_pedido
  ADD COLUMN IF NOT EXISTS modo_creme VARCHAR(30);

ALTER TABLE itens_pedido
  DROP CONSTRAINT IF EXISTS itens_pedido_modo_creme_check;

ALTER TABLE itens_pedido
  ADD CONSTRAINT itens_pedido_modo_creme_check
  CHECK (modo_creme IS NULL OR modo_creme IN ('MEIO_A_MEIO', 'CREME_COMPLETO'));
