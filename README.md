# Açaí do Traja

Sistema web de delivery e gestão de pedidos, desenvolvido por **Huan Bernardes** para uma loja de açaí, com **Spec-Driven Development (SDD)**.

Esta é a edição para portfólio: código completo, contatos de exemplo e histórico iniciado nesta versão. A operação da loja e seu histórico permanecem em um repositório separado. Esta cópia não inclui credenciais, banco de clientes nem conexão configurada com a operação real.

O cliente monta e acompanha o pedido sem criar conta. A equipe opera pedidos, catálogo, promoções e usuários em um painel com permissões de administrador e atendente.

## Funcionalidades

- Cardápio responsivo, montagem por tamanho e regras de acompanhamentos.
- Carrinho, entrega ou retirada e cotação de preços calculada pela API.
- Combos e cupons com validação no backend.
- Checkout com transação e idempotência para evitar pedidos duplicados.
- Acompanhamento por código aleatório e histórico local no navegador.
- Painel de pedidos, dashboard, catálogo, promoções e equipe.
- Comanda de 80 mm e impressão automática em estação configurada.

O sistema registra a forma de pagamento e exibe instruções de Pix; não processa nem concilia pagamentos online.

## Arquitetura

```mermaid
flowchart LR
    A[React · Vite · Tailwind] -->|HTTPS / JSON| B[Node.js · Express]
    B -->|pg / TLS| C[(PostgreSQL)]
```

O frontend é estático; a API acessa o PostgreSQL. A arquitetura foi utilizada com Vercel, Render e Supabase, mas a execução local não exige conta nesses serviços. O navegador se comunica apenas com a API.

Decisões técnicas demonstradas no projeto:

- Separação entre loja pública e painel autenticado com JWT, bcrypt e RBAC.
- Revalidação de preços e disponibilidade no servidor antes da confirmação.
- Persistência transacional, controle de concorrência e snapshots do pedido.
- Migrations, seeds e testes unitários, de componentes e de integração.
- Requisitos e decisões rastreáveis nos documentos de SDD.

## Executar localmente

Use **Node.js 24** e um PostgreSQL de desenvolvimento. Os exemplos de ambiente contêm somente os nomes das variáveis; crie suas próprias credenciais locais.

### Backend

Copie `backend/.env.example` para `backend/.env`. Configure `DB_*` e gere um `AUTH_JWT_SECRET` aleatório de pelo menos 32 caracteres.

```bash
cd backend
npm ci
npm run migrate
npm run seed
```

Para criar a primeira conta, configure temporariamente `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` no ambiente local:

```bash
npm run create-admin
npm run dev
```

Remova as variáveis `ADMIN_*` após criar a conta. Não existe senha administrativa padrão. A API usa `http://localhost:3333` por padrão.

### Frontend

Copie `frontend/.env.example` para `frontend/.env`; o único valor necessário é `VITE_API_URL=http://localhost:3333`.

```bash
cd frontend
npm ci
npm run dev
```

Acesse `http://localhost:5173`. As telas principais são `/`, `/pedir`, `/pedido/:codigo` e `/painel`.

## Verificações

```bash
# Em backend/
npm test

# Em frontend/
npm test
npm run test:components
npm run lint
npm run build
```

Os testes PostgreSQL usam `npm run test:postgres` no backend e exigem banco de teste e configuração próprios. Consulte os testes e o [guia de publicação](docs/DEPLOY.md) antes de executar comandos de banco. Para demonstrações, utilize dados fictícios em uma instalação separada da loja.

## Segurança e dados

- Variáveis `VITE_*` são públicas no bundle: use apenas a URL da API. Senhas, JWT secret e credenciais administrativas pertencem exclusivamente ao backend.
- O token de sessão da equipe é uma credencial individual usada pelo navegador para acessar o painel; ele não substitui nem revela o segredo que assina os JWTs.
- `.env`, certificados, backups e relatórios locais estão ignorados pelo Git. Os modelos `.env.example` devem permanecer sem valores reais.
- Dados de pedidos, arquivos exportados e capturas do painel não devem ser usados como dados de demonstração públicos.
- O histórico desta edição começa na cópia revisada; os commits da operação original não foram importados.
- Contatos e endereço em `frontend/src/config/loja.js` são fictícios. Os seeds contêm catálogo; contas e pedidos de demonstração devem ser criados somente no banco local.

O projeto possui testes para autenticação, preços, idempotência, concorrência, promoções, entradas HTTP e limites de requisições. Isso não é uma certificação de segurança. Qualquer implantação exige revisão das próprias credenciais, TLS, origens CORS e ingresso de rede. No Render, a identificação do visitante depende do ingresso público gerenciado; outros provedores exigem configuração própria.

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [Escopo](ESCOPO.md) | Objetivos, atores e limites do produto |
| [Arquitetura](specs/DECISAO_ARQUITETURAL_ATUAL.md) | Decisões e contratos entre os módulos |
| [Especificações](specs/) | Requisitos, design e tarefas por módulo |
| [Publicação](docs/DEPLOY.md) | Ambientes, banco e operação |
| [Impressão](docs/IMPRIME-PEDIDOS.md) | Configuração da estação de comandas |
| [Privacidade](docs/PRIVACIDADE-E-TERMOS.md) | Dados tratados e pendências operacionais |

A documentação técnica e os testes fazem parte do projeto. Requisitos e design foram mantidos; relatórios de produção, capturas operacionais e diários de tarefas não integram esta edição. Os documentos de SDD registram a evolução do produto; o código e os testes definem o comportamento entregue.
