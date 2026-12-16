-- Vincula as fotos já publicadas aos tamanhos correspondentes do Traja.
-- O tamanho P permanece sem foto até o proprietário fornecer a imagem correta.
UPDATE tamanhos t
SET imagem_url = CASE UPPER(TRIM(t.nome))
  WHEN 'PP' THEN '/images/produtos/traja-na-tigela-pp.webp'
  WHEN 'M'  THEN '/images/produtos/traja-na-tigela-m.webp'
  WHEN 'G'  THEN '/images/produtos/traja-na-tigela-g.webp'
  WHEN 'GG' THEN '/images/produtos/traja-na-tigela-gg.webp'
END
FROM produtos p
WHERE p.id = t.produto_id
  AND p.tipo = 'ACAI_TIGELA'
  AND UPPER(TRIM(t.nome)) IN ('PP', 'M', 'G', 'GG');
