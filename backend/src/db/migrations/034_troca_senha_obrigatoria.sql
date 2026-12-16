-- Contas já existentes mantêm o acesso normal. Novas contas criadas pela
-- gestão da equipe recebem TRUE explicitamente e precisam substituir a senha
-- provisória no primeiro acesso.
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS troca_senha_obrigatoria BOOLEAN NOT NULL DEFAULT FALSE;
