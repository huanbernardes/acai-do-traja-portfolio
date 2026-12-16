-- Compatibilidade com tabelas criadas antes do checkout convidado.
-- Cada linha legada representava uma unidade; preserva seu histórico.
ALTER TABLE itens_pedido
  ADD COLUMN IF NOT EXISTS quantidade INTEGER NOT NULL DEFAULT 1
  CHECK (quantidade > 0);

-- Tigelas PP/P/M/G/GG não possuem volume cadastrado obrigatório.
ALTER TABLE itens_pedido ALTER COLUMN volume_snapshot DROP NOT NULL;
