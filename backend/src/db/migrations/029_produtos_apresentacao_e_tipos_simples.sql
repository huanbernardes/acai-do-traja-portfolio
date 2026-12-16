-- Apresentação da vitrine e novos produtos simples.
ALTER TABLE produtos
  ADD COLUMN IF NOT EXISTS descricao VARCHAR(300),
  ADD COLUMN IF NOT EXISTS imagem_url VARCHAR(500);

ALTER TABLE produtos DROP CONSTRAINT IF EXISTS produtos_tipo_check;
ALTER TABLE produtos ADD CONSTRAINT produtos_tipo_check
  CHECK (tipo IN ('ACAI_TIGELA', 'ACAI_COM_CREME', 'MELHORADO', 'BROWNIE', 'BEBIDA'));
