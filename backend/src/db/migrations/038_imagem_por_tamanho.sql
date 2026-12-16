-- Permite que cada tamanho tenha sua própria foto na vitrine.
-- A imagem do produto continua sendo o fallback para cadastros existentes.
ALTER TABLE tamanhos
  ADD COLUMN IF NOT EXISTS imagem_url VARCHAR(500);
