-- Cardápio informado diretamente pelo Açaí do Traja (frutas e
-- acompanhamentos da tigela). Caldas não são repetidas aqui: as 3
-- opções (Leite condensado, Morango, Chocolate) já foram semeadas em
-- 012_seeds_produtos.sql e são compartilhadas entre tigela e Melhorado.

BEGIN;

-- Frutas
INSERT INTO opcoes_catalogo (categoria_id, tipo, nome, preco_adicional)
SELECT c.id, 'FRUTA', v.nome, NULL
FROM categorias c, (VALUES
  ('Banana'),
  ('Morango'),
  ('Abacaxi'),
  ('Manga'),
  ('Uva'),
  ('Kiwi')
) AS v(nome)
WHERE c.nome = 'Frutas';

-- Acompanhamentos
INSERT INTO opcoes_catalogo (categoria_id, tipo, nome, preco_adicional)
SELECT c.id, 'ACOMPANHAMENTO', v.nome, NULL
FROM categorias c, (VALUES
  ('Leite em pó'),
  ('Farinha de amendoim'),
  ('Paçoca'),
  ('M&M'),
  ('Granulado'),
  ('Sucrilhos'),
  ('Nescau cereal'),
  ('Chocoball'),
  ('Canudo'),
  ('Jujuba'),
  ('Marshmallow'),
  ('Bis'),
  ('Granola')
) AS v(nome)
WHERE c.nome = 'Acompanhamentos';

COMMIT;
