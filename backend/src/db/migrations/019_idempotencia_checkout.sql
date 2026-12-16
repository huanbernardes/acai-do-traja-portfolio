-- Guarda a identidade da requisição e a resposta original para retries seguros.
-- Legados ficam NULL: não inventamos a requisição original nem expomos seus dados.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS requisicao_hash VARCHAR(64);
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS resposta_checkout JSONB;
