# Design: módulo Pedidos

> Versão 4.2 — Pix estático especificado em 03/10/2026.
>
> Deriva de [`requirements.md`](requirements.md) e descreve a arquitetura presente no repositório. Decisões futuras aparecem explicitamente como pendências.

## 1. Visão arquitetural

```text
Loja / Checkout React
        │
        ├── POST /api/checkout/cotacao
        ├── POST /api/checkout + Idempotency-Key
        └── GET /api/loja/pix
                         │
                  módulo checkout
            validação → cotação → transação
                         │
                     PostgreSQL
                         │
Painel React ── API autenticada de pedidos
        ├── lista e detalhe
        ├── confirmação manual de Pix
        ├── transição de status
        ├── resumo de hoje
        └── dashboard por período
```

O código não possui uma camada genérica `PedidoService`/`PedidoRepository`. A separação real é por responsabilidades:

* `modules/checkout/controller.js`: orquestra a confirmação transacional;
* `modules/checkout/cotacao.js`: valida e precifica carrinhos;
* `modules/checkout/idempotencia.js`: assinatura, lock e recuperação;
* `modules/checkout/horario.js`: regra de funcionamento;
* `modules/pedidos/routes.js`: rotas internas e máquina de status;
* `modules/pedidos/consultas.js`: listagem e resumo de itens;
* `modules/pedidos/dashboard.js`: métricas temporais e financeiras.

## 2. Contratos HTTP

### 2.1 Rotas públicas

| Método | Rota | Proteção | Resultado |
| --- | --- | --- | --- |
| `POST` | `/api/checkout/cotacao` | 60 req./min./IP | Total e `cotacao_hash`, sem persistir pedido |
| `POST` | `/api/checkout` | 30 req./min./IP + `Idempotency-Key` | Pedido confirmado ou resposta original recuperada |
| `GET` | `/api/acompanhamento/:codigo` | rate limit público + UUID aleatório | Status, etapas e resumo sem dados pessoais |
| `GET` | `/api/loja/pix?valor=19.00` | rate limit público | Disponibilidade, Pix Copia e Cola com valor e nome do recebedor |

Exemplo simplificado da confirmação:

```json
{
  "nome": "Maria",
  "telefone": "(81) 99999-9999",
  "tipo_entrega": "DELIVERY",
  "endereco": "Rua Exemplo, 10",
  "forma_pagamento": "DINHEIRO",
  "troco_para": 50,
  "cotacao_hash": "hash-da-cotacao",
  "itens": [
    {
      "tamanho_id": 1,
      "quantidade": 1,
      "modo_creme": null,
      "observacao": "Sem granola",
      "opcoes": [{ "id": 3, "quantidade": 1 }]
    }
  ]
}
```

O cliente não envia preço confiável. A resposta contém o pedido persistido, seu número e o total recalculado. Em recuperação idempotente, a API sinaliza `repetido: true`.

### 2.2 Rotas internas

Todas passam por `verifyToken`, `loadUsuario`, `requireAtivo` e `requireRole("ADMINISTRADOR", "ATENDENTE")`.

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/pedidos?status=...` | Lista até 200 pedidos, mais recentes primeiro |
| `GET` | `/api/pedidos/:id` | Retorna pedido, itens e opções |
| `PATCH` | `/api/pedidos/:id/status` | Executa uma transição válida |
| `GET` | `/api/pedidos/resumo/hoje` | Indicadores operacionais do dia |
| `GET` | `/api/pedidos/dashboard?inicio=YYYY-MM-DD&fim=YYYY-MM-DD` | Indicadores do período, limitado a 366 dias |

Não existe `POST /api/pedidos` nem `/api/dashboard/resumo` na implementação vigente.

## 3. Fluxo de cotação

```text
receber itens
   ↓
abrir transação READ ONLY / REPEATABLE READ
   ↓
buscar tamanho e produto ativos
   ↓
validar regras do tamanho, opções, limites e modo de creme
   ↓
calcular subtotal de cada item
   ↓
somar total e gerar hash determinístico
   ↓
ROLLBACK da transação somente-leitura
   ↓
responder cotação
```

O hash liga a revisão apresentada ao cliente ao conteúdo que será confirmado. Se catálogo ou composição mudarem, a confirmação retorna uma cotação divergente e exige nova revisão.

## 4. Fluxo de confirmação

```text
validar campos e Idempotency-Key
   ↓
BEGIN ISOLATION LEVEL READ COMMITTED
   ↓
pg_advisory_xact_lock(hash da chave)
   ↓
buscar pedido existente pela chave
   ├── mesma intenção → devolver resposta original
   └── intenção diferente → 409 Conflict
   ↓
verificar loja aberta
   ↓
recalcular carrinho e conferir cotacao_hash
   ↓
upsert do cliente por telefone normalizado
   ↓
inserir pedido, itens e opções com snapshots
   ↓
salvar assinatura e resposta recuperável
   ↓
COMMIT
```

Qualquer erro provoca `ROLLBACK`. A checagem de horário ocorre depois da recuperação idempotente para que uma resposta perdida continue recuperável.

## 5. Idempotência no cliente e servidor

### 5.1 Servidor

`idempotencia.js` normaliza e assina:

* nome e telefone;
* tipo de entrega e endereço aplicável;
* pagamento e troco;
* tamanhos, quantidades, modo de creme, observações e opções.

`cotacao_hash` não participa da intenção: ele confirma a revisão, mas não redefine a compra. Um advisory lock transacional serializa requisições da mesma chave antes da leitura/inserção.

Campos de recuperação:

* `idempotency_key` — único;
* `requisicao_hash` — assinatura da intenção;
* `resposta_checkout` — resposta confirmada original.

### 5.2 Frontend

O checkout conserva a tentativa pendente em armazenamento local e usa lock do navegador quando disponível. Assim, recarregar a página ou confirmar em duas abas reutiliza a mesma chave até a tentativa ser resolvida. A tela de confirmação mantém até 20 pedidos locais, preservando o mais recente para a função “Repetir último pedido” e expondo a lista em `/meus-pedidos`.

## 6. Persistência

### 6.1 `pedidos`

| Campo | Finalidade |
| --- | --- |
| `id`, `numero` | Identidade interna e número público único |
| `usuario_id` | Nulo no checkout; reservado a origem interna legada/futura |
| `cliente_id` | Referência ao cliente localizado pelo telefone |
| `cliente_nome_snapshot`, `cliente_telefone_snapshot` | Histórico do comprador |
| `origem` | Atualmente `CHECKOUT` |
| `tipo_entrega`, `endereco_entrega` | Delivery ou retirada |
| `forma_pagamento`, `troco_para` | Instrução de pagamento |
| `status`, `entregue_em` | Estado operacional e reconhecimento da entrega |
| `valor_total` | Total calculado pelo servidor |
| `idempotency_key`, `requisicao_hash`, `resposta_checkout` | Recuperação idempotente |
| `criado_em`, `atualizado_em` | Auditoria temporal básica |

### 6.2 `itens_pedido`

| Campo | Finalidade |
| --- | --- |
| `pedido_id`, `tamanho_id` | Relações do item |
| `produto_nome_snapshot`, `produto_tipo_snapshot` | Identidade histórica do produto |
| `nome_snapshot` | Nome do tamanho no momento da venda |
| `volume_snapshot` | Volume vigente na venda |
| `preco_snapshot` | Preço-base aplicado |
| `quantidade` | Multiplicador do item |
| `observacao` | Instrução livre do cliente |
| `modo_creme` | Base escolhida na montagem |

Lista operacional e detalhe leem a identidade do produto desses snapshots, sem
depender do catálogo vigente. A migration `026_snapshot_produto_itens.sql`
preenche o legado que ainda possui referência ao tamanho e aplica um marcador
explícito quando essa referência já foi anulada.

### 6.3 `pedido_opcoes`

| Campo | Finalidade |
| --- | --- |
| `item_pedido_id`, `opcao_id` | Relações da opção |
| `tipo`, `nome_snapshot` | Classificação persistida e nome histórico |
| `preco_snapshot` | Acréscimo aplicado |
| `quantidade` | Repetição escolhida |

As migrations `008` a `010`, `012`, `015` a `021`, `024`, `026` e `030` a `032` formam a evolução desse modelo.

## 7. Máquina de status

```text
Retirada: RECEBIDO ──→ EM_PREPARO ──→ PRONTO ──→ ENTREGUE
Delivery: RECEBIDO ──→ EM_PREPARO ──→ PRONTO ──→ SAIU_ENTREGA ──→ ENTREGUE
                └──────── cancelamento permitido nas duas primeiras etapas
                         CANCELADO ──→ RECEBIDO (somente administrador)
```

O endpoint lê o status atual e executa `UPDATE ... WHERE id = $id AND status = $statusAnterior`. Se outra requisição já moveu o pedido, nenhuma linha é alterada e a API informa conflito. `entregue_em` é preenchido com `COALESCE(entregue_em, now())` apenas na entrega.

Cancelamento exige confirmação na interface. Reabertura é tratada como exceção administrativa e retorna o pedido à fila de novos.

## 8. Consultas operacionais

`consultas.js` monta um resumo textual dos itens e calcula o subtotal de forma compatível com a regra de cremes. A fila operacional aceita somente `status`, retorna no máximo 200 registros e ordena por criação descendente. O endpoint autenticado `GET /api/pedidos/historico` é separado do polling da fila e recebe `busca`, `status`, `inicio`, `fim`, `pagina` e `limite`. A busca cobre número, snapshots de nome/telefone e o operador relacionado pela auditoria; datas são interpretadas no fuso `America/Fortaleza`, o limite máximo por página é 50 e todo filtro chega ao SQL por parâmetros posicionais.

O detalhe agrega:

* snapshots do cliente;
* endereço, entrega, pagamento e troco;
* itens, observações e modo de creme;
* opções e quantidades;
* total e timestamps.

No frontend:

* `PedidosTab.jsx` distribui os pedidos em colunas do kanban;
* `PedidoCard.jsx` oferece a próxima ação e destaca troco;
* `PedidoDrawer.jsx` exibe o detalhe e ações;
* `ComandaImpressao.jsx` transforma o detalhe já carregado em uma impressão de 80 mm, isolada por `@media print`;
* polling automático ocorre a cada 20 segundos, com atualização manual disponível.

A comanda é um artefato operacional: inclui cliente, telefone, entrega,
pagamento, troco, itens, montagem, observações e total. O cabeçalho usa o
telefone público da loja e declara “NÃO É DOCUMENTO FISCAL”. Não há CPF/CNPJ
porque a impressão não implementa emissão fiscal. A estrutura testável fica em
`frontend/src/lib/comandaImpressao.js`.
Para Pix, a comanda também deixa explícito se o recebimento ainda está pendente
ou já foi confirmado pela equipe.

## 8.1 Acompanhamento público

`codigo_acompanhamento` é um UUID único e não sequencial. A rota pública busca
exclusivamente por esse código e devolve número do pedido, tipo de entrega,
status, estado do pagamento, primeiro nome, itens resumidos e horários das
etapas, sem nome completo, telefone, endereço ou coordenadas. A tela
`/pedido/:codigo` atualiza automaticamente e calcula a
previsão de 35 a 45 minutos a partir de `criado_em`.
Para Pix pendente, a previsão permanece oculta; depois da confirmação manual,
a janela é calculada a partir de `pagamento_confirmado_em`.

## 8.2 Pix estático

A migration `033_pagamento_pix.sql` adiciona ao pedido `status_pagamento`,
`pagamento_confirmado_em` e `pagamento_confirmado_por`. A evolução é aditiva:
pedidos legados recebem `NAO_APLICAVEL`; novos pedidos Pix são gravados como
`PENDENTE`; os demais permanecem `NAO_APLICAVEL`.

`PIX_COPIA_COLA` e `PIX_RECEBEDOR` ficam somente no ambiente do backend. A rota
pública `/api/loja/pix` expõe esses dois dados operacionais, que já são
necessários para o cliente pagar, sem CPF ou credenciais bancárias. O frontend
gera o QR localmente a partir do payload e oferece o mesmo conteúdo em campo
copiável. Para cada pedido, o backend remove um eventual campo `54` anterior,
insere o total com duas casas decimais e recalcula o CRC16/CCITT-FALSE do
payload. Assim, QR e Copia e Cola abrem no banco com o valor correto, em vez de
R$ 0,00 ou um campo livre. A captura de tela fornecida pelo banco não é
armazenada.

`PATCH /api/pedidos/:id/pagamento/confirmar` exige usuário interno ativo, trava
a linha do pedido, confirma somente pedidos Pix não cancelados e registra
`PAGAMENTO_PIX_CONFIRMADO` na mesma transação. A operação é idempotente. A
máquina de status impede `RECEBIDO → EM_PREPARO` enquanto o pagamento estiver
`PENDENTE`; não existe conciliação automática nem promessa de confirmação por
webhook neste modo estático.

## 9. Dashboard e regime de competência

Todas as fronteiras de data usam `America/Fortaleza`.

O resumo do dia distingue:

* pedidos criados hoje;
* pedidos em aberto por status;
* pedidos entregues hoje;
* faturamento entregue hoje.

O dashboard aceita período inclusivo, com padrão do primeiro dia do mês atual até hoje e máximo de 366 dias. Ele retorna:

* criados, abertos, cancelados, vendas entregues, faturamento e ticket médio;
* série diária com criados, entregues, cancelados e faturamento;
* vendas e faturamento por forma de pagamento.

Receita é reconhecida por `entregue_em`, não por `criado_em`. Logo, um pedido criado ontem e entregue hoje pertence ao faturamento de hoje. Cancelados nunca entram na receita.

## 10. Segurança e concorrência

* checkout público: validação estrita, rate limit e idempotência;
* painel: autenticação, usuário ativo e RBAC;
* preços: somente o backend decide;
* persistência: transação única para pedido, composição e auditoria da criação;
* status: bloqueio de linha, atualização e auditoria compartilham a mesma
  transação;
* dashboard: datas validadas e período limitado;
* SQL: parâmetros posicionais; não há concatenação de entrada nas consultas.

## 11. Tratamento de falhas

| Situação | Comportamento |
| --- | --- |
| Catálogo indisponível ou item inativo | Rejeita cotação/confirmação |
| Cotação divergente | Solicita revisão antes de confirmar |
| Loja fechada | Rejeita somente uma nova confirmação |
| Resposta perdida após `COMMIT` | Reenvio recupera `resposta_checkout` |
| Mesma chave, outra intenção | `409 Conflict` |
| Transição inválida | Requisição inválida |
| Status alterado em paralelo | Conflito, sem sobrescrever estado novo |
| Sessão expirada | Painel encerra a sessão local e exige novo login |
| Payload acima de 50 KB (`413`) | Descarta a tentativa inválida, libera os campos e preserva o carrinho para correção |

## 12. Estratégia de testes

Cobertura automatizada existente:

* `checkout/cotacao.test.js`: cálculo e regras de montagem;
* `checkout/horario.test.js`: calendário e fronteiras do horário;
* `checkout/idempotencia.test.js`: normalização e assinatura;
* `checkout/http.test.js`: contrato HTTP e recuperação idempotente;
* `tests/postgres/idempotencia.concurrent.test.js`: advisory lock e checkout concorrente por duas instâncias reais da API em schema PostgreSQL temporário;
* `tests/postgres/pedidos.routes.test.js`: autenticação, RBAC, transições, entrega e rollback das rotas internas contra PostgreSQL real;
* `pedidos/dashboard.test.js`: período, receita e agregações;
* `pedidos/pagamento.test.js`: confirmação manual, idempotência, validações e rollback da auditoria;
* `config/pix.test.js`: publicação segura da configuração do Pix;
* `frontend/lib/tentativaPedido.test.js`: tentativa pendente e recuperação local.
* `frontend/lib/validacaoPedido.test.js`: limites locais e recuperação após
  `413`, sem transformar falhas temporárias em definitivas.

Para avaliar o fluxo no navegador, use banco e pedidos fictícios próprios:
checkout, acompanhamento, painel, entrega e dashboard. Evidências operacionais
da loja não integram esta edição e não comprovam uma nova implantação.

## 13. Decisões e pendências

1. **Criação interna:** não faz parte do MVP vigente; qualquer inclusão exige nova especificação e contrato próprio.
2. **Horário:** a homologação fica aberta até `05/10/2026 00:00` em Fortaleza.
   Depois do corte, produção respeita diariamente a janela das 17h30 às 23h15,
   inclusive às quartas-feiras. `FORCAR_LOJA_ABERTA_TESTES=true` funciona
   somente fora de `NODE_ENV=production` para facilitar testes locais.
3. **Histórico interno:** filtros por período, número, cliente e operador estão
   disponíveis no painel; o histórico público permanece local ao navegador e
   não expõe pesquisa por telefone ou dados pessoais.

### 13.1 Controle manual de funcionamento

A migration 041 cria a linha única `configuracoes_loja`, cujo
`modo_funcionamento` aceita `AUTOMATICO`, `ABERTA` ou `FECHADA`. A consulta
pública combina esse modo com o calendário, e a confirmação do pedido usa a
mesma função autoritativa. `PATCH /api/admin/loja/status` exige administrador,
persiste a mudança em transação e registra auditoria. O painel atualiza o
contexto compartilhado após a resposta, refletindo a alteração sem aguardar o
próximo intervalo de consulta.

## 14. Localização opcional da entrega

O checkout pode enviar `latitude` e `longitude` numéricas junto ao endereço de
delivery. As duas coordenadas devem estar presentes em conjunto, respeitando
as faixas `[-90, 90]` e `[-180, 180]`. Em retirada, elas são ignoradas.

O endereço textual continua obrigatório: GPS e geocodificação reversa não
informam com confiabilidade número, complemento, bloco ou referência. O
navegador solicita permissão somente após o cliente acionar “Usar minha
localização”; falha ou recusa não bloqueia o pedido. O frontend coleta leituras
recentes por até 15 segundos, prefere a de menor `accuracy`, encerra ao atingir
35 metros e rejeita resultados piores que 120 metros. A leitura aceita é enviada
ao backend para geocodificação reversa; o endereço retornado substitui o campo
textual, que permanece editável e deve ser conferido pelo cliente.

`GET /api/geocodificacao/reversa?latitude=...&longitude=...` funciona como
proxy do provedor configurado em `GEOCODING_URL` (Nominatim/OpenStreetMap por
padrão). A integração identifica a aplicação, mantém cache em memória por 24
horas e serializa consultas externas com intervalo mínimo de um segundo. A tela
exibe a atribuição do OpenStreetMap. Se a conversão falhar, a coordenada pode
continuar anexada, mas o endereço manual permanece obrigatório. O frontend não
conserva a coordenada no histórico local de pedidos, reduzindo retenção
desnecessária de dado preciso.

As coordenadas participam da assinatura idempotente, são persistidas em
`pedidos` e aparecem no painel como link para o Google Maps. A constraint da
migration 030 impede coordenada parcial ou fora da faixa também no banco.

## 15. Telefone, histórico local e taxa do cartão

O campo de telefone apresenta o prefixo visual fixo `+55`; o cliente informa
apenas DDD e número. O frontend normaliza a entrada nacional e envia o telefone
completo ao backend, que continua aceitando o formato legado durante a
transição entre versões.

Após uma confirmação, o navegador conserva até 20 pedidos recentes em
`localStorage`, em ordem decrescente e sem duplicar o mesmo código. A rota
`/meus-pedidos` permite reabrir o acompanhamento desses pedidos no mesmo
aparelho e navegador. Esse recurso não é uma conta de cliente nem substitui o
histórico persistido no PostgreSQL.

Crédito e débito acrescentam R$ 1,00 uma única vez ao pedido. A forma de
pagamento participa da cotação; o backend calcula o total autoritativo e
persiste o acréscimo em `pedidos.taxa_pagamento`. O frontend apenas antecipa a
informação, mostra o total final e exige nova revisão se a cotação divergir.
