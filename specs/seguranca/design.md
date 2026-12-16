# Design: módulo Segurança

> Versão 4.0 — baseline SDD revisada em 27/09/2026.
>
> Deriva de [`requirements.md`](requirements.md). Documenta primeiro a implementação existente e identifica divergências em vez de representar controles planejados como concluídos.

## 1. Cadeia HTTP

Ordem real em `backend/src/app.js`:

```text
requisição
  → config/proxy (IP da borda validado somente no web service público Render;
                  nos demais ambientes, IP do socket)
  → requestContext (X-Request-Id + log de conclusão)
  → Helmet
  → CORS
  → express.json(50 KB, inflate: false)
  → seleção por grupo de rota
      → pública comum: publico (60/min/IP)
      → checkout: criacaoPedido (30/min/IP)
      → login: login (10/15 min/IP)
      → interna: verifyToken → loadUsuario → requireAtivo
                  → autenticado (120/min/usuário) → requireRole
      → validação local
      → operação PostgreSQL
  → fallback 404
  → errorHandler
```

O limitador público não é global: cada perfil protege apenas o grupo de rotas correspondente. Nas rotas internas, autenticação e carga do usuário antecedem o limitador para que a chave primária seja o ID confiável do usuário, com fallback para IP.

## 2. Componentes

| Arquivo | Responsabilidade |
| --- | --- |
| `config/proxy.js` | Identificação do visitante conforme ingresso Render/Cloudflare, sem confiar em XFF externo |
| `middlewares/security.js` | Helmet e CORS |
| `middlewares/rateLimiters.js` | Perfis público, autenticado, checkout e login |
| `middlewares/requestContext.js` | ID de correlação e metadados mínimos da requisição concluída |
| `middlewares/auth.js` | Verificação JWT, carga do usuário e bloqueio de inativo |
| `middlewares/rbac.js` | Autorização por papel |
| `utils/AppError.js` | Erros de aplicação e códigos públicos |
| `middlewares/errorHandler.js` | Serialização e ocultação de falhas internas |
| `utils/auditoria.js` | Inserção parametrizada em `logs_auditoria` |
| `utils/logger.js` | Eventos operacionais JSON para stdout/stderr |
| `config/auth.js` | Segredo, emissor, audiência e validade do JWT |
| `config/db.js` | Pool PostgreSQL e TLS configurável |

## 3. Autenticação consumida

O módulo Autenticação emite JWT HS256 com:

* `sub` igual ao ID do usuário;
* emissor `acai-do-traja-api`;
* audiência `acai-do-traja-painel`;
* expiração configurável, padrão de 8 horas;
* segredo de ao menos 32 caracteres.

Em cada rota protegida:

```text
Authorization: Bearer <jwt>
        ↓
verificar assinatura + issuer + audience + expiração
        ↓
converter sub para inteiro positivo
        ↓
consultar usuário por ID no PostgreSQL
        ↓
verificar ativo e papel atual
```

Como usuário e papel são recarregados, alteração de função ou desativação tem efeito imediato. O logout atual encerra apenas a sessão local; o JWT continua criptograficamente válido até expirar.

## 4. RBAC

`requireRole(...papeisPermitidos)` lê somente `req.usuario.role`. Valores de body, query, params ou headers não participam da decisão.

Matriz vigente:

| Recurso | Público | Atendente | Administrador |
| --- | :---: | :---: | :---: |
| Status e catálogo público | sim | sim | sim |
| Cotação e checkout | sim | sim | sim |
| Pedidos, detalhe e dashboard | não | sim | sim |
| Alterar status comum | não | sim | sim |
| Reabrir cancelado | não | não | sim |
| Catálogo administrativo | não | não | sim |
| Gestão de usuários | não | não | sim |

Proteções concretas:

```text
/api/pedidos
  verifyToken → loadUsuario → requireAtivo
  → limitador autenticado → requireRole("administrador", "atendente")

/api/admin/catalogo
  verifyToken → loadUsuario → requireAtivo
  → limitador autenticado → requireRole("administrador")

/api/usuarios
  verifyToken → loadUsuario → requireAtivo
  → limitador autenticado → requireRole("administrador")
```

## 5. CORS e Helmet

`security.js` cria a lista:

```text
[FRONTEND_URL, ...CORS_ALLOWED_ORIGINS]
  + "http://localhost:5173" somente fora de produção
```

Valores vazios e duplicados são removidos. Em produção, origens locais (`localhost`, `127.0.0.1` e `::1`) são descartadas mesmo que tenham sido configuradas por engano. Uma origem presente é aceita somente se estiver na lista; origem bloqueada segue o tratamento público padronizado com `403 SEM_PERMISSAO`; ausência de `Origin` é aceita. Credenciais CORS estão habilitadas, embora a autenticação use bearer token e não cookie. Os comportamentos por ambiente, origem permitida, bloqueada e ausente possuem teste automatizado.

`helmet()` usa os cabeçalhos padrão da biblioteca. Como o frontend é servido pelo Vercel, cabeçalhos da página estática também precisam ser verificados na configuração de deploy; Helmet protege apenas respostas da API.

## 6. Rate limiting

Perfis implementados com `express-rate-limit`:

| Nome | Janela | Limite | Chave |
| --- | ---: | ---: | --- |
| `publico` | 1 minuto | 60 | IP |
| `autenticado` | 1 minuto | 120 | `req.usuario.id` ou IP |
| `criacaoPedido` | 1 minuto | 30 | IP |
| `login` | 15 minutos | 10 | IP |

Todos retornam JSON com código próprio e headers padronizados. O store padrão fica na memória do processo.

Aplicação atual:

1. `publico` protege health check, status da loja, catálogo público e cotação;
2. `criacaoPedido` protege somente a confirmação do checkout;
3. `login` protege somente a tentativa de autenticação;
4. `autenticado` protege sessão, pedidos, catálogo administrativo e equipe;
5. múltiplas instâncias ainda teriam contadores independentes enquanto o store permanecer em memória.

## 7. Validação e integridade

Não existe biblioteca externa de schema. `utils/validacao.js` centraliza limites e primitivas compartilhadas para textos obrigatórios ou opcionais, e-mail e senha; cada módulo continua responsável por enums, IDs e regras do próprio domínio:

* strings obrigatórias e `trim`;
* enums de papéis, produto, opções, pagamento e status;
* IDs inteiros positivos;
* preços e quantidades;
* e-mail e senha;
* regras de montagem e cotação;
* período do dashboard.

O PostgreSQL complementa com `NOT NULL`, `CHECK`, `UNIQUE`, FKs e transações. `traduzirErroPostgres`, consumido pelo `errorHandler`, converte códigos previsíveis (`23505`, `23503`, `23502`, `23514`, `22001` e `22P02`) em `AppError` público sem revelar constraints ou detalhes do banco.

Integridade financeira é responsabilidade do checkout: catálogo e preços são relidos, o total é recalculado, o hash da cotação é conferido e a confirmação usa transação e idempotência.

## 8. SQL e banco

As consultas revisadas usam placeholders `$1`, `$2`, etc. Trechos de SQL montados por template usam valores internos constantes, não entrada do cliente. A aplicação utiliza um único `pg.Pool`, máximo de 10 conexões, timeout de 10 segundos e TLS quando `DB_SSL=true`.

`config/dbSsl.js` centraliza a política usada pelo pool, migrations, seeds e testes PostgreSQL. Com `DB_SSL_CA` preenchida em PEM, configura `rejectUnauthorized: true`; sem a CA, mantém temporariamente `rejectUnauthorized: false` para compatibilidade. A implementação está pronta, mas a pendência operacional continua até a CA do provedor ser configurada e a conexão publicada ser validada.

O runtime e os comandos administrativos usam credenciais separadas. `config/dbConnection.js` lê `DB_*` para a API e prefere `MIGRATION_DB_*` somente em migrations, seeds e provisionamento. O checkout não executa mais `CREATE SEQUENCE`: a sequência é responsabilidade da migration `018`.

`db/runtime-role.js` provisiona a role fixa `acai_app_runtime`, sem privilégios administrativos, DDL, `DELETE` ou `TRUNCATE`. A role recebe somente conexão, uso de `public`, operações necessárias nas tabelas explícitas, inserção em `logs_auditoria` e uso das sequências. O comando de sincronização deve ser revisto depois de migrations que criem tabelas. A tentativa inicial sem senha foi integralmente revertida pelo Supabase; em 03/10/2026, a auditoria confirmou que a role ainda não existia. A tarefa permanece aberta até criar a role com senha exclusiva, validar seus fluxos e trocar `DB_USER` no Render.

## 9. Auditoria

### 9.1 Estrutura

Migration `011_logs_auditoria.sql`:

| Campo | Uso |
| --- | --- |
| `usuario_id` | ator, nulo quando desconhecido |
| `acao` | evento estável, por exemplo `LOGIN` |
| `entidade`, `entidade_id` | alvo lógico |
| `dados_antes`, `dados_depois` | JSON relevante |
| `criado_em` | instante do evento |

`registrarAuditoria(dados, conn)` aceita conexão opcional, possibilitando executar na transação da mutação.

Antes da persistência, `sanitizarDadosAuditoria(entidade, dados)` aplica uma
allowlist específica para pedidos, usuários, produtos, tamanhos e opções. Chaves
de senha, hash, token, autorização e segredo também são removidas recursivamente.
Entidades sem allowlist não persistem payload arbitrário.

### 9.2 Cobertura real

| Evento | Estado |
| --- | --- |
| `LOGIN` | implementado |
| `LOGIN_FALHA` | implementado, sem e-mail ou senha |
| `USUARIO_CRIADO` e `USUARIO_ALTERADO` | implementados na transação da mutação |
| `PEDIDO_CRIADO` | implementado na transação do checkout, sem dados do cliente |
| `PEDIDO_STATUS_ALTERADO` | implementado na transação da mudança |
| `PEDIDO_CANCELADO` | implementado na transação da mudança |
| `PEDIDO_REABERTO` | implementado na transação da mudança |
| produto/tamanho/opção/preço | implementado por serviços transacionais |

Os chamadores continuam responsáveis por enviar o mínimo necessário, e a
allowlist central funciona como segunda barreira contra dados excessivos.

### 9.3 Retenção e acesso

Os logs são preservados por 365 dias. O comando administrativo
`npm run db:prune-audit` usa as credenciais de migration, apresenta a quantidade
expirada e não altera dados por padrão. O expurgo exige a confirmação explícita
`node src/db/prune-audit.js --confirm=EXPURGAR-AUDITORIA`, executa em transação e
remove apenas registros cujo `criado_em` esteja fora da janela. A API de runtime
continua sem permissão de `DELETE`; consulta direta e expurgo ficam restritos a
quem controla as credenciais administrativas do PostgreSQL.

## 10. Erros

`AppError` representa falhas esperadas. `errorHandler` devolve:

```json
{
  "error": {
    "code": "REQUISICAO_INVALIDA",
    "message": "Mensagem segura."
  }
}
```

JSON malformado retorna `400/JSON_INVALIDO`; corpo acima de 50 KB retorna `413/PAYLOAD_MUITO_GRANDE`. Nenhum dos dois devolve o conteúdo recebido. Erros não mapeados são registrados com rota, método e stack. Em produção, a resposta é sempre `ERRO_INTERNO` com mensagem genérica; fora de produção, inclui `detalheDev`.

Cada requisição recebe um `requestId`: um `X-Request-Id` externo é aceito somente com caracteres seguros e até 100 posições; caso contrário, a API gera UUID. O mesmo valor volta no header da resposta. Ao concluir, a API escreve JSON com evento, ID, método, caminho sem query string, status e duração. Não registra body, headers, token, IP nem dados do cliente. Falhas inesperadas usam o mesmo ID; stack aparece somente fora de produção.

## 11. Segredos e configuração

Arquivos rastreados de exemplo:

* `backend/.env.example`: banco, JWT, CORS e execução;
* `frontend/.env.example`: apenas `VITE_API_URL`.

`.gitignore` cobre `.env` e `.env.local`. O build do frontend não recebe senha do banco nem segredo JWT. `config/auth.js` rejeita segredo ausente ou menor que 32 caracteres quando é utilizado.

Variáveis sensíveis de produção devem ficar no provedor do backend. Valores com prefixo `VITE_` são públicos por natureza e não podem conter segredo.

## 12. Sessão no frontend

O painel guarda o bearer token em armazenamento persistente do navegador sob `acai-do-traja.auth-token`. Qualquer `401` em rota autenticada limpa a sessão local. Sair chama `/api/auth/logout` e remove o token mesmo se a API falhar.

Trade-off atual:

* simplifica o MVP e a persistência do login;
* expõe o token a JavaScript executado na mesma origem em caso de XSS;
* não oferece revogação antes da expiração.

Uma evolução pode adotar cookie `HttpOnly`, token curto com renovação ou versão de sessão no usuário. Isso exige decisão arquitetural e proteção CSRF compatível.

## 13. Testes e verificação

Cobertura existente relevante:

* `config/auth.test.js`: tamanho mínimo do segredo;
* `middlewares/security.test.js`: origens CORS, chamada sem `Origin` e separação entre desenvolvimento e produção;
* `middlewares/rateLimiters.test.js`: limites efetivos e isolamento das chaves por usuário;
* `middlewares/auth.http.test.js`: JWT, usuário atual, RBAC e tentativa de injeção de papel;
* `middlewares/errorHandler.http.test.js`: parser JSON, limite de payload e erro 500 seguro;
* `middlewares/requestContext.test.js`: correlação propagada/gerada e minimização dos metadados HTTP;
* testes de checkout: preço oficial, regras e idempotência;
* testes de catálogo: validação de regras;
* testes de dashboard: períodos e receita.

Existem testes dedicados para autenticação, RBAC, controles HTTP, auditoria, sanitização e rollback. A integração com PostgreSQL real cobre migrations, concorrência, rotas de pedidos e administração do catálogo. Em 03/10/2026, `npm audit` não encontrou vulnerabilidades conhecidas após a atualização compatível de Express e `qs`; evidências específicas do ambiente publicado permanecem etapas separadas.

## 14. Decisões pendentes

1. Definir se o risco do token persistente é aceitável após o MVP.
2. Produzir evidência de HTTPS, privilégios, verificação TLS do banco e configuração do proxy no ambiente publicado.
