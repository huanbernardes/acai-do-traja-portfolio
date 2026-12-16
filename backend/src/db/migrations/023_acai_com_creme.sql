-- Produto separado para a montagem com creme incluído no preço.
ALTER TABLE produtos DROP CONSTRAINT IF EXISTS produtos_tipo_check;
ALTER TABLE produtos ADD CONSTRAINT produtos_tipo_check
  CHECK (tipo IN ('ACAI_TIGELA', 'ACAI_COM_CREME', 'MELHORADO'));

INSERT INTO produtos (nome, tipo)
SELECT 'Cremes', 'ACAI_COM_CREME'
WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE tipo = 'ACAI_COM_CREME');

INSERT INTO tamanhos (produto_id, nome, volume_ml, preco)
SELECT p.id, v.nome, NULL, v.preco
FROM produtos p
CROSS JOIN (VALUES
  ('PP', 16.00),
  ('P',  18.00),
  ('M',  21.00),
  ('G',  26.00),
  ('GG', 32.00)
) AS v(nome, preco)
WHERE p.tipo = 'ACAI_COM_CREME'
  AND NOT EXISTS (
    SELECT 1 FROM tamanhos t
    WHERE t.produto_id = p.id AND lower(btrim(t.nome)) = lower(v.nome)
  );

INSERT INTO regras_tamanho (tamanho_id, max_frutas, max_caldas, max_acompanhamentos)
SELECT t.id, v.max_frutas, v.max_caldas, v.max_acompanhamentos
FROM tamanhos t
JOIN produtos p ON p.id = t.produto_id AND p.tipo = 'ACAI_COM_CREME'
JOIN (VALUES
  ('PP', 1, 1, 4),
  ('P',  2, 1, 5),
  ('M',  2, 1, 7),
  ('G',  3, 2, 10),
  ('GG', 4, 3, 13)
) AS v(nome, max_frutas, max_caldas, max_acompanhamentos)
  ON lower(v.nome) = lower(btrim(t.nome))
ON CONFLICT (tamanho_id) DO UPDATE SET
  max_frutas = EXCLUDED.max_frutas,
  max_caldas = EXCLUDED.max_caldas,
  max_acompanhamentos = EXCLUDED.max_acompanhamentos;

-- Estes sabores deixam de ser composição incluída e passam a adicionais premium.
UPDATE opcoes_catalogo
SET tipo = 'ADICIONAL',
    categoria_id = (SELECT id FROM categorias WHERE lower(btrim(nome)) = 'adicionais' ORDER BY id LIMIT 1),
    preco_adicional = 3.00
WHERE tipo = 'CREME'
  AND lower(btrim(nome)) IN (
    'creme de avelã',
    'creme de ninho',
    'creme de morango',
    'creme de ovomaltine crocante'
  );

INSERT INTO opcoes_catalogo (categoria_id, tipo, nome, preco_adicional)
SELECT c.id, 'ADICIONAL', 'Nutella', 5.00
FROM categorias c
WHERE lower(btrim(c.nome)) = 'adicionais'
  AND NOT EXISTS (
    SELECT 1 FROM opcoes_catalogo
    WHERE tipo = 'ADICIONAL' AND lower(btrim(nome)) = 'nutella'
  )
ORDER BY c.id
LIMIT 1;
