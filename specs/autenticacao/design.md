# Design: módulo Autenticação

> Versão 5.0 — baseline SDD revisada em 27/09/2026.
>
> Deriva de [`requirements.md`](requirements.md) e da decisão arquitetural [`../DECISAO_ARQUITETURAL_ATUAL.md`](../DECISAO_ARQUITETURAL_ATUAL.md).

## 1. Arquitetura

```text
Login React
   │ e-mail + senha
   ▼
POST /api/auth/login
   │ PostgreSQL + bcrypt
   ▼
JWT HS256 + usuário público
   │ localStorage + Authorization: Bearer
   ▼
verifyToken → loadUsuario → requireAtivo → requireRole
   │
   ▼
Painel e APIs internas
```

Clientes utilizam checkout convidado e não atravessam esse fluxo.

## 2. Componentes

| Arquivo | Responsabilidade |
| --- | --- |
| `config/auth.js` | Segredo, emissor, audiência e validade do JWT |
| `modules/autenticacao/controller.js` | Login, serialização pública, `/me` e logout |
| `modules/autenticacao/routes.js` | Contratos HTTP de autenticação |
| `middlewares/auth.js` | Verificação do token, carga do usuário e bloqueio de inativo |
| `middlewares/rbac.js` | Papéis permitidos |
| `modules/usuarios/controller.js` | Lista, criação e edição de contas |
| `modules/usuarios/routes.js` | Proteção administrativa da equipe |
| `db/create-admin.js` | Bootstrap do administrador |
| `frontend/pages/painel/Sessao.jsx` | Estado e ciclo de vida da sessão |
| `frontend/pages/painel/Login.jsx` | Formulário de acesso |
| `frontend/pages/painel/EquipeTab.jsx` | Gestão administrativa de contas |

## 3. Modelo de dados

### 3.1 `usuarios`

| Campo | Tipo/regra |
| --- | --- |
| `id` | `SERIAL PRIMARY KEY` |
| `nome` | `VARCHAR(120) NOT NULL` |
| `email` | `VARCHAR(160) NOT NULL`, normalizado pela aplicação e único por `LOWER(email)` |
| `senha_hash` | `VARCHAR(255) NOT NULL` |
| `role` | `administrador` ou `atendente` |
| `ativo` | booleano, padrão verdadeiro |
| `criado_em`, `atualizado_em` | timestamps; atualização por trigger |

Migration `001` cria o modelo completo. Em bancos anteriores, a migration `013` adiciona `senha_hash` se ausente e desativa registros sem credencial. A migration de dados `027` consolida identidades que diferem somente em caixa/espaços, transfere referências de pedidos e auditoria, normaliza e-mails e atribui um marcador não autenticável às contas sem hash. A migration de schema `028` restaura `NOT NULL` e cria o índice único funcional por `LOWER(email)`.

A migration `034` adiciona `troca_senha_obrigatoria BOOLEAN NOT NULL DEFAULT FALSE` sem bloquear contas existentes. A criação administrativa grava `TRUE`; a troca autenticada da própria senha grava o novo bcrypt e `FALSE` na mesma transação. `requireSenhaAtualizada` é aplicado às rotas de pedidos, catálogo e equipe, enquanto `/me`, `/logout` e `/senha` permanecem acessíveis para concluir o primeiro acesso.

### 3.2 Separação de clientes

`clientes` não possui `senha_hash`, `role`, JWT nem acesso ao painel. O telefone identifica o comprador no checkout; o e-mail identifica o funcionário no login. As entidades não devem ser fundidas.

## 4. Bootstrap

Comando:

```text
npm run create-admin
```

Variáveis:

```text
ADMIN_NOME
ADMIN_EMAIL
ADMIN_SENHA
```

O script valida nome, e-mail e senha com as mesmas primitivas da API, gera bcrypt com custo 12 e usa `ON CONFLICT ((LOWER(email)))`. Ele pode reativar e redefinir a senha de um administrador conhecido durante a implantação sem criar outra conta com caixa diferente. As variáveis e o procedimento estão descritos no guia de deploy.

## 5. Login

Contrato:

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "equipe@example.com",
  "senha": "senha-informada"
}
```

Fluxo real:

```text
validar e normalizar e-mail (máximo 160 caracteres) e senha (8 caracteres a 72 bytes)
  → buscar LOWER(email) = LOWER($1)
  → executar uma comparação bcrypt com o hash real ou um hash fictício de custo 12
  → verificar existência do hash, resultado da comparação e estado ativo
  → auditar LOGIN_FALHA em qualquer falha
  → assinar JWT
  → auditar LOGIN
  → retornar token + usuarioPublico
```

`usuarioPublico` inclui somente `id`, `nome`, `email`, `role` e `ativo`.

Todas as falhas de credencial retornam:

```json
{
  "error": {
    "code": "NAO_AUTENTICADO",
    "message": "E-mail ou senha inválidos."
  }
}
```

O limitador do login permite 10 tentativas por IP a cada 15 minutos. Ele é aplicado somente à rota de login; não existe um limitador público global sobrepondo esse perfil.

## 6. JWT

Implementação com `jose` e algoritmo `HS256`:

| Claim/configuração | Valor |
| --- | --- |
| `sub` | ID numérico convertido para string |
| `iss` | `acai-do-traja-api` |
| `aud` | `acai-do-traja-painel` |
| `iat` | instante da emissão |
| `exp` | `AUTH_JWT_EXPIRES_IN`, padrão `8h` |

O payload não carrega papel, nome ou estado. `getJwtSecret()` rejeita segredo ausente ou menor que 32 caracteres.

## 7. Middlewares

### 7.1 `verifyToken`

1. Lê `Authorization`.
2. Aceita somente prefixo `Bearer `.
3. Verifica assinatura, emissor, audiência e expiração.
4. Converte `sub` em inteiro seguro positivo.
5. Define `req.usuarioId`.

Falhas conhecidas ou de `jose` são normalizadas para `401` sem expor a causa criptográfica.

### 7.2 `loadUsuario`

Executa consulta parametrizada por `req.usuarioId` e seleciona apenas:

```text
id, nome, email, role, ativo
```

Usuário inexistente retorna `401`; `senha_hash` não entra em `req.usuario`.

### 7.3 `requireAtivo`

Conta com `ativo = false` recebe `403` e não chega ao controller. Como a conta é relida, o bloqueio vale mesmo para token emitido anteriormente.

### 7.4 `requireRole`

Recebe uma lista variádica de papéis e compara somente `req.usuario.role`. O frontend usa o papel para navegação, mas essa ocultação não participa da autorização.

## 8. Endpoints de sessão

### `GET /api/auth/me`

Pipeline:

```text
verifyToken → loadUsuario → requireAtivo → usuarioPublico
```

É usado na inicialização do painel quando existe token salvo.

### `POST /api/auth/logout`

Executa o mesmo pipeline e retorna `204`. Como JWT é stateless, o backend não mantém sessão nem blacklist; o efeito efetivo é a remoção do token pelo frontend.

## 9. Gestão de usuários

Todas as rotas usam:

```text
rateLimiters.autenticado
→ verifyToken → loadUsuario → requireAtivo
→ requireRole("administrador")
```

### `GET /api/usuarios`

Lista campos públicos, ordenados por nome.

### `POST /api/usuarios`

Valida nome até 120 caracteres, e-mail até 160, senha entre 8 caracteres e 72 bytes e papel; normaliza e-mail; verifica duplicidade; aplica bcrypt com custo 12 e retorna a conta sem hash.

### `PATCH /api/usuarios/:id`

Aceita nome, e-mail, papel e estado. Protege a conta autenticada contra desativação ou troca do próprio papel. Não altera senha.

### `PATCH /api/auth/senha`

Rota autenticada para troca da própria senha. Exige `senha_atual` e `nova_senha`, confirma o hash atual, impede reutilização literal, grava bcrypt com custo 12 e registra `ALTERAR_SENHA` na mesma transação. O frontend encerra a sessão após o sucesso para exigir novo login.

## 10. Frontend

### 10.1 Login

O formulário utiliza `type=email`, `autocomplete=username`, `autocomplete=current-password`, botão para revelar senha, estado de envio e mensagem de erro. Duplo envio é bloqueado enquanto a requisição está em andamento.

### 10.2 Sessão

`SessaoProvider`:

* lê `acai-do-traja.auth-token` do `localStorage`;
* valida token restaurado chamando `/me`;
* conserva em memória o usuário retornado pelo login;
* adiciona callback global para qualquer `401` autenticado;
* limpa token e usuário no encerramento;
* permite tentar novamente quando `/me` falha por rede/servidor.

Se `localStorage` estiver indisponível, o login ainda funciona em memória até a página ser recarregada.

### 10.3 Interface por papel

Atendentes visualizam Pedidos e Dashboard. Administradores também visualizam Catálogo e Equipe. A interface impede que uma aba restrita permaneça selecionada após mudança de papel, mas a API continua sendo a barreira de segurança real.

## 11. Auditoria

Implementado:

* `LOGIN`, com ID do usuário;
* `LOGIN_FALHA`, sem e-mail ou senha.
* `USUARIO_CRIADO`, com nome, papel e estado permitidos pela allowlist;
* `USUARIO_ALTERADO`, com estados anterior e posterior de nome, papel e ativo.

Criação e edição compartilham transação com seus logs. E-mail, senha e hash não
são aceitos pela allowlist da entidade `usuarios`; falha na auditoria reverte a
mutação.

## 12. Segurança e trade-offs

* Mensagem genérica e uma comparação bcrypt por tentativa válida reduzem enumeração direta e diferenças temporais entre usuário inexistente, conta sem hash e senha incorreta. Isso é mitigação, não promessa de tempo constante em toda a pilha.
* Persistência em `localStorage` aumenta o impacto potencial de XSS.
* JWT stateless reduz complexidade, mas impede revogação imediata no logout.
* Desativação e mudança de papel continuam imediatas porque a API consulta o banco.
* O limite de 72 bytes evita truncamento silencioso relevante ao bcrypt, inclusive para caracteres UTF-8 multibyte.
* HTTPS e proteção das variáveis são responsabilidades do deploy.

Qualquer mudança para cookie `HttpOnly`, refresh token ou versão de sessão exige decisão conjunta com o módulo Segurança.

## 13. Estratégia de testes

Existem testes para segredo JWT, login, comparação bcrypt também nas falhas sem hash e respostas equivalentes, emissão e validação dos claims, usuário removido/inativo, atualização de papel, `/me`, logout, RBAC, gestão da equipe, auditoria, rollback, rate limiting e migrations de credenciais em schema temporário de PostgreSQL real. O `SessaoProvider` é montado em jsdom para provar restauração, encerramento por `401`, preservação e retry após falha de rede e funcionamento em memória quando o storage está indisponível.

## 14. Decisões pendentes

1. Definir recuperação administrativa ou por e-mail, caso passe a fazer parte do escopo.
2. Avaliar mitigação de timing no login.
3. Decidir se token persistente e logout sem revogação continuam aceitáveis após o MVP.
