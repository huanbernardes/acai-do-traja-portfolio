-- Preenche extras também nas instalações novas, após os acompanhamentos.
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
