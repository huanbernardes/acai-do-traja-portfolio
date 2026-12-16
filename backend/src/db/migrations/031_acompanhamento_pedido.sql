-- Acompanhamento do pedido pelo cliente.
--
-- codigo_acompanhamento: identificador aleatório e não sequencial que vai na URL
-- pública (/pedido/<codigo>). O número PED-0035 é sequencial e adivinhável, então
-- não serve como chave de consulta pública.
-- *_em: momento em que o pedido entrou em cada etapa, para a linha do tempo.
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS codigo_acompanhamento UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS em_preparo_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pronto_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelado_em TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pedidos_codigo_acompanhamento
  ON pedidos(codigo_acompanhamento);

-- Pedidos antigos: recupera os horários pela auditoria, quando existirem.
UPDATE pedidos p
SET em_preparo_em = COALESCE(p.em_preparo_em, l.criado_em)
FROM (
  SELECT entidade_id, MIN(criado_em) AS criado_em
  FROM logs_auditoria
  WHERE entidade = 'pedidos' AND dados_depois->>'status' = 'EM_PREPARO'
  GROUP BY entidade_id
) l
WHERE l.entidade_id = p.id AND p.em_preparo_em IS NULL;

UPDATE pedidos p
SET pronto_em = COALESCE(p.pronto_em, l.criado_em)
FROM (
  SELECT entidade_id, MIN(criado_em) AS criado_em
  FROM logs_auditoria
  WHERE entidade = 'pedidos' AND dados_depois->>'status' = 'PRONTO'
  GROUP BY entidade_id
) l
WHERE l.entidade_id = p.id AND p.pronto_em IS NULL;

UPDATE pedidos p
SET cancelado_em = COALESCE(p.cancelado_em, l.criado_em)
FROM (
  SELECT entidade_id, MAX(criado_em) AS criado_em
  FROM logs_auditoria
  WHERE entidade = 'pedidos' AND dados_depois->>'status' = 'CANCELADO'
  GROUP BY entidade_id
) l
WHERE l.entidade_id = p.id AND p.cancelado_em IS NULL AND p.status = 'CANCELADO';

-- O produto de sabor único passa a se chamar "Cremes (Sorvete)" na vitrine.
UPDATE produtos
SET nome = 'Cremes (Sorvete)'
WHERE tipo = 'ACAI_COM_CREME'
  AND nome <> 'Cremes (Sorvete)';
