-- Vincula a foto recebida posteriormente ao tamanho P do Traja na tigela.
UPDATE tamanhos t
SET imagem_url = '/images/produtos/traja-na-tigela-p.webp'
FROM produtos p
WHERE p.id = t.produto_id
  AND p.tipo = 'ACAI_TIGELA'
  AND UPPER(TRIM(t.nome)) = 'P';
