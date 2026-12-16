# Requisitos: módulo Promoções

> Versão 1.0 — baseline de 13/10/2026 (SDD).

## 1. Objetivo

Permitir campanhas comerciais configuráveis sem transferir ao navegador a autoridade sobre preços. A entrega vigente cobre combos automáticos, cupons e destaque de ofertas na página inicial.

## 2. Escopo vigente

- combo associado a um tamanho específico;
- montagem independente de cada unidade do combo;
- cupom percentual ou de valor fixo;
- pedido mínimo, teto de desconto, validade, limite de usos e máximo de aplicações por pedido;
- ativação e destaque na home pelo administrador;
- aplicação automática da melhor vantagem, sem acumular benefícios;
- snapshot da promoção e do desconto no pedido.

Não fazem parte desta versão:

- desconto de primeira compra;
- validação de telefone por SMS;
- roleta, sorteio ou seleção aleatória de ofertas;
- campanhas segmentadas por cliente;
- alteração retroativa de pedidos já confirmados.

## 3. Requisitos funcionais

- **RF-PROMO-001:** permitir ao administrador criar e editar promoções `COMBO` e `CUPOM`.
- **RF-PROMO-002:** associar o combo a um tamanho, quantidade e preço promocional.
- **RF-PROMO-003:** considerar unidades elegíveis mesmo quando montadas separadamente.
- **RF-PROMO-004:** cobrar adicionais e variações normalmente, aplicando o desconto somente sobre o preço-base elegível.
- **RF-PROMO-005:** aceitar cupom percentual ou de valor fixo, opcionalmente com pedido mínimo e teto.
- **RF-PROMO-006:** respeitar início, término, disponibilidade e limite total de usos.
- **RF-PROMO-007:** não acumular promoções; aplicar somente a de maior desconto.
- **RF-PROMO-008:** aplicar o acréscimo do cartão depois do desconto.
- **RF-PROMO-009:** recalcular o benefício no backend na cotação e na confirmação.
- **RF-PROMO-010:** persistir subtotal, desconto, promoção e código do cupom como dados históricos.
- **RF-PROMO-011:** apresentar o desconto no checkout, confirmação, acompanhamento, painel e comanda.
- **RF-PROMO-012:** permitir destaque opcional na home com título, descrição e imagem.
- **RF-PROMO-013:** conduzir o combo destacado ao tamanho correto e orientar a montagem de cada unidade.
- **RF-PROMO-014:** registrar uso somente quando o pedido é efetivamente confirmado.

## 4. Requisitos não funcionais

- **RNF-PROMO-001 — Autoridade:** valores promocionais são calculados exclusivamente pelo backend.
- **RNF-PROMO-002 — Concorrência:** limite de usos é consumido atomicamente na transação do pedido.
- **RNF-PROMO-003 — Segurança:** escrita exige administrador ativo, JWT válido e senha definitiva.
- **RNF-PROMO-004 — Auditoria:** criação e alteração administrativa geram log sanitizado.
- **RNF-PROMO-005 — Rastreabilidade:** pedido histórico preserva título, código e valor do desconto.
- **RNF-PROMO-006 — Testabilidade:** regras monetárias e não acumulação possuem testes automatizados.

## 5. Critérios de aceite iniciais

- Duas unidades de `Traja na Tigela P`, configuradas separadamente, recebem o preço-base promocional de R$ 30,00.
- Uma única unidade P não recebe o combo.
- Adicionais das duas unidades permanecem cobrados.
- Se um cupom produzir desconto maior que o combo, somente o cupom é aplicado; no caso contrário, somente o combo.
- Cartão acrescenta R$ 1,00 depois do desconto.
- Promoção desativada, vencida ou esgotada não entra em nova cotação.
- O administrador consegue criar, editar, destacar e desativar campanhas no painel.
