# Design: módulo Promoções

> Versão 1.0 — derivada de [`requirements.md`](requirements.md).

## 1. Fluxo

```text
Home/Cardápio → GET /api/catalogo → ofertas públicas
Checkout → POST /api/checkout/cotacao → melhor benefício + hash
Checkout → POST /api/checkout → recálculo + pedido + consumo atômico
Painel → /api/admin/promocoes → gestão autenticada
```

`checkout/cotacao.js` calcula primeiro o subtotal oficial dos itens. `promocoes/service.js` consulta campanhas vigentes, calcula cada candidato em centavos e escolhe o maior desconto. A taxa do cartão é somada somente depois dessa escolha.

## 2. Persistência

- `promocoes`: configuração, período, disponibilidade e contador de usos;
- `promocao_utilizacoes`: vínculo único entre pedido e promoção consumida;
- `pedidos.subtotal` e `pedidos.desconto`: composição financeira;
- `pedidos.promocao_id`: referência operacional;
- snapshots de título e código: leitura histórica independente de futuras edições.

A migration de referência é `043_promocoes_e_cupons.sql`.

## 3. Combos

O combo aponta para `tamanho_id`. A elegibilidade soma as quantidades de todos os itens daquele tamanho, sem exigir que tenham a mesma montagem. O desconto por aplicação é:

```text
(preço-base do tamanho × quantidade do combo) − preço promocional
```

Preços de adicionais, creme meio a meio e outras personalizações continuam no subtotal e não integram o abatimento do combo.

## 4. Cupons e precedência

O código é normalizado para caixa alta e limitado a letras, números, `_` e `-`. Cupons podem representar percentual ou valor fixo. O backend avalia cupom e combos ativos, ordena por maior desconto e persiste somente o vencedor. Empate é resolvido pelo menor identificador para produzir resultado determinístico.

## 5. Consistência e concorrência

A cotação é somente leitura. Na confirmação, o backend repete o cálculo dentro da transação, confere o hash e incrementa `usos` com condição de atividade/validade/limite. Se a oferta se esgotar durante a confirmação, a transação é rejeitada e o cliente revisa o total.

O frontend nunca envia subtotal, desconto ou total como fonte confiável.

## 6. Administração e apresentação

Somente administrador pode listar e alterar promoções. A aba Promoções permite configurar os campos da campanha, imagem, período, limite e destaque. A home apresenta apenas campanhas ativas e marcadas para exibição. O cardápio guiado abre diretamente o tamanho do combo e mostra o progresso das unidades.

## 7. Evolução planejada

A eventual roleta deve apenas selecionar uma campanha previamente cadastrada; não deve possuir uma segunda regra de preço. Ela exige especificação própria de probabilidade, limites, antifraude e acessibilidade antes da implementação.
