-- Compatibilidade para bancos que já possuíam a tabela usuarios antes do
-- pivot para autenticação própria. CREATE TABLE IF NOT EXISTS da migration
-- 001 não altera uma tabela preexistente.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS senha_hash VARCHAR(255);

-- Uma senha anterior não pode ser convertida em hash porque nunca foi
-- armazenada pelo sistema. Desative contas legadas sem hash até que um
-- administrador defina uma nova senha pelo fluxo de bootstrap/admin.
UPDATE usuarios
SET ativo = FALSE
WHERE senha_hash IS NULL OR senha_hash = '';
