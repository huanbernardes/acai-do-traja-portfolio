# Requisitos — Módulo Produtos

> **Versão 6.0 — baseline de 26/09/2026 (SDD).**
>
> Este documento substitui as regras antigas de produto único com “Só açaí”,
> “Metade e metade” e “Só creme”. A decisão vigente também está registrada em
> [`../DECISAO_ARQUITETURAL_ATUAL.md`](../DECISAO_ARQUITETURAL_ATUAL.md).

## 1. Objetivo

Disponibilizar um catálogo configurável para o checkout público e para o
backoffice, mantendo no backend a autoridade sobre disponibilidade, limites,
combinações e preços.

O módulo cobre produtos, tamanhos, categorias, opções, limites por tamanho,
regras de montagem, consulta pública, gestão administrativa e o cálculo usado
pelo checkout.

## 2. Produtos vigentes

### 2.1 Açaí (`ACAI_TIGELA`)

| Tamanho | Preço | Frutas | Caldas | Acompanhamentos |
| --- | ---: | ---: | ---: | ---: |
| PP | R$ 14,00 | 1 | 1 | 4 |
| P | R$ 16,00 | 2 | 1 | 5 |
| M | R$ 19,00 | 2 | 1 | 7 |
| G | R$ 24,00 | 3 | 2 | 10 |
| GG | R$ 30,00 | 4 | 3 | 13 |

- Não aceita opções do tipo `CREME`.
- Aceita frutas, caldas, acompanhamentos e adicionais pagos.
- Os limites são máximos incluídos no preço, sem excedente pago.

### 2.2 Cremes (`ACAI_COM_CREME`)

| Tamanho | Preço | Frutas | Caldas | Acompanhamentos |
| --- | ---: | ---: | ---: | ---: |
| PP | R$ 16,00 | 1 | 1 | 4 |
| P | R$ 18,00 | 2 | 1 | 5 |
| M | R$ 21,00 | 2 | 1 | 7 |
| G | R$ 26,00 | 3 | 2 | 10 |
| GG | R$ 32,00 | 4 | 3 | 13 |

O preço do tamanho já inclui a montagem com creme. Os sabores escolhidos não
geram acréscimo adicional nesse produto.

Modos obrigatórios:

- `MEIO_A_MEIO`: 50% açaí e 50% de exatamente um sabor de creme;
- `CREME_COMPLETO`: 100% creme, com um ou dois sabores distintos.

O produto exige um modo válido e ao menos um sabor. O mesmo sabor não pode ser
repetido. Frutas, caldas, acompanhamentos e adicionais continuam disponíveis.

### 2.3 Melhorado (`MELHORADO`)

| Tamanho | Volume | Preço |
| --- | ---: | ---: |
| 300ml | 300 ml | R$ 15,00 |
| 500ml | 500 ml | R$ 20,00 |

- Não aceita fruta, acompanhamento ou creme.
- Aceita no máximo uma calda, de forma opcional.
- Aceita adicionais pagos disponíveis no catálogo.

## 3. Opções do catálogo

| Tipo | Cobrança | Regra |
| --- | --- | --- |
| `FRUTA` | incluída | limitada pelo tamanho |
| `CALDA` | incluída | limitada pelo tamanho |
| `ACOMPANHAMENTO` | incluída | limitada pelo tamanho |
| `CREME` | incluída em `ACAI_COM_CREME` | usada somente no produto Cremes |
| `ADICIONAL` | paga | preço multiplicado pela quantidade |

Cada opção possui `max_por_item`, com padrão inicial 2. O administrador pode
alterar esse limite individual para qualquer acompanhamento; Bis começa com
limite 1. Sabores do produto Cremes continuam distintos e com quantidade um.

As categorias organizam as opções, mas o tipo da opção determina a regra de
negócio.

## 4. Cardápio inicial

### 4.1 Frutas

Banana, Morango, Abacaxi, Manga, Uva e Kiwi.

### 4.2 Caldas

Leite condensado, Morango e Chocolate.

### 4.3 Acompanhamentos

Leite em pó, Farinha de amendoim, Paçoca, M&M, Granulado, Sucrilhos,
Nescau cereal, Chocoball, Canudo, Jujuba, Marshmallow, Bis e Granola.

### 4.4 Sabores de creme incluídos

Cupuaçu, Ninho com Nutella, Ninho, Chocomenta, Paçoca, Delícia de abacaxi e
Ovomaltine.

### 4.5 Adicionais pagos

| Adicional | Preço inicial |
| --- | ---: |
| KitKat | R$ 2,00 |
| Ovomaltine em pó | R$ 2,00 |
| Gotas de chocolate | R$ 2,00 |
| Oreo | R$ 3,00 |
| Creme de morango | R$ 3,00 |
| Creme de ninho | R$ 3,00 |
| Creme de avelã | R$ 3,00 |
| Creme de Ovomaltine crocante | R$ 3,00 |
| Nutella | R$ 5,00 |

Os valores iniciais são seeds. Depois da instalação, o PostgreSQL é a fonte de
verdade e o administrador pode alterar os preços permitidos.

## 5. Disponibilidade e integridade

- Produto ou tamanho inativo permanece visível na vitrine com o estado
  “Esgotado”, mas não participa de nova montagem. Categoria ou opção inativa
  permanece oculta e também não participa da montagem.
- Tamanho ativo deve possuir regras válidas.
- Tamanho sem regras pode ser desativado para reparo, mas não pode ser ativado
  ou publicado até ser corrigido.
- Nomes de categorias são únicos após normalização de caixa e espaços.
- A combinação de tipo e nome da opção é única após a mesma normalização.
- Registros usados por pedidos históricos não devem ser apagados fisicamente;
  a indisponibilidade é representada por `ativo = false`.

## 6. Autoridade de preço e cotação

O frontend envia apenas identificadores, quantidades, modo de creme e
observação. O backend deve:

1. buscar produto, tamanho, regras e opções ativos;
2. validar compatibilidade e limites;
3. buscar preços no PostgreSQL;
4. calcular valor unitário e total em centavos;
5. devolver cotação com hash;
6. recalcular e conferir a cotação ao confirmar o checkout.

O frontend nunca é fonte de verdade para preço, subtotal ou total.

## 7. Gestão administrativa

Somente `administrador` autenticado e ativo pode alterar o catálogo.

Funcionalidades vigentes:

- listar, criar, renomear e ativar/desativar produtos;
- listar, criar e editar tamanhos, preços, disponibilidade e limites;
- listar categorias existentes para classificar opções;
- listar, criar e editar opções, preços e disponibilidade.

Não fazem parte da interface administrativa atual:

- excluir registros fisicamente;
- criar, renomear ou desativar categorias;
- alterar o tipo de um produto existente;
- alterar o produto de um tamanho existente.

## 8. Requisitos funcionais

- **RF-PROD-001:** disponibilizar catálogo público consolidado com produtos e
  tamanhos válidos, incluindo seu estado de disponibilidade, e opções ativas.
- **RF-PROD-002:** suportar `ACAI_TIGELA`, `ACAI_COM_CREME`, `MELHORADO`,
  `BROWNIE` e `BEBIDA`.
- **RF-PROD-003:** aplicar tamanhos, preços iniciais e limites da seção 2.
- **RF-PROD-004:** permitir no `ACAI_TIGELA` Açaí tradicional sem creme ou
  `MEIO_A_MEIO` com exatamente um creme e acréscimo fixo de R$ 2,00.
- **RF-PROD-005:** exigir modo e sabores válidos no produto Cremes.
- **RF-PROD-006:** aceitar exatamente um sabor em `MEIO_A_MEIO`.
- **RF-PROD-007:** aceitar um ou dois sabores distintos em `CREME_COMPLETO`.
- **RF-PROD-008:** não acrescentar ao total o preço cadastral dos sabores
  incluídos no produto Cremes.
- **RF-PROD-009:** preservar no produto Cremes os limites do Açaí equivalente.
- **RF-PROD-010:** aplicar as restrições próprias do Melhorado.
- **RF-PROD-011:** limitar cada opção pelo seu `max_por_item`, salvo a regra
  mais restritiva dos sabores de creme.
- **RF-PROD-012:** rejeitar qualquer limite total excedido.
- **RF-PROD-013:** somar adicionais pagos conforme preço e quantidade.
- **RF-PROD-014:** impedir uso de recurso inativo.
- **RF-PROD-015:** permitir ao administrador gerir os recursos da seção 7.
- **RF-PROD-016:** salvar tamanho e regras na mesma transação.
- **RF-PROD-017:** omitir do catálogo público tamanhos com regras inválidas.
- **RF-PROD-018:** preservar nomes e preços escolhidos por snapshot no pedido.
- **RF-PROD-019:** limitar observação de cada item a 250 caracteres.
- **RF-PROD-020:** limitar a quantidade de um item entre 1 e 20.
- **RF-PROD-021:** suportar produtos simples dos tipos `BROWNIE` e `BEBIDA`,
  sem opções de montagem e com preço definido por unidade cadastrada.
- **RF-PROD-022:** apresentar o cardápio por seção e por tamanho/sabor, com
  nome, descrição, preço exato e foto opcional.
- **RF-PROD-023:** permitir ao administrador cadastrar novos brownies e
  bebidas, editar sua apresentação, preço e disponibilidade.
- **RF-PROD-024:** permitir ao administrador definir a ordem não negativa das
  opções; catálogo, carrinho, confirmação, acompanhamento, detalhe operacional
  e impressão devem ordenar primeiro por esse valor e depois pelo nome.
- **RF-PROD-025:** apresentar `ACAI_TIGELA` como “Traja na tigela” e
  `ACAI_COM_CREME` como “Cremes do Traja”, preservando os tipos técnicos.
- **RF-PROD-026:** permitir ao administrador definir entre 1 e 20 o máximo por
  item de cada acompanhamento, iniciando Bis em 1 e os demais em 2.

## 9. Requisitos não funcionais

- **RNF-PROD-001 — Segurança:** toda escrita exige JWT, usuário ativo e papel
  `administrador`.
- **RNF-PROD-002 — Integridade financeira:** valores são calculados pelo
  backend e persistidos com precisão decimal.
- **RNF-PROD-003 — Banco:** queries usam parâmetros e regras críticas possuem
  constraints ou transações no PostgreSQL.
- **RNF-PROD-004 — Compatibilidade:** alterações no catálogo não modificam
  pedidos históricos.
- **RNF-PROD-005 — Consistência:** frontend e backend aplicam as mesmas regras,
  permanecendo o backend como autoridade final.
- **RNF-PROD-006 — Auditoria:** alterações administrativas relevantes geram
  log sem segredo ou credencial.
- **RNF-PROD-007 — Testabilidade:** montagem, preço, transação e disponibilidade
  possuem testes automatizados.

## 10. Critérios de aceite

- As seções aparecem na ordem Traja na tigela, Cremes do Traja, Melhorados, Brownies e Bebidas.
- Cada tamanho de Açaí/Cremes aparece como um cartão próprio com seus limites.
- Os sabores de Fly Brownie Ninho e Nesquik são produtos separados e custam
  R$ 8,00 cada; Água custa R$ 2,00 e Coquinha custa R$ 3,50.
- Cada sabor de brownie possui foto, preço e disponibilidade independentes.
- Fotos são cadastradas por URL pública direta; o link deve abrir sem autenticação.
- Brownies e bebidas não aceitam frutas, caldas, acompanhamentos ou adicionais.
- Produto sem foto exibe um espaço neutro sem quebrar o cartão.
- Traja na tigela aceita Açaí tradicional ou Meio a meio; o segundo exige um
  creme e custa R$ 2,00 adicionais por unidade.
- Meio a meio exige exatamente um sabor.
- Creme completo aceita um ou dois sabores distintos.
- Sabores incluídos não alteram o preço do produto Cremes.
- Adicionais alteram o total conforme preço e quantidade.
- Limites PP/P/M/G/GG são respeitados no frontend e no backend.
- Melhorado rejeita frutas, acompanhamentos e cremes.
- O grupo `ACOMPANHAMENTO` é apresentado ao cliente e à operação somente como “Acompanhamentos”.
- Itens indisponíveis não entram em nova cotação.
- Mudança entre cotação e confirmação exige revisão do carrinho.
- Somente administrador altera o catálogo.
- O administrador consegue alterar a ordem dos acompanhamentos e demais opções.
- A ordem definida pelo administrador é preservada na finalização, no
  acompanhamento do cliente, no detalhe do painel e na impressão do pedido.
- O administrador consegue alterar o limite individual de qualquer acompanhamento.
- Tamanho e regras são confirmados ou revertidos juntos.
- Testes automatizados comprovam as regras acima.

## 11. Pendências conhecidas

- Cobrir rotas administrativas com testes de autorização e persistência.
