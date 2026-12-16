CREATE TABLE IF NOT EXISTS promocoes (
  id BIGSERIAL PRIMARY KEY,
  chave VARCHAR(80) NOT NULL UNIQUE,
  tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('COMBO', 'CUPOM')),
  titulo VARCHAR(100) NOT NULL,
  descricao VARCHAR(250),
  imagem_url VARCHAR(500),
  codigo VARCHAR(30),
  tamanho_id BIGINT REFERENCES tamanhos(id),
  quantidade_combo INTEGER,
  preco_promocional DECIMAL(10,2),
  desconto_tipo VARCHAR(12) CHECK (desconto_tipo IN ('PERCENTUAL', 'VALOR_FIXO')),
  desconto_valor DECIMAL(10,2),
  desconto_maximo DECIMAL(10,2),
  pedido_minimo DECIMAL(10,2) NOT NULL DEFAULT 0,
  limite_usos INTEGER,
  usos INTEGER NOT NULL DEFAULT 0,
  max_aplicacoes_pedido INTEGER NOT NULL DEFAULT 1,
  exibir_inicio BOOLEAN NOT NULL DEFAULT TRUE,
  inicio_em TIMESTAMPTZ,
  fim_em TIMESTAMPTZ,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (pedido_minimo >= 0),
  CHECK (limite_usos IS NULL OR limite_usos > 0),
  CHECK (usos >= 0),
  CHECK (max_aplicacoes_pedido BETWEEN 1 AND 20),
  CHECK (inicio_em IS NULL OR fim_em IS NULL OR inicio_em < fim_em),
  CHECK (
    (tipo = 'COMBO' AND codigo IS NULL AND tamanho_id IS NOT NULL
      AND quantidade_combo BETWEEN 2 AND 20 AND preco_promocional > 0
      AND desconto_tipo IS NULL AND desconto_valor IS NULL)
    OR
    (tipo = 'CUPOM' AND codigo IS NOT NULL AND tamanho_id IS NULL
      AND quantidade_combo IS NULL AND preco_promocional IS NULL
      AND desconto_tipo IS NOT NULL AND desconto_valor > 0)
  ),
  CHECK (desconto_tipo <> 'PERCENTUAL' OR desconto_valor <= 100),
  CHECK (desconto_maximo IS NULL OR desconto_maximo > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS promocoes_codigo_unico
  ON promocoes (lower(codigo)) WHERE codigo IS NOT NULL;

ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS desconto DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS promocao_id BIGINT REFERENCES promocoes(id),
  ADD COLUMN IF NOT EXISTS promocao_titulo_snapshot VARCHAR(100),
  ADD COLUMN IF NOT EXISTS cupom_codigo_snapshot VARCHAR(30);

UPDATE pedidos
SET subtotal = GREATEST(0, valor_total - COALESCE(taxa_pagamento, 0) + desconto)
WHERE subtotal = 0 AND valor_total > 0;

ALTER TABLE pedidos
  DROP CONSTRAINT IF EXISTS pedidos_subtotal_nao_negativo,
  DROP CONSTRAINT IF EXISTS pedidos_desconto_nao_negativo;
ALTER TABLE pedidos
  ADD CONSTRAINT pedidos_subtotal_nao_negativo CHECK (subtotal >= 0),
  ADD CONSTRAINT pedidos_desconto_nao_negativo CHECK (desconto >= 0 AND desconto <= subtotal);

CREATE TABLE IF NOT EXISTS promocao_utilizacoes (
  id BIGSERIAL PRIMARY KEY,
  promocao_id BIGINT NOT NULL REFERENCES promocoes(id),
  pedido_id BIGINT NOT NULL UNIQUE REFERENCES pedidos(id),
  titulo_snapshot VARCHAR(100) NOT NULL,
  codigo_snapshot VARCHAR(30),
  desconto_snapshot DECIMAL(10,2) NOT NULL CHECK (desconto_snapshot >= 0),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO promocoes (
  chave, tipo, titulo, descricao, tamanho_id, quantidade_combo,
  preco_promocional, max_aplicacoes_pedido, exibir_inicio, ativo
)
SELECT
  'combo-traja-p-2-por-30', 'COMBO', '2 Traja na Tigela P por R$ 30',
  'Monte os dois açaís separadamente. Adicionais pagos são cobrados à parte.',
  t.id, 2, 30.00, 1, TRUE, TRUE
FROM tamanhos t
JOIN produtos p ON p.id = t.produto_id
WHERE p.tipo = 'ACAI_TIGELA' AND lower(trim(t.nome)) = 'p'
ORDER BY t.id
LIMIT 1
ON CONFLICT (chave) DO NOTHING;
