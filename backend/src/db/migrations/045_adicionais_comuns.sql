-- Extras pagos independentes das porções já incluídas no produto.
ALTER TABLE opcoes_catalogo DROP CONSTRAINT IF EXISTS opcoes_catalogo_tipo_check;
ALTER TABLE opcoes_catalogo ADD CONSTRAINT opcoes_catalogo_tipo_check
  CHECK (tipo IN ('FRUTA', 'CALDA', 'ACOMPANHAMENTO', 'CREME', 'ADICIONAL', 'ADICIONAL_COMUM'));
ALTER TABLE pedido_opcoes DROP CONSTRAINT IF EXISTS pedido_opcoes_tipo_check;
ALTER TABLE pedido_opcoes ADD CONSTRAINT pedido_opcoes_tipo_check
  CHECK (tipo IN ('FRUTA', 'CALDA', 'ACOMPANHAMENTO', 'CREME', 'ADICIONAL', 'ADICIONAL_COMUM'));
ALTER TABLE opcoes_catalogo DROP CONSTRAINT IF EXISTS chk_preco_adicional_por_tipo;
ALTER TABLE opcoes_catalogo ADD CONSTRAINT chk_preco_adicional_por_tipo CHECK (
  (tipo IN ('FRUTA', 'CALDA', 'ACOMPANHAMENTO') AND preco_adicional IS NULL)
  OR (tipo = 'CREME' AND preco_adicional IS NOT NULL AND preco_adicional >= 0)
  OR (tipo IN ('ADICIONAL', 'ADICIONAL_COMUM') AND preco_adicional IS NOT NULL AND preco_adicional > 0)
);
-- Não altera preço, disponibilidade nem limites das opções incluídas existentes.
INSERT INTO opcoes_catalogo(categoria_id, tipo, nome, preco_adicional, ativo, ordem, max_por_item)
SELECT origem.categoria_id, 'ADICIONAL_COMUM', origem.nome, 2.00, origem.ativo, origem.ordem, origem.max_por_item
FROM (
  SELECT DISTINCT ON (categoria_id, lower(btrim(nome))) *
  FROM opcoes_catalogo WHERE tipo IN ('FRUTA', 'ACOMPANHAMENTO')
  ORDER BY categoria_id, lower(btrim(nome)), id
) origem
WHERE NOT EXISTS (
  SELECT 1 FROM opcoes_catalogo extra
  WHERE extra.tipo = 'ADICIONAL_COMUM' AND extra.categoria_id = origem.categoria_id
    AND lower(btrim(extra.nome)) = lower(btrim(origem.nome))
);
