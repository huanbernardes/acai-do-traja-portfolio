-- Data migration: prepara usuarios legados para as constraints da migration
-- 028. A aplicacao sempre tratou e-mail sem diferenciar caixa; por isso contas
-- que variam apenas em caixa/espacos representam a mesma identidade.
--
-- A conta canonica prioriza: hash existente, conta ativa, administrador e o
-- menor id. Referencias historicas sao transferidas antes da duplicata sair.
-- Esta consolidacao e o preenchimento do marcador de hash sao forward-only;
-- para desfazer, restaure o backup anterior a migration.

WITH classificados AS (
  SELECT
    id AS origem_id,
    FIRST_VALUE(id) OVER (
      PARTITION BY LOWER(BTRIM(email))
      ORDER BY
        CASE WHEN NULLIF(BTRIM(senha_hash), '') IS NOT NULL THEN 0 ELSE 1 END,
        CASE WHEN ativo THEN 0 ELSE 1 END,
        CASE WHEN role = 'administrador' THEN 0 ELSE 1 END,
        id
    ) AS destino_id
  FROM usuarios
)
UPDATE pedidos p
SET usuario_id = c.destino_id
FROM classificados c
WHERE p.usuario_id = c.origem_id
  AND c.origem_id <> c.destino_id;

WITH classificados AS (
  SELECT
    id AS origem_id,
    FIRST_VALUE(id) OVER (
      PARTITION BY LOWER(BTRIM(email))
      ORDER BY
        CASE WHEN NULLIF(BTRIM(senha_hash), '') IS NOT NULL THEN 0 ELSE 1 END,
        CASE WHEN ativo THEN 0 ELSE 1 END,
        CASE WHEN role = 'administrador' THEN 0 ELSE 1 END,
        id
    ) AS destino_id
  FROM usuarios
)
UPDATE logs_auditoria l
SET usuario_id = c.destino_id
FROM classificados c
WHERE l.usuario_id = c.origem_id
  AND c.origem_id <> c.destino_id;

WITH classificados AS (
  SELECT
    id AS origem_id,
    FIRST_VALUE(id) OVER (
      PARTITION BY LOWER(BTRIM(email))
      ORDER BY
        CASE WHEN NULLIF(BTRIM(senha_hash), '') IS NOT NULL THEN 0 ELSE 1 END,
        CASE WHEN ativo THEN 0 ELSE 1 END,
        CASE WHEN role = 'administrador' THEN 0 ELSE 1 END,
        id
    ) AS destino_id
  FROM usuarios
)
DELETE FROM usuarios u
USING classificados c
WHERE u.id = c.origem_id
  AND c.origem_id <> c.destino_id;

UPDATE usuarios
SET email = LOWER(BTRIM(email));

UPDATE usuarios
SET senha_hash = '!CONTA_LEGADA_SEM_CREDENCIAL!',
    ativo = FALSE
WHERE senha_hash IS NULL OR BTRIM(senha_hash) = '';
