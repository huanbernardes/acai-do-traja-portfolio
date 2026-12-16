-- Schema migration: somente depois do saneamento em 027, o banco pode exigir
-- hash em todas as linhas e unicidade case-insensitive. A tabela de usuarios e
-- pequena no MVP; o runner executa esta migration em transacao, portanto o
-- indice nao usa CONCURRENTLY. Em base de grande volume, aplicar uma migration
-- operacional separada com CREATE UNIQUE INDEX CONCURRENTLY.

ALTER TABLE usuarios
  ALTER COLUMN senha_hash SET NOT NULL;

CREATE UNIQUE INDEX usuarios_email_lower_unique
  ON usuarios ((LOWER(email)));
