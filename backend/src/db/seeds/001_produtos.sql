-- Seeds previstos em specs/produtos/tasks.md (TASK-PROD-008 a 015) e
-- nos valores definitivos do contexto de continuidade do projeto.
--
-- IMPORTANTE: frutas, caldas da tigela e acompanhamentos NÃO são
-- semeados aqui. As specs de produtos definem apenas os LIMITES desses
-- grupos (regras_tamanho), não os itens individuais do cardápio (quais
-- frutas, quais acompanhamentos existem). Só as caldas do Melhorado têm
-- nome definido na spec. Adicione os demais itens quando a lista
-- definitiva do cardápio estiver fechada.

BEGIN;

-- Produtos
INSERT INTO produtos (nome, tipo) VALUES
  ('Açaí na tigela', 'ACAI_TIGELA'),
  ('Melhorado', 'MELHORADO');

-- Tamanhos da tigela (volume_ml NULL: tigela não usa volume comercial)
INSERT INTO tamanhos (produto_id, nome, volume_ml, preco)
SELECT p.id, v.nome, NULL, v.preco
FROM produtos p, (VALUES
  ('PP', 14.00),
  ('P',  16.00),
  ('M',  19.00),
  ('G',  24.00),
  ('GG', 30.00)
) AS v(nome, preco)
WHERE p.tipo = 'ACAI_TIGELA';

-- Tamanhos do Melhorado
INSERT INTO tamanhos (produto_id, nome, volume_ml, preco)
SELECT p.id, v.nome, v.volume_ml, v.preco
FROM produtos p, (VALUES
  ('300ml', 300, 15.00),
  ('500ml', 500, 20.00)
) AS v(nome, volume_ml, preco)
WHERE p.tipo = 'MELHORADO';

-- Regras de montagem da tigela
INSERT INTO regras_tamanho (tamanho_id, max_frutas, max_caldas, max_acompanhamentos)
SELECT t.id, v.max_frutas, v.max_caldas, v.max_acompanhamentos
FROM tamanhos t
JOIN produtos p ON p.id = t.produto_id AND p.tipo = 'ACAI_TIGELA'
JOIN (VALUES
  ('PP', 1, 1, 4),
  ('P',  2, 1, 5),
  ('M',  2, 1, 7),
  ('G',  3, 2, 10),
  ('GG', 4, 3, 13)
) AS v(nome, max_frutas, max_caldas, max_acompanhamentos) ON v.nome = t.nome;

-- Regras de montagem do Melhorado (sem fruta, sem acompanhamento, 1 calda)
INSERT INTO regras_tamanho (tamanho_id, max_frutas, max_caldas, max_acompanhamentos)
SELECT t.id, 0, 1, 0
FROM tamanhos t
JOIN produtos p ON p.id = t.produto_id AND p.tipo = 'MELHORADO';

-- Categorias
INSERT INTO categorias (nome) VALUES
  ('Frutas'),
  ('Caldas'),
  ('Acompanhamentos'),
  ('Cremes'),
  ('Adicionais');

-- Caldas do Melhorado (únicas caldas com nome definido na spec)
INSERT INTO opcoes_catalogo (categoria_id, tipo, nome, preco_adicional)
SELECT c.id, 'CALDA', v.nome, NULL
FROM categorias c, (VALUES
  ('Leite condensado'),
  ('Morango'),
  ('Chocolate')
) AS v(nome)
WHERE c.nome = 'Caldas';

-- Cremes de R$2
INSERT INTO opcoes_catalogo (categoria_id, tipo, nome, preco_adicional)
SELECT c.id, 'CREME', v.nome, 2.00
FROM categorias c, (VALUES
  ('Cupuaçu'),
  ('Ninho com Nutella'),
  ('Ninho'),
  ('Chocomenta'),
  ('Paçoca'),
  ('Delícia de abacaxi'),
  ('Ovomaltine')
) AS v(nome)
WHERE c.nome = 'Cremes';

-- Adicionais premium de R$3 (não entram entre os sabores incluídos)
INSERT INTO opcoes_catalogo (categoria_id, tipo, nome, preco_adicional)
SELECT c.id, 'ADICIONAL', v.nome, 3.00
FROM categorias c, (VALUES
  ('Creme de morango'),
  ('Creme de ninho'),
  ('Creme de avelã'),
  ('Creme de Ovomaltine crocante')
) AS v(nome)
WHERE c.nome = 'Adicionais';

-- Adicionais pagos
INSERT INTO opcoes_catalogo (categoria_id, tipo, nome, preco_adicional)
SELECT c.id, 'ADICIONAL', v.nome, v.preco
FROM categorias c, (VALUES
  ('KitKat', 2.00),
  ('Ovomaltine em pó', 2.00),
  ('Oreo', 3.00),
  ('Gotas de chocolate', 2.00),
  ('Nutella', 5.00)
) AS v(nome, preco)
WHERE c.nome = 'Adicionais';

COMMIT;
