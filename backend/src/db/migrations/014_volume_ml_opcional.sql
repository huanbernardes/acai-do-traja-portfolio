-- Tamanhos de tigela não possuem volume comercial; apenas o produto
-- Melhorado utiliza volume_ml. Bancos legados podem ter essa coluna como NOT NULL.
ALTER TABLE tamanhos ALTER COLUMN volume_ml DROP NOT NULL;
