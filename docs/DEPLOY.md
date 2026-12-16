# Ambientes e implantação

Esta edição para portfólio começa sem remoto Git, credenciais ou integração com provedores. Os domínios `example.com` são exemplos. A execução local está no [README](../README.md).

## Banco e backend

Use PostgreSQL de desenvolvimento separado. Em `backend/.env`, configure `DB_*`, `AUTH_JWT_SECRET` aleatório com pelo menos 32 caracteres e a origem do frontend. Não reutilize credenciais da loja.

```bash
cd backend
npm ci
npm run migrate
npm run seed
```

Migrations criam o esquema; seeds adicionam catálogo, sem contas ou pedidos. Os runners registram arquivos aplicados em `schema_migrations` e `schema_seeds`. Não apague esses registros para repetir uma carga. Migrations são progressivas, sem rollback automático; em ambientes com dados, faça backup e planeje a restauração.

Para o primeiro administrador, configure temporariamente `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` no ambiente local, execute `npm run create-admin` e remova as três variáveis. Esse comando também redefine a senha e as permissões de uma conta existente com o mesmo e-mail. Não existe senha padrão.

```bash
npm run dev
```

O backend usa `http://localhost:3333`. `GET /api/health` confirma a API e a conexão ao banco.

Fora do horário comercial, `FORCAR_LOJA_ABERTA_TESTES=true` permite testar o checkout somente em desenvolvimento. Em produção essa opção é ignorada.

## Permissões na implantação

Use credenciais administrativas apenas para migrations, seeds e provisionamento, por meio de `MIGRATION_DB_*` em um ambiente controlado. O serviço web deve receber somente a role restrita da aplicação em `DB_USER`/`DB_PASSWORD`.

Depois das migrations, configure temporariamente `RUNTIME_DB_PASSWORD` com senha exclusiva de pelo menos 24 caracteres e execute com as credenciais administrativas:

```bash
npm run db:create-runtime-role
npm run db:audit-runtime-role
npm run db:test-runtime-role
```

A role `acai_app_runtime` não recebe superuser, DDL, DELETE, TRUNCATE ou acesso às tabelas de controle. Após migrations que criem tabelas, revise a allowlist de `src/db/runtime-role.js` e execute `npm run db:sync-runtime-grants`. Não copie `MIGRATION_DB_*` nem `RUNTIME_DB_PASSWORD` para o serviço web.

Para PostgreSQL remoto, use `DB_SSL=true` e configure `DB_SSL_CA` com a CA fornecida pelo provedor. Com CA, o código verifica o certificado. Sem CA, existe um fallback de compatibilidade sem validação do certificado; essa configuração não deve ser considerada pronta para produção.

No pooler Supabase, preserve o sufixo do projeto ao configurar a role (`acai_app_runtime.<project-ref>`). O frontend não precisa de URL, chave anon ou service-role do Supabase. Revise separadamente a Data API e os grants de `anon`/`authenticated`; o backend utiliza conexão PostgreSQL própria.

## Frontend e origens

Copie `frontend/.env.example` para `.env`. `VITE_API_URL` é pública e deve apontar para sua API local ou de demonstração.

```bash
cd frontend
npm ci
npm run dev
```

Antes de uma futura implantação, configure seus próprios valores:

| Configuração | Exemplo |
| --- | --- |
| API no build do frontend | `VITE_API_URL=https://api.example.com` |
| Origem principal no backend | `FRONTEND_URL=https://loja.example.com` |
| Outras origens explícitas | `CORS_ALLOWED_ORIGINS=https://preview.example.com` |

Não autorize curingas de previews. Nunca coloque senha, segredo JWT ou credencial administrativa em `VITE_*`. Contatos fictícios ficam em `frontend/src/config/loja.js`. O Pix é opcional: `PIX_COPIA_COLA` e `PIX_RECEBEDOR` ficam vazios por padrão; não use dados bancários reais em demonstrações.

## Provedores compatíveis

| Serviço | Diretório | Instalação | Execução/saída |
| --- | --- | --- | --- |
| API Node.js no Render | `backend` | `npm ci` | `npm start`, health `/api/health` |
| Frontend estático no Vercel | `frontend` | `npm ci` | `npm run build`, saída `dist` |

`frontend/vercel.json` inclui os rewrites da SPA e cabeçalhos contra incorporação em iframe. Esta cópia não cria serviços nem publica automaticamente; conectá-la a um provedor exige configurar uma nova aplicação e suas variáveis.

No web service público do Render, `RENDER=true` e `RENDER_SERVICE_TYPE=web` são variáveis automáticas. Nesse ambiente, o backend valida e usa `CF-Connecting-IP`, fornecido pelo ingresso gerenciado Render/Cloudflare. Fora dele, cabeçalhos de IP são ignorados. Cabeçalho ausente/inválido conserva o endereço do socket. Não simule essas variáveis em outro provedor nem exponha uma porta que contorne o ingresso público. [Contrato de ingresso do Render](https://render.com/articles/host-pocketbase-on-render).

Os contadores de requisições ficam em memória: mantenha uma instância. Uma implantação com múltiplas instâncias exige store compartilhado. Ao mudar de proxy/provedor, revalide a identificação do visitante.

## Conferência antes de liberar um ambiente

Execute os testes do README, revise o bundle do frontend e confirme HTTPS, CORS, TLS/CA, role restrita e identificação do visitante. Use apenas banco e pedidos fictícios na demonstração. Impressão exige a [configuração da estação](IMPRIME-PEDIDOS.md) e um teste físico.

Defina retenção e backups próprios. O comando `npm run db:prune-audit` mostra uma prévia; a exclusão exige a confirmação explícita documentada no script. O serviço web não deve receber DELETE em auditoria.
