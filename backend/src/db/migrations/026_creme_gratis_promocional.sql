-- Permite que o proprietário ofereça cremes a custo zero por tempo limitado.
ALTER TABLE opcoes_catalogo
  DROP CONSTRAINT IF EXISTS chk_preco_adicional_por_tipo;

ALTER TABLE opcoes_catalogo
  ADD CONSTRAINT chk_preco_adicional_por_tipo CHECK (
    (tipo IN ('FRUTA', 'CALDA', 'ACOMPANHAMENTO') AND preco_adicional IS NULL)
    OR (tipo = 'CREME' AND preco_adicional IS NOT NULL AND preco_adicional >= 0)
    OR (tipo = 'ADICIONAL' AND preco_adicional IS NOT NULL AND preco_adicional > 0)
  );
