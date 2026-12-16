# Requisitos: módulo Autenticação

> Versão 5.1 — baseline SDD revisada em 03/10/2026.
>
> Este módulo atende exclusivamente o backoffice. Clientes compram como convidados e não possuem senha, papel ou acesso ao painel. Controles transversais estão em [`../seguranca/requirements.md`](../seguranca/requirements.md).

## 1. Objetivo

Permitir que administradores e atendentes entrem no painel com e-mail e senha, mantendo identidade, papel e estado da conta sob autoridade do backend e do PostgreSQL.

## 2. Escopo vigente

Incluído:

* login próprio com e-mail e senha;
* senha armazenada como hash bcrypt;
* JWT bearer com expiração;
* consulta do usuário atual;
* verificação do usuário e de seu estado a cada chamada protegida;
* logout local;
* criação, listagem e edição de usuários pelo administrador;
* bootstrap do primeiro administrador por comando;
* bloqueio de autodesativação e autorrebaixamento;
* interface de login e gestão de equipe.
* troca da própria senha mediante confirmação da senha atual.

Fora do escopo vigente:

* conta ou login para clientes;
* Google, Supabase, Firebase ou outro provedor de identidade;
* recuperação de senha por e-mail;
* MFA;
* refresh token;
* revogação centralizada de JWT;

## 3. Atores

| Ator | Capacidades |
| --- | --- |
| Cliente | Nenhuma capacidade neste módulo; utiliza checkout convidado |
| Atendente | Entrar no painel e acessar recursos operacionais autorizados |
| Administrador | Entrar no painel e também gerenciar equipe |
| Operador de implantação | Criar ou recuperar o primeiro administrador via CLI e variáveis de ambiente |

## 4. Regras de negócio

### 4.1 Credenciais

* O identificador de login é o e-mail, normalizado com `trim`, caixa baixa, formato válido e no máximo 160 caracteres antes da consulta.
* Novas contas exigem nome com até 120 caracteres, e-mail válido, senha com pelo menos 8 caracteres e no máximo 72 bytes UTF-8, além de papel válido.
* Papéis possíveis: `administrador` e `atendente`.
* A senha é transformada com bcrypt, custo 12, antes de qualquer persistência.
* Senha e `senha_hash` nunca são retornados ao frontend nem gravados na auditoria.
* Usuário inexistente, senha incorreta, conta sem hash ou conta inativa recebem a mesma resposta: “E-mail ou senha inválidos.”
* Login não cria conta automaticamente.

### 4.2 Token

* Após credenciais válidas, o backend emite JWT HS256.
* O `sub` contém somente o ID do usuário; papel e estado não são usados a partir do token.
* O token possui emissor, audiência, instante de emissão e expiração.
* A validade padrão é 8 horas e pode ser configurada por `AUTH_JWT_EXPIRES_IN`.
* A assinatura usa `AUTH_JWT_SECRET` com ao menos 32 caracteres.

### 4.3 Rotas protegidas

O pipeline obrigatório é:

```text
verifyToken → loadUsuario → requireAtivo → requireRole, quando aplicável
```

* Token ausente, inválido, expirado ou com `sub` inválido retorna `401`.
* Usuário removido após emissão do token retorna `401`.
* Usuário inativo retorna `403`.
* O usuário é relido do banco em cada chamada; mudanças de papel ou estado têm efeito imediato.

### 4.4 Sessão no frontend

* O painel envia o JWT no header `Authorization: Bearer`.
* O token atual é persistido no `localStorage` para sobreviver à recarga.
* Ao iniciar com token salvo, o frontend chama `/api/auth/me` antes de liberar o painel.
* Qualquer `401` autenticado remove a sessão local e conduz a novo login.
* Logout chama o backend e limpa a sessão local mesmo se a chamada falhar.
* No modelo atual, logout não revoga o JWT no servidor; ele continua válido até expirar.

### 4.5 Gestão da equipe

* Somente administrador lista, cria e altera usuários.
* A API nunca retorna `senha_hash`.
* Criação recebe a senha inicial e persiste somente seu hash.
* A senha definida pelo administrador é provisória; a nova conta deve
  substituí-la no primeiro acesso antes de usar as rotas internas.
* Contas existentes e o administrador criado pelo bootstrap não são marcados
  retroativamente para troca obrigatória.
* Edição permite nome, e-mail, papel e estado ativo.
* O administrador autenticado não pode desativar nem retirar o próprio papel administrativo.
* Não existe exclusão física de usuário pela API.
* Alterações de conta devem ser auditadas.

### 4.6 Bootstrap e legado

* O primeiro administrador é criado ou atualizado por `npm run create-admin` usando `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA`.
* A senha de bootstrap deve ter ao menos 8 caracteres e no máximo 72 bytes UTF-8; ela é persistida como bcrypt.
* Contas legadas sem hash são desativadas e recebem um marcador não autenticável; seus registros históricos são preservados.
* Contas cujo e-mail difere apenas em caixa ou espaços são consolidadas antes da criação do índice único por `LOWER(email)`; referências de pedidos e auditoria migram para a conta canônica.
* Após o saneamento, o banco garante `senha_hash NOT NULL` e unicidade case-insensitive de e-mail.

## 5. Endpoints

| Método | Rota | Acesso | Resultado |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Público, limitado por IP | JWT e usuário público |
| `GET` | `/api/auth/me` | Usuário ativo | Usuário atual do banco |
| `POST` | `/api/auth/logout` | Usuário ativo | `204`, encerramento local |
| `GET` | `/api/usuarios` | Administrador | Lista sem hashes |
| `POST` | `/api/usuarios` | Administrador | Cria conta interna |
| `PATCH` | `/api/usuarios/:id` | Administrador | Atualiza nome, e-mail, papel e/ou estado |

## 6. Requisitos funcionais

* **RF-AUTH-001:** autenticar usuário interno por e-mail e senha.
* **RF-AUTH-002:** comparar senha com hash bcrypt e usar mensagem genérica em qualquer credencial inválida.
* **RF-AUTH-003:** emitir JWT com identidade mínima e validade controlada.
* **RF-AUTH-004:** impedir acesso de usuário inativo, inclusive com token anteriormente válido.
* **RF-AUTH-005:** validar token e carregar o usuário atual do banco em cada rota protegida.
* **RF-AUTH-006:** disponibilizar `/api/auth/me` sem campos secretos.
* **RF-AUTH-007:** permitir encerramento da sessão local por `/api/auth/logout`.
* **RF-AUTH-008:** permitir que apenas administradores listem, criem e atualizem usuários.
* **RF-AUTH-009:** impedir autodesativação e autorrebaixamento administrativo.
* **RF-AUTH-010:** permitir bootstrap seguro do primeiro administrador.
* **RF-AUTH-011:** manter clientes fora do domínio de autenticação interna.
* **RF-AUTH-012:** refletir imediatamente mudanças de papel e estado nas chamadas seguintes.
* **RF-AUTH-013:** registrar auditoria de login e mutações da equipe.
* **RF-AUTH-014:** permitir que um usuário ativo altere a própria senha após confirmar a senha atual, encerrando a sessão local ao concluir.
* **RF-AUTH-015:** marcar novas contas da equipe para troca obrigatória da senha provisória e bloquear as demais rotas internas até a substituição.

## 7. Requisitos não funcionais

* **RNF-AUTH-001 — Hash:** usar bcrypt com fator de custo 12 ou decisão superior registrada.
* **RNF-AUTH-002 — Sigilo:** senha, hash, segredo JWT e token não aparecem em respostas ou logs.
* **RNF-AUTH-003 — Anti-enumeração:** falhas de login compartilham status e mensagem e executam uma comparação bcrypt, usando hash fictício de custo 12 quando não existe hash real, para reduzir diferenças temporais observáveis.
* **RNF-AUTH-004 — Abuso:** login aceita no máximo 10 tentativas em 15 minutos por IP.
* **RNF-AUTH-005 — Transporte:** credenciais e bearer token trafegam somente por HTTPS em produção.
* **RNF-AUTH-006 — Atualidade:** papel e estado vêm do banco, não do token ou frontend.
* **RNF-AUTH-007 — Validação:** e-mail, senha, IDs e campos de alteração devem possuir formatos e limites explícitos.
* **RNF-AUTH-008 — Acessibilidade:** formulário associa rótulos, usa autocomplete adequado e informa carregamento/erros.

## 8. Critérios de aceitação

1. Conta ativa com senha correta recebe JWT e dados públicos.
2. E-mail inexistente, senha incorreta, conta inativa ou sem hash recebem o mesmo `401`.
3. Token ausente, adulterado, expirado, com emissor/audiência incorretos ou `sub` inválido recebe `401`.
4. Desativar uma conta bloqueia sua próxima chamada protegida sem esperar o JWT expirar.
5. Alterar um papel muda as permissões na próxima chamada.
6. `/api/auth/me` e `/api/usuarios` nunca contêm `senha_hash`.
7. Atendente não acessa gestão da equipe.
8. Administrador não consegue desativar ou rebaixar a própria conta.
9. Logout remove o token do navegador mesmo com backend indisponível.
10. Cliente conclui pedido sem participar deste fluxo.
11. A troca de senha exige a senha atual correta, uma nova senha válida e diferente, grava somente bcrypt e exige novo login.
12. Uma conta recém-criada consegue acessar `/me`, `/logout` e `/senha`, mas recebe `403` nas demais rotas internas até trocar a senha provisória.

## 9. Lacunas conhecidas

* logout não revoga JWT e o token fica acessível ao JavaScript via `localStorage`;
* não há redefinição ou recuperação de senha por e-mail; a troca autenticada da própria senha está disponível;
* HTTPS permanece uma responsabilidade verificável do ambiente de produção.
