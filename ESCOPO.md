# Escopo do MVP — Açaí do Traja

> Baseline global revisada em 27/09/2026.
>
> Este documento delimita o produto. Regras detalhadas pertencem aos módulos de `specs/`.

## 1. Contexto

O Açaí do Traja precisa receber pedidos sem cadastro obrigatório e operar a produção em um painel simples. O projeto também demonstra SDD de ponta a ponta, mantendo requisitos, design, tarefas, implementação e testes rastreáveis.

O software é acadêmico, mas foi construído para uso comercial real; portanto integridade financeira, segurança e histórico não são tratados como simulação descartável.

## 2. Objetivos do MVP

1. Permitir que o cliente encontre, monte, cote e confirme um produto pelo celular.
2. Impedir preço manipulado e pedido duplicado.
3. Dar à equipe uma fila operacional até a entrega.
4. Permitir ao administrador manter catálogo e equipe.
5. Exibir indicadores baseados em vendas entregues.
6. Demonstrar aplicação prática de SDD com PostgreSQL, API e frontend separados.

## 3. Atores

| Ator | Responsabilidade |
| --- | --- |
| Cliente | Montar e confirmar pedido sem conta |
| Atendente | Operar pedidos e consultar indicadores |
| Administrador | Operar pedidos, catálogo, preços e equipe |
| Operador de implantação | Banco, migrations, secrets, bootstrap e publicação |

Cliente e usuário interno são entidades distintas.

## 4. Módulos SDD

| Módulo | Responsabilidade | Documentos |
| --- | --- | --- |
| Autenticação | Login, JWT, sessão e contas internas | `requirements`, `design` |
| Produtos | Produtos, tamanhos, opções, preços e regras de montagem | `requirements`, `design` |
| Pedidos | Cotação, checkout, idempotência, status e dashboard | `requirements`, `design` |
| Promoções | Combos, cupons, campanhas e composição de descontos | `requirements`, `design` |
| Segurança | CORS, Helmet, RBAC, rate limiting, erros, segredos e auditoria | `requirements`, `design` |

Dashboard permanece em Pedidos porque é uma projeção da venda. Gestão de usuários permanece entre Autenticação e Segurança. Não existe módulo independente de Clientes neste MVP.

## 5. Escopo funcional incluído

### 5.1 Experiência pública

* landing page institucional;
* cardápio responsivo;
* produtos Traja na tigela, Cremes do Traja, Melhorado, Brownies e Bebidas;
* tamanhos, frutas, caldas, acompanhamentos e adicionais;
* regras e limites configurados por tamanho;
* carrinho editável;
* cotação oficial pelo backend;
* combos automáticos, cupons e ofertas destacadas;
* checkout sem conta;
* delivery e retirada no balcão;
* PIX, dinheiro, crédito e débito como formas informadas, com acréscimo fixo nos cartões;
* troco para dinheiro;
* confirmação, histórico local dos pedidos recentes e repetição do último pedido;
* contato por WhatsApp.

### 5.2 Operação interna

* login de administrador e atendente;
* fila de pedidos novos, em preparo e prontos;
* comanda térmica e impressão automática em estação configurada;
* entrega, cancelamento e reabertura administrativa;
* detalhe da montagem e informações do cliente;
* dashboard diário e por período;
* faturamento contabilizado somente na entrega;
* catálogo administrativo;
* gestão de usuários internos.

### 5.3 Infraestrutura e qualidade

* PostgreSQL com migrations e seeds controlados;
* API Express separada;
* PWA React estática;
* autenticação JWT e bcrypt;
* RBAC;
* idempotência transacional;
* testes automatizados unitários e de integração isolada;
* documentação SDD modular.

## 6. Fora do escopo atual

* processamento de pagamento online ou conciliação financeira;
* integração direta com adquirente, PIX automático ou emissão fiscal;
* aplicativo nativo;
* rastreamento do entregador e cálculo geográfico de frete;
* estoque e baixa de insumos;
* fidelidade, desconto de primeira compra e campanhas segmentadas por cliente;
* roleta de ofertas;
* conta, senha ou portal do cliente;
* recuperação de senha por e-mail e MFA da equipe;
* criação manual de pedidos pelo painel;
* múltiplas lojas ou franquias;
* relatórios contábeis avançados;
* integração oficial com API do WhatsApp;
* RLS como mecanismo principal de autorização.

O sistema já abre conversas do WhatsApp, mas isso não equivale a integração com a API oficial. Ele registra pagamento, mas não movimenta dinheiro.

## 7. Stack e implantação

| Camada | Decisão |
| --- | --- |
| Frontend | React + Vite + Tailwind, publicado no Vercel |
| Backend | Node.js + Express publicado no Render |
| Banco | PostgreSQL do Supabase, acessado somente pelo backend |
| Autenticação | E-mail/senha, bcrypt e JWT próprio |
| Autorização | RBAC no backend |
| Versionamento | Git + GitHub |

Firebase, Supabase e Google Login foram considerados em versões anteriores, mas não pertencem à arquitetura vigente.

## 8. Navegação entregue

### Público

```text
Landing → Cardápio → Finalização → Confirmação
```

### Painel

```text
Pedidos | Dashboard | Catálogo* | Equipe*

* somente administrador
```

Atendentes não recebem navegação para catálogo e equipe, e as APIs também bloqueiam esses acessos.

## 9. Regras arquiteturais globais

* frontend nunca é fonte de verdade para preço, papel ou status;
* cliente não precisa de autenticação;
* usuário interno é relido do banco em cada rota protegida;
* pedido só é criado pelo checkout público no MVP;
* cotação precede confirmação;
* confirmação usa transação e `Idempotency-Key`;
* histórico usa snapshots da venda;
* receita é reconhecida em `entregue_em`;
* mudanças críticas devem ser auditadas;
* alterações funcionais começam pela especificação.

## 10. Critérios globais de sucesso

* cliente conclui uma compra válida sem cadastro;
* adulterar preços no navegador não muda a cobrança calculada;
* reenvio da mesma intenção não duplica pedido;
* equipe acompanha o pedido até a entrega;
* atendente não acessa operações administrativas;
* administrador mantém catálogo e equipe;
* faturamento exclui abertos e cancelados;
* documentação e código descrevem os mesmos contratos.

## 11. Estado e próximos incrementos

O núcleo está implementado, mas o MVP não deve ser declarado encerrado apenas porque compila. As prioridades transversais registradas nos módulos são:

1. definir consulta e retenção dos logs de auditoria;
2. concluir a documentação das variáveis e da cadeia de proxies do ambiente publicado;
3. ampliar a validação automatizada de acessibilidade e regressão visual;
4. ~~zerar os dados de homologação antes da entrega operacional;~~ concluído em
   04/10/2026 com o comando protegido `db:reset-homologacao`: 52 pedidos e
   suas composições foram removidos, a numeração pública voltou a `PED-0001`
   e catálogo, usuários, clientes, auditoria e migrations foram preservados;
5. observar o corte automático da homologação aberta em 05/10/2026, quando
   passa a valer diariamente o horário das 17h30 às 23h15.

## 12. Controle de mudança SDD

Para toda mudança de regra:

1. atualizar o `requirements.md` do módulo;
2. atualizar contratos e decisões no `design.md`;
3. criar ou ajustar tarefas rastreáveis;
4. implementar migration/backend/frontend;
5. criar testes correspondentes;
6. validar e registrar evidência;
7. atualizar documentos globais somente se o escopo ou arquitetura transversal mudou.
