-- Consolida categorias e opções repetidas sem quebrar pedidos antigos.
-- As comparações ignoram espaços nas pontas e diferenças entre maiúsculas/minúsculas.

WITH grupos AS (
  SELECT lower(btrim(nome)) AS chave, MIN(id) AS id_mantido
  FROM categorias
  GROUP BY lower(btrim(nome))
)
UPDATE opcoes_catalogo o
SET categoria_id = g.id_mantido
FROM categorias c
JOIN grupos g ON g.chave = lower(btrim(c.nome))
WHERE o.categoria_id = c.id AND c.id <> g.id_mantido;

WITH grupos AS (
  SELECT lower(btrim(nome)) AS chave, MIN(id) AS id_mantido
  FROM categorias
  GROUP BY lower(btrim(nome))
)
DELETE FROM categorias c
USING grupos g
WHERE lower(btrim(c.nome)) = g.chave AND c.id <> g.id_mantido;

-- Pedido_opcoes mantém snapshots, mas sua referência deve apontar para a opção canônica.
WITH grupos AS (
  SELECT tipo, lower(btrim(nome)) AS chave, MIN(id) AS id_mantido
  FROM opcoes_catalogo
  GROUP BY tipo, lower(btrim(nome))
)
UPDATE pedido_opcoes po
SET opcao_id = g.id_mantido
FROM opcoes_catalogo o
JOIN grupos g ON g.tipo = o.tipo AND g.chave = lower(btrim(o.nome))
WHERE po.opcao_id = o.id AND o.id <> g.id_mantido;

WITH grupos AS (
  SELECT tipo, lower(btrim(nome)) AS chave, MIN(id) AS id_mantido
  FROM opcoes_catalogo
  GROUP BY tipo, lower(btrim(nome))
)
DELETE FROM opcoes_catalogo o
USING grupos g
WHERE o.tipo = g.tipo
  AND lower(btrim(o.nome)) = g.chave
  AND o.id <> g.id_mantido;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categorias_nome_normalizado
  ON categorias (lower(btrim(nome)));

CREATE UNIQUE INDEX IF NOT EXISTS uq_opcoes_tipo_nome_normalizado
  ON opcoes_catalogo (tipo, lower(btrim(nome)));
