# Design — Módulo Produtos

> **Versão 6.0 — baseline de 26/09/2026 (SDD).**
>
> Deriva de [`requirements.md`](requirements.md) v6.0. A numeração das seções
> 4 a 9, 20 e 21 é mantida porque as migrations apontam para essas decisões.

## 1. Objetivo

Definir como o catálogo é persistido, publicado, administrado e validado no
checkout. O backend é a autoridade final para disponibilidade, limites e preço.

## 2. Arquitetura

```text
Frontend público
  -> GET /api/catalogo
  -> POST /api/checkout/cotacao
  -> POST /api/checkout

Painel administrativo
  -> /api/admin/catalogo/*
  -> verifyToken -> loadUsuario -> requireAtivo -> requireRole(administrador)

Backend
  -> módulos catalogo e checkout
  -> PostgreSQL
```

Componentes reais:

- `modules/catalogo/controller.js`: consulta pública consolidada;
- `modules/catalogo/admin.routes.js`: operações administrativas;
- `modules/catalogo/regras.js`: valida regras por tipo de produto;
- `modules/catalogo/tamanhos.js`: transação de tamanho e limites;
- `modules/checkout/tamanho.js`: carrega tamanho ativo e suas regras;
- `modules/checkout/cotacao.js`: valida montagem e calcula a cotação.

Não existe nesta versão uma camada genérica de Repository ou Service para todo
o catálogo; as queries permanecem nos módulos acima.

## 3. Modelo de dados

```text
PRODUTOS 1 --- N TAMANHOS 1 --- 1 REGRAS_TAMANHO
CATEGORIAS 1 --- N OPCOES_CATALOGO

TAMANHOS 1 --- N ITENS_PEDIDO
OPCOES_CATALOGO 1 --- N PEDIDO_OPCOES
```

As referências do pedido são anuláveis para preservar snapshots quando um item
do catálogo deixa de existir.

## 4. Tabela PRODUTOS

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | SERIAL PK | identificador |
| `nome` | VARCHAR(80) | nome comercial |
| `tipo` | VARCHAR(30) | tipo de domínio |
| `ativo` | BOOLEAN | disponibilidade |
| `criado_em` | TIMESTAMPTZ | criação |
| `atualizado_em` | TIMESTAMPTZ | atualização |

Tipos permitidos:

```text
ACAI_TIGELA
ACAI_COM_CREME
MELHORADO
```

O tipo é definido na criação e não é alterado pela API atual.

## 5. Tabela TAMANHOS

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | SERIAL PK | identificador |
| `produto_id` | INTEGER FK | produto proprietário |
| `nome` | VARCHAR(30) | PP/P/M/G/GG ou 300ml/500ml |
| `volume_ml` | INTEGER NULL | usado pelo Melhorado |
| `preco` | DECIMAL(10,2) | maior que zero |
| `ativo` | BOOLEAN | disponibilidade |
| timestamps | TIMESTAMPTZ | auditoria temporal |

`produto_id` não é alterado pela API de edição. Um tamanho ativo só pode ser
publicado quando possui regras válidas.

## 6. Tabela CATEGORIAS

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | SERIAL PK | identificador |
| `nome` | VARCHAR(60) | único após normalização |
| `icone` | VARCHAR(8) NULL | reservado |
| `ativo` | BOOLEAN | disponibilidade |
| timestamps | TIMESTAMPTZ | auditoria temporal |

Categorias vigentes: Frutas, Caldas, Acompanhamentos, Cremes e Adicionais.
A API administrativa atual apenas lista categorias; criação e edição não estão
expostas no painel.

## 7. Tabela OPCOES_CATALOGO

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | SERIAL PK | identificador |
| `categoria_id` | INTEGER FK | categoria organizadora |
| `tipo` | VARCHAR(30) | regra de domínio |
| `nome` | VARCHAR(120) | único por tipo após normalização |
| `preco_adicional` | DECIMAL(10,2) NULL | cobrança opcional |
| `ativo` | BOOLEAN | disponibilidade |
| timestamps | TIMESTAMPTZ | auditoria temporal |

Tipos: `FRUTA`, `CALDA`, `ACOMPANHAMENTO`, `CREME` e `ADICIONAL`.

## 8. Preço das opções

- Fruta, calda e acompanhamento usam `preco_adicional = NULL`.
- Creme possui preço cadastral para compatibilidade histórica, mas sua cotação
  vale zero quando pertence ao produto `ACAI_COM_CREME`.
- Adicional exige preço positivo e é multiplicado pela quantidade.
- A API administrativa rejeita preço em opções gratuitas e exige preço para
  creme e adicional.

## 9. Tabela REGRAS_TAMANHO

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | SERIAL PK | identificador |
| `tamanho_id` | INTEGER FK UNIQUE | uma regra por tamanho |
| `max_frutas` | INTEGER | zero ou positivo |
| `max_caldas` | INTEGER | zero ou positivo |
| `max_acompanhamentos` | INTEGER | zero ou positivo |
| timestamps | TIMESTAMPTZ | auditoria temporal |

Para `MELHORADO`, a única configuração válida é `0/1/0`. Para Açaí e
Cremes, os três valores devem ser inteiros não negativos.

## 10. Repetição e quantidade

- Quantidade do item: inteiro entre 1 e 20.
- Quantidade de cada opção: inteiro positivo, limitada a duas unidades.
- Sabores de `ACAI_COM_CREME`: quantidade igual a um e IDs distintos.
- Os limites de fruta, calda e acompanhamento consideram a soma das
  quantidades, não apenas a quantidade de opções diferentes.

## 11. Configuração dos tamanhos

| Produto | Tamanho | Preço | Limites F/C/A |
| --- | --- | ---: | --- |
| Açaí | PP/P/M/G/GG | 14/16/19/24/30 | 1/1/4, 2/1/5, 2/1/7, 3/2/10, 4/3/13 |
| Cremes | PP/P/M/G/GG | 16/18/21/26/32 | os mesmos do Açaí |
| Melhorado | 300ml/500ml | 15/20 | 0/1/0 |

Os valores iniciais vêm de seeds e migrations. Alterações posteriores são
realizadas no painel e persistidas no banco.

## 12. Regras do produto Cremes

`modo_creme` é obrigatório somente para `ACAI_COM_CREME`:

| Modo | Sabores |
| --- | --- |
| `MEIO_A_MEIO` | exatamente um |
| `CREME_COMPLETO` | um ou dois distintos |

Qualquer modo em outro produto é rejeitado. Três sabores, sabor repetido ou
quantidade diferente de um são rejeitados.

## 13. Cálculo dos cremes

Para `ACAI_COM_CREME`, os sabores são cotados com preço zero porque já estão
incluídos no tamanho.

```text
valor unitário = preço do tamanho
               + soma(adicionais e demais opções pagas × quantidade)
```

O cálculo legado de maior preço entre cremes permanece no componente genérico
de preço para itens históricos, mas não é usado para cobrar os sabores do
produto Cremes.

## 14. Regras do Melhorado

O checkout rejeita fruta, acompanhamento e creme. A soma de caldas não pode
ultrapassar um. O produto pode receber adicionais pagos.

## 15. Disponibilidade

O catálogo público retorna produtos e tamanhos ativos ou inativos, incluindo o
campo `ativo`, para que a vitrine mantenha os indisponíveis visíveis com a faixa
“Esgotado” e o controle de compra desabilitado. Categorias e opções inativas
continuam ocultas. Tamanhos cujas regras são ausentes ou inválidas são omitidos.

O checkout repete todas essas validações; ocultar algo no frontend não é
controle de segurança.

## 16. Cálculo e cotação

`prepararCarrinho` executa, para cada item:

1. valida `tamanho_id`, quantidade, opções e observação;
2. carrega tamanho, produto e regras ativos;
3. carrega cada opção ativa em categoria ativa;
4. valida compatibilidade, limites, repetição e modo de creme;
5. calcula em centavos;
6. devolve valores normalizados e snapshots para o checkout;
7. gera SHA-256 da cotação serializada.

A confirmação recalcula o carrinho e compara `cotacao_hash`. Divergência gera
`409 CONFLICT` e exige revisão do cliente.

## 17. Validação da montagem

Erros de entrada ou regra do catálogo retornam erro padronizado. São rejeitados:

- carrinho vazio;
- identificador ou quantidade inválida;
- item inativo ou inexistente;
- tipo incompatível com o produto;
- limite ou repetição excedida;
- modo ou sabores de creme inválidos;
- observação acima de 250 caracteres;
- cotação divergente na confirmação.

## 18. Funções de domínio

O backend concentra as regras em `regras.js`, `tamanhos.js`, `tamanho.js` e
`cotacao.js`. O frontend espelha a experiência em `lib/montagem.js`,
`lib/precos.js` e `MontagemModal.jsx`, sem substituir a validação do servidor.

## 19. Integração com Pedidos

O módulo Produtos entrega ao checkout uma cotação normalizada contendo produto,
tamanho, modo, preço, opções, regras e valor unitário. O módulo Pedidos persiste
os dados aprovados pelo backend, nunca valores arbitrários do navegador.

## 20. Snapshot e histórico

`itens_pedido` guarda nome e tipo do produto, tamanho, volume e preço em
snapshots. `pedido_opcoes` guarda tipo, nome, preço e quantidade das opções.
`modo_creme` registra a composição escolhida.

A migration `026_snapshot_produto_itens.sql` preenche os registros históricos
que ainda possuem referência ao catálogo e usa marcadores explícitos nos legados
cuja referência já foi anulada. Confirmação, lista operacional e detalhe leem o
nome do produto do snapshot da venda.

## 21. Integridade referencial

- `tamanhos.produto_id -> produtos.id` usa `RESTRICT` na exclusão.
- `regras_tamanho.tamanho_id -> tamanhos.id` é único e usa `CASCADE`.
- `opcoes_catalogo.categoria_id -> categorias.id` usa `RESTRICT`.
- Referências do pedido usam `SET NULL` quando necessário para preservar
  snapshots.
- Índices únicos normalizados impedem categorias e opções duplicadas.
- A desativação lógica é preferida à exclusão.

## 22. Endpoints administrativos

Base: `/api/admin/catalogo`. Todos exigem administrador autenticado e ativo.

No painel, produtos montáveis exibem seus tamanhos e limites separadamente.
Produtos simples (`BROWNIE` e `BEBIDA`) agrupam nome, descrição, foto, preço e
disponibilidade na mesma linha. O tamanho técnico `Unidade` e suas regras
invariantes `0/0/0` não são apresentados ao operador.

| Método | Rota | Função |
| --- | --- | --- |
| GET/POST | `/produtos` | listar/criar |
| PATCH | `/produtos/:id` | nome e disponibilidade |
| GET/POST | `/tamanhos` | listar/criar com regras |
| PATCH | `/tamanhos/:id` | nome, preço, disponibilidade e regras |
| GET | `/categorias` | listar |
| GET/POST | `/opcoes` | listar/criar |
| PATCH | `/opcoes/:id` | nome, preço, ordem e disponibilidade |

Não existem rotas DELETE no módulo.

## 23. Endpoint público consolidado

`GET /api/catalogo` retorna:

```json
{
  "produtos": [
    {
      "id": 1,
      "nome": "Traja na tigela",
      "tipo": "ACAI_TIGELA",
      "tamanhos": [],
      "tipos_opcao_permitidos": []
    }
  ],
  "opcoes": []
}
```

Produtos e tamanhos válidos são retornados com seu estado de disponibilidade.
Somente opções ativas são retornadas. Opções duplicadas legadas são consolidadas
por tipo e nome.

## 24. Segurança

- Leitura pública não exige JWT.
- Escrita administrativa usa `verifyToken`, `loadUsuario`, `requireAtivo` e
  `requireRole("administrador")`.
- IDs, textos, booleanos, preços, volumes e regras são validados no backend.
- Queries usam parâmetros.
- O frontend não envia papel nem usuário responsável como autoridade.

## 25. Auditoria

Criação e alteração de produto, tamanho e opção usam serviços transacionais. A
mutação e `registrarAuditoria` compartilham a mesma conexão; falha no log provoca
rollback da alteração. Preço, limites e disponibilidade aparecem nos estados
permitidos pela allowlist central da entidade.

## 26. Testes e evidências

Cobertura automatizada existente:

- regras válidas por tipo de produto;
- transação e rollback de tamanho + regras;
- reparo de tamanho legado incompleto;
- omissão pública de tamanho inválido;
- limites, repetição, indisponibilidade e preço no checkout;
- modos do produto Cremes;
- cálculo visual do frontend e ordem dos produtos;
- auditoria, sanitização e rollback das mutações do catálogo.

O RBAC do catálogo possui teste HTTP. Ainda faltam testes HTTP das mutações
administrativas e validação visual formal.

## 27. Valores monetários

O PostgreSQL usa `DECIMAL(10,2)`. O backend converte a cotação para centavos
durante o cálculo para reduzir erros de ponto flutuante e devolve valores
decimais na API.

## 28. Decisões consolidadas

- Tipos de produto distintos evitam ambiguidade para o cliente.
- “Cremes do Traja” é o nome comercial de `ACAI_COM_CREME`; “Traja na
  tigela” é o nome comercial de `ACAI_TIGELA`.
- Sabores desse produto estão incluídos no preço do tamanho.
- Adicionais premium são `ADICIONAL`, não `CREME`.
- Limites pertencem ao tamanho.
- Backend é a autoridade final.
- Desativação preserva histórico.

## 29. Estrutura final

```text
backend/src/modules/catalogo/
  admin.routes.js
  controller.js
  regras.js
  tamanhos.js

backend/src/modules/checkout/
  cotacao.js
  tamanho.js

frontend/src/
  components/loja/MontagemModal.jsx
  lib/montagem.js
  lib/precos.js
  pages/painel/CatalogoTab.jsx
```

## 30. Vitrine por item e produtos simples

O catálogo público agrupa os itens nesta ordem: Traja na tigela, Cremes do Traja,
Melhorados, Brownies e Bebidas. Para produtos montáveis, cada tamanho gera um
cartão próprio; por exemplo, `Traja na tigela P` apresenta preço e o texto derivado das
regras `1 fruta, 1 calda e 4 acompanhamentos`. Isso evita esconder o preço e a
capacidade dentro do modal.

`produtos.descricao`, `produtos.imagem_url` e `tamanhos.imagem_url` são opcionais. Na ausência da
imagem, o frontend reserva a mesma área e mostra “Foto em breve”, mantendo o
layout estável até o proprietário fornecer as fotos.

`tamanhos.imagem_url` define a foto específica exibida em cada card de tamanho.
Em produtos com vários tamanhos, a ausência mantém “Foto em breve”, evitando
atribuir a mesma foto a porções diferentes. `produtos.imagem_url` representa a
categoria e também serve ao card de produtos com tamanho único. Cada
`imagem_url` deve ser uma URL pública direta, servida por um armazenamento de
objetos ou CDN e acessível sem login. O painel não recebe binários nem guarda
arquivos no banco; ele persiste somente a referência. O rótulo comercial do
tipo `ACOMPANHAMENTO` é “Acompanhamentos”, sem alterar o identificador técnico
usado no contrato e no banco.

`BROWNIE` e `BEBIDA` são produtos simples. Cada sabor ou bebida é um produto e
possui um tamanho comercial (inicialmente `Unidade`), preço e disponibilidade
próprios. Suas regras são obrigatoriamente `0/0/0` e o checkout rejeita qualquer
opção de montagem. Essa escolha permite que o painel cadastre novos sabores e
bebidas sem migration adicional.

Os dados iniciais são os sabores de Fly Brownie Ninho e Nesquik, cadastrados
como dois produtos independentes de R$ 8,00, além de Água (R$ 2,00) e Coquinha
(R$ 3,50). Assim, cada sabor possui foto, preço e disponibilidade próprios.
DDL fica nas migrations 029/030 e os itens iniciais no seed 003, preservando a
separação entre estrutura e dados operacionais.

## 31. Montagem meio a meio e ordem administrativa

`ACAI_TIGELA` aceita `modo_creme = NULL` para Açaí tradicional ou
`MEIO_A_MEIO` com exatamente um sabor. O backend substitui o preço cadastral
do sabor por R$ 2,00 e recalcula a cotação; portanto o navegador nunca decide
o acréscimo. `ACAI_COM_CREME` mantém os sabores incluídos no preço do tamanho.

A migration 035 adiciona `opcoes_catalogo.ordem INTEGER NOT NULL DEFAULT 0`.
O painel aceita inteiro não negativo, registra a alteração na auditoria e o
catálogo público ordena por `ordem`, nome e id. A migration de dados 036 aplica
os nomes comerciais sem alterar tipos ou snapshots de pedidos anteriores.

O checkout inclui `ordem` na cotação e a interface ordena cada grupo antes de
apresentá-lo no carrinho e na confirmação. As consultas de detalhe interno e de
acompanhamento público associam o snapshot à opção atual para aplicar a ordem
operacional vigente, com opções legadas inexistentes no catálogo ao final. O
mesmo agrupador alimenta a impressão; assim, inclusive pedidos anteriores
passam a acompanhar a organização atual definida pelo administrador, sem
alterar nomes, preços ou quantidades preservados no snapshot.

## 32. Limite individual de acompanhamentos

A migration 042 adiciona `opcoes_catalogo.max_por_item`, inteiro entre 1 e 20,
com padrão 2, e configura Bis inicialmente como 1. O painel permite editar o
valor de cada acompanhamento. O catálogo público entrega esse campo para que a
interface desabilite novas repetições no momento correto, enquanto o checkout
consulta e valida novamente o valor no PostgreSQL antes de aceitar a cotação.
