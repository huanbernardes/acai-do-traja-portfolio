-- Produtos simples iniciais. Cada sabor/bebida é um produto: assim o painel
-- permite cadastrar, fotografar, precificar e desativar cada item
-- individualmente.
INSERT INTO produtos (nome, tipo, descricao)
SELECT 'Ninho', 'BROWNIE', 'Fly Brownie sabor Ninho.'
WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE tipo = 'BROWNIE' AND lower(nome) = lower('Ninho'));

INSERT INTO produtos (nome, tipo, descricao)
SELECT 'Nesquik', 'BROWNIE', 'Fly Brownie sabor Nesquik.'
WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE tipo = 'BROWNIE' AND lower(nome) = lower('Nesquik'));

INSERT INTO produtos (nome, tipo, descricao)
SELECT 'Água', 'BEBIDA', 'Água mineral.'
WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE tipo = 'BEBIDA' AND lower(nome) = lower('Água'));

INSERT INTO produtos (nome, tipo, descricao)
SELECT 'Coquinha', 'BEBIDA', 'Refrigerante Coca-Cola.'
WHERE NOT EXISTS (SELECT 1 FROM produtos WHERE tipo = 'BEBIDA' AND lower(nome) = lower('Coquinha'));

INSERT INTO tamanhos (produto_id, nome, volume_ml, preco)
SELECT p.id, 'Unidade', NULL, v.preco
FROM produtos p
JOIN (VALUES
  ('BROWNIE', 'Ninho', 8.00::DECIMAL),
  ('BROWNIE', 'Nesquik', 8.00::DECIMAL),
  ('BEBIDA', 'Água', 2.00::DECIMAL),
  ('BEBIDA', 'Coquinha', 3.50::DECIMAL)
) AS v(tipo, nome, preco) ON v.tipo = p.tipo AND lower(v.nome) = lower(p.nome)
WHERE NOT EXISTS (
  SELECT 1 FROM tamanhos t WHERE t.produto_id = p.id AND lower(t.nome) = lower('Unidade')
);

INSERT INTO regras_tamanho (tamanho_id, max_frutas, max_caldas, max_acompanhamentos)
SELECT t.id, 0, 0, 0
FROM tamanhos t
JOIN produtos p ON p.id = t.produto_id
WHERE p.tipo IN ('BROWNIE', 'BEBIDA')
  AND NOT EXISTS (SELECT 1 FROM regras_tamanho r WHERE r.tamanho_id = t.id);
