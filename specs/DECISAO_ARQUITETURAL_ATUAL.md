# Decisões arquiteturais vigentes — Açaí do Traja

> Revisão consolidada em 03/10/2026.
>
> Este documento registra decisões transversais. Regras específicas e critérios de aceitação permanecem nos `requirements.md`; implementação e pendências, nos `design.md`. Diários de tarefas da operação original não integram esta edição.

## 1. Separação de fluxos

| Fluxo | Identidade | Objetivo |
| --- | --- | --- |
| Loja pública | Cliente sem login | Montar, cotar e confirmar pedido com baixa fricção |
| Backoffice | Administrador ou atendente autenticado | Operar pedidos e recursos autorizados |

Cliente e usuário interno são entidades diferentes. Clientes não recebem senha, JWT ou papel. O MVP não cria pedidos manualmente pelo backoffice.

## 2. Arquitetura de execução

```text
React PWA no Vercel
        │ HTTPS / JSON
        ▼
API Node.js + Express no Render
        │ pg
        ▼
PostgreSQL no Supabase
```

O frontend não acessa o banco diretamente. Backend e frontend são publicados separadamente e ligados por `VITE_API_URL` e `FRONTEND_URL`.

## 3. Checkout convidado

O checkout ocorre em duas etapas:

```text
POST /api/checkout/cotacao
  → valida catálogo e regras
  → devolve total e cotacao_hash

POST /api/checkout
  → exige Idempotency-Key e cotacao_hash
  → recalcula
  → persiste cliente, pedido, itens e opções em transação
```

Nome e telefone identificam o cliente. Delivery exige endereço; retirada não. PIX, dinheiro, crédito e débito são instruções registradas, não pagamentos processados.

Preços, totais e disponibilidade enviados pelo navegador nunca são autoridade.

## 4. Idempotência

A confirmação associa a chave a uma assinatura normalizada da intenção. Um advisory lock PostgreSQL serializa chaves iguais.

* mesma chave e mesma intenção: retorna a resposta original;
* mesma chave e intenção diferente: conflito;
* recuperação ocorre antes do bloqueio de horário;
* tentativa pendente é preservada no navegador e coordenada entre abas quando possível.

## 5. Catálogo e montagem

Produtos vigentes:

| Tipo | Exibição | Regra principal |
| --- | --- | --- |
| `ACAI_TIGELA` | Traja na tigela | Açaí tradicional ou meio a meio com exatamente um creme por +R$ 2,00 |
| `ACAI_COM_CREME` | Cremes do Traja | Exige `MEIO_A_MEIO` ou `CREME_COMPLETO`; sabores incluídos no tamanho |
| `MELHORADO` | Melhorado | Tamanhos e limites próprios |
| `BROWNIE` | Brownies | Produto simples por sabor, sem opções de montagem |
| `BEBIDA` | Bebidas | Produto simples por item, sem opções de montagem |

Em `ACAI_TIGELA`, `MEIO_A_MEIO` combina 50% açaí e exatamente um creme e
acrescenta R$ 2,00. Em `ACAI_COM_CREME`, o mesmo modo não gera novo acréscimo,
e `CREME_COMPLETO` usa um ou dois sabores incluídos no tamanho. Adicionais pagos
continuam sendo somados.

As opções possuem uma ordem inteira não negativa administrável no painel. O
catálogo público usa essa ordem antes do nome, permitindo organizar também os
acompanhamentos sem alterar seu cadastro.

Cada tamanho possui limites persistidos para frutas, caldas e acompanhamentos. Catálogo público e checkout rejeitam tamanhos ativos com regras incompletas.

## 6. Histórico e preço

O backend calcula a venda usando o catálogo vigente e persiste snapshots de
nome e tipo do produto, tamanho, volume, preço e opções. A leitura histórica não
depende do nome atual no catálogo.

Alteração posterior de preço não recalcula pedido antigo. O faturamento considera apenas `ENTREGUE` e usa `entregue_em`, não a data de criação.

## 7. Status do pedido

```text
Retirada: RECEBIDO → EM_PREPARO → PRONTO ─────────────────→ ENTREGUE
Delivery: RECEBIDO → EM_PREPARO → PRONTO → SAIU_ENTREGA → ENTREGUE
              │             │         │
              └─────────────┴─────────┴→ CANCELADO
                                             │
                                             └→ RECEBIDO (administrador)
```

`SAIU_ENTREGA` existe somente no delivery e não permite cancelamento ou retorno. `ENTREGUE` é terminal. Atualizações usam o status anterior na cláusula `WHERE` para detectar concorrência. Cancelamento e reabertura devem ser auditados.

## 8. Autenticação e autorização

Somente equipe possui conta. Senhas usam bcrypt. Login válido emite JWT HS256 com `sub`, emissor, audiência e expiração.

Pipeline protegido:

```text
verifyToken → loadUsuario → requireAtivo → requireRole
```

O banco é consultado em cada chamada; papel e estado atuais não são confiados ao token ou frontend. Administradores gerenciam catálogo e equipe; atendentes operam pedidos. O logout atual remove o token local, sem revogação no servidor.

## 9. Segurança transversal

Controles atuais:

* Helmet e payload JSON de 50 KB;
* CORS por origem configurada, com rejeição pública `403 SEM_PERMISSAO`;
* rate limiting por perfis;
* queries parametrizadas;
* validação no backend com limites compartilhados para textos, e-mail e senha;
* RBAC;
* transações e constraints;
* idempotência;
* erro público padronizado;
* tradução segura de constraints previsíveis do PostgreSQL;
* tabela e helper de auditoria.

Limitações conhecidas:

* mutações de pedidos, catálogo e equipe possuem auditoria transacional com
  allowlist de campos; consulta e retenção dos logs ainda precisam de política;
* JWT fica em `localStorage` e não possui revogação;
* TLS do PostgreSQL usa `rejectUnauthorized: true` quando `DB_SSL_CA` é fornecida; sem CA, mantém temporariamente `rejectUnauthorized: false` por compatibilidade.

## 10. Banco e evolução

Migrations e seeds possuem tabelas de controle e são executados por filename, em ordem lexical e transação individual. Mudanças de schema são progressivas; não existe rollback automático.

PostgreSQL é a fonte de verdade para catálogo, usuários, pedidos e indicadores. Segredos ficam somente no ambiente do backend.

## 11. Interface

Rotas públicas:

```text
/ → /pedir → /pedir/finalizar → /pedir/confirmado
                                      │
                                      └→ /pedido/:codigo
```

O acompanhamento usa um UUID público não sequencial, atualiza automaticamente e não expõe nome, telefone, endereço, coordenadas ou pagamento do cliente.

Painel:

```text
/painel
  Pedidos | Dashboard | Catálogo* | Equipe*

* administrador
```

O painel é carregado sob demanda. Esconder uma aba melhora a experiência, mas somente a API aplica autorização.

## 12. Regras de mudança

* mudança de comportamento começa no requisito do módulo;
* mudança de contrato atualiza design, tarefas, backend, frontend e testes compatíveis;
* regra transversal atualiza este documento e os módulos impactados;
* tarefa sem evidência permanece pendente;
* documento histórico não substitui a baseline atual.

## 13. Riscos prioritários

1. A homologação de produção permanece aberta somente até o corte automático de 05/10/2026; depois dele, o horário diário das 17h30 às 23h15 é obrigatório. A abertura por `FORCAR_LOJA_ABERTA_TESTES=true` continua limitada a ambientes não produtivos.
2. Consulta e retenção dos logs de auditoria ainda não possuem política operacional.
3. Configuração operacional de HTTPS, proxy, usuário do banco e TLS precisa de evidência de produção.
