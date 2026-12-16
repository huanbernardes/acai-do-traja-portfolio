-- O cliente que procura Cupuaçu, Ninho ou outro sabor reconhece "Cremes"
-- mais rapidamente. A escolha entre creme completo e meio a meio com açaí
-- acontece na montagem do produto.
UPDATE produtos
SET nome = 'Cremes'
WHERE tipo = 'ACAI_COM_CREME'
  AND nome <> 'Cremes';
