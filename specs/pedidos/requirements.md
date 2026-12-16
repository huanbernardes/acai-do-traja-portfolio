# Requisitos: módulo Pedidos

> Versão 4.2 — Pix estático especificado em 03/10/2026.
>
> Fonte de verdade funcional para checkout, operação dos pedidos e indicadores de vendas. Este documento descreve o produto vigente e separa requisitos atendidos de evoluções planejadas.

## 1. Objetivo

Permitir que o cliente monte e confirme um pedido sem cadastro, com cálculo confiável no backend, e que a equipe acompanhe esse pedido até a entrega. O módulo também deve oferecer indicadores operacionais e financeiros baseados nos pedidos persistidos.

## 2. Escopo vigente

Incluído:

* cotação pública antes da confirmação;
* checkout convidado com identificação por telefone;
* delivery ou retirada no balcão;
* PIX, dinheiro, cartão de crédito e cartão de débito;
* informação de troco para pagamentos em dinheiro;
* proteção contra pedidos duplicados;
* consulta e movimentação de pedidos no painel interno;
* cancelamento e reabertura administrativa;
* resumo diário e dashboard por período;
* repetição do último pedido armazenado no navegador do cliente.
* acompanhamento público por código aleatório, sem exposição de dados pessoais;
* impressão de comanda interna para produção e entrega, identificada como não fiscal.
* pagamento por Pix estático com QR Code, Copia e Cola e confirmação manual pela equipe.

Fora do escopo vigente:

* criação manual de pedidos pelo backoffice;
* pagamento processado ou conciliado automaticamente dentro da aplicação;
* rastreamento do entregador em tempo real;
* busca histórica avançada por cliente, número ou operador;
* impressão fiscal.

## 3. Atores

| Ator | Capacidades |
| --- | --- |
| Cliente | Cotar e confirmar pedido sem login; acompanhar por código aleatório; consultar a confirmação local; repetir o último pedido |
| Atendente | Consultar pedidos e executar transições operacionais permitidas |
| Administrador | Mesmas capacidades do atendente e reabertura de pedido cancelado |
| Sistema | Recalcular valores, validar regras, impedir duplicação e gerar indicadores |

## 4. Regras de negócio

### 4.1 Cotação e preço

* O frontend envia identificadores, quantidades, modo de montagem e observação; preço e total exibidos no cliente não são fonte de verdade.
* O backend consulta o catálogo ativo, valida os limites de montagem e recalcula cada item.
* A cotação devolve o total e um `cotacao_hash` que representa a composição validada.
* A confirmação só pode prosseguir quando o hash recebido ainda corresponde à cotação recalculada.
* A quantidade de um item multiplica seu subtotal; as regras especiais de creme seguem a especificação de Produtos.

### 4.2 Cliente, entrega e pagamento

* Nome e telefone são obrigatórios no checkout; o nome aceita até 120 caracteres e a representação do telefone até 30.
* O telefone é normalizado para somente dígitos e deve possuir entre 10 e 15 dígitos.
* O cliente é localizado pelo telefone; seus dados cadastrais podem ser atualizados, mas o pedido preserva snapshots do nome e telefone usados na compra.
* Em `DELIVERY`, o endereço é obrigatório e aceita até 500 caracteres. Em `RETIRADA`, endereço de entrega não é exigido nem persistido.
* A observação de cada item é opcional e aceita até 250 caracteres.
* Formas aceitas: `PIX`, `DINHEIRO`, `CARTAO_CREDITO` e `CARTAO_DEBITO`.
* `troco_para` só pode ser informado em dinheiro, deve ser positivo e maior que o total do pedido.
* Para `PIX`, o pedido nasce com pagamento `PENDENTE`; o QR é gerado no navegador a partir do código Pix Copia e Cola configurado no backend.
* A tela deve mostrar o valor exato do pedido, o recebedor, QR Code, código copiável e orientação para conferir o valor no aplicativo bancário.
* O QR Code e o Copia e Cola devem incluir o total do pedido no campo de valor do payload Pix; o cliente não deve precisar digitar nem escolher outro valor.
* O Pix estático não confirma pagamento automaticamente. Um atendente ou administrador deve conferir o recebimento e confirmar manualmente no painel.
* Um pedido com Pix pendente pode avançar para preparo; a mudança de etapa não confirma o pagamento. A confirmação do Pix permanece manual e independente.
* A previsão não deve ser prometida enquanto o Pix estiver pendente; após a confirmação, sua janela começa em `pagamento_confirmado_em`.
* Pagamentos que não são Pix usam `NAO_APLICAVEL`; pedidos antigos preservam esse estado para não terem o fluxo alterado retroativamente.
* A configuração pública nunca deve incluir CPF, senha bancária ou qualquer credencial; somente o payload Pix e o nome de exibição do recebedor.

### 4.3 Funcionamento da loja

* O horário comercial definido é diário, das 17h30 às 23h15, no fuso `America/Fortaleza`, inclusive às quartas-feiras.
* O administrador pode abrir ou fechar manualmente a loja e depois restaurar o
  modo automático; o modo manual prevalece sobre o horário até ser alterado.
* Para o aceite final, a homologação permanece aberta até `05/10/2026 00:00` no fuso da loja; depois desse instante a janela comercial é aplicada automaticamente também em produção.
* A cotação pode ser consultada fora do horário, mas um novo pedido não deve ser confirmado quando a loja estiver fechada.
* Uma recuperação idempotente de pedido já confirmado deve continuar disponível, mesmo se a loja fechar entre a tentativa original e a recuperação.

### 4.4 Idempotência

* Toda confirmação exige o header `Idempotency-Key`, com até 64 caracteres.
* Uma chave identifica uma única intenção normalizada de compra.
* Repetir a mesma chave com a mesma intenção retorna o pedido original e não cria outro.
* Reutilizar a chave com dados diferentes gera conflito.
* A proteção deve funcionar em duplo clique, recarregamento, perda de resposta e concorrência entre abas.

### 4.5 Identificação e snapshots

* O número público segue o formato sequencial `PED-0001`.
* O pedido registra a origem `CHECKOUT` e não exige `usuario_id` na criação pública.
* O pedido preserva snapshots de cliente, tamanho, volume, preço e opções escolhidas.
* O histórico financeiro deve usar snapshots e nunca recalcular uma venda antiga com preços atuais.
* O nome do produto também deve ser preservado de forma independente do catálogo para que desativação ou renomeação não altere o histórico.

### 4.6 Status

Estados:

```text
RETIRADA: RECEBIDO → EM_PREPARO → PRONTO → ENTREGUE
DELIVERY: RECEBIDO → EM_PREPARO → PRONTO → SAIU_ENTREGA → ENTREGUE
     └──────────┐
EM_PREPARO ─────┴──────────────→ CANCELADO
```

Transições permitidas:

| Origem | Destino | Papel |
| --- | --- | --- |
| `RECEBIDO` | `EM_PREPARO` | Atendente ou administrador |
| `RECEBIDO` | `CANCELADO` | Atendente ou administrador |
| `EM_PREPARO` | `PRONTO` | Atendente ou administrador |
| `EM_PREPARO` | `CANCELADO` | Atendente ou administrador |
| `PRONTO` | `ENTREGUE` | Atendente ou administrador |
| `PRONTO` | `SAIU_ENTREGA` | Atendente ou administrador; somente delivery |
| `SAIU_ENTREGA` | `ENTREGUE` | Atendente ou administrador; somente delivery |
| `CANCELADO` | `RECEBIDO` | Somente administrador |

* `ENTREGUE` é terminal.
* A atualização deve conferir o status anterior no banco para evitar duas transições concorrentes.
* Ao entrar em `ENTREGUE`, o pedido recebe `entregue_em` uma única vez.
* Toda alteração de status deve ser auditável, incluindo cancelamento e reabertura.

### 4.7 Operação e indicadores

* A lista operacional pode ser filtrada por status, ordena os mais recentes primeiro e limita o retorno a 200 pedidos.
* O detalhe inclui cliente, contato, entrega, pagamento, troco, itens, opções, observações e total.
* O detalhe permite imprimir uma comanda operacional em formato estreito, com telefone da loja, dados necessários à entrega, montagem e total. Ela deve declarar “NÃO É DOCUMENTO FISCAL” e não deve exibir CPF/CNPJ.
* O painel atualiza os pedidos automaticamente a cada 20 segundos e permite atualização manual.
* “Pedidos hoje” considera a criação no dia civil de Fortaleza.
* Faturamento, vendas entregues e ticket médio reconhecem apenas pedidos `ENTREGUE`, pela data `entregue_em`.
* Pedidos cancelados não compõem faturamento.
* O dashboard aceita período inclusivo de até 366 dias e apresenta resumo, série diária e divisão por forma de pagamento.

## 5. Requisitos funcionais

* **RF-PED-001:** disponibilizar cotação pública do carrinho, sem criar pedido.
* **RF-PED-002:** confirmar pedido público somente após validar uma cotação vigente.
* **RF-PED-003:** validar cliente, tipo de entrega, endereço, pagamento e troco no backend.
* **RF-PED-004:** calcular todo preço no backend usando catálogo e regras ativos.
* **RF-PED-005:** persistir pedido, itens e opções atomicamente.
* **RF-PED-006:** impedir duplicação por meio de idempotência associada à intenção da compra.
* **RF-PED-007:** recuperar a resposta original quando uma confirmação válida for reenviada.
* **RF-PED-008:** gerar número público sequencial e snapshots históricos.
* **RF-PED-009:** impedir novos pedidos fora do horário da loja.
* **RF-PED-010:** permitir as transições de status definidas na seção 4.6.
* **RF-PED-011:** restringir a reabertura de cancelados ao administrador.
* **RF-PED-012:** listar pedidos e consultar o detalhe completo para a equipe autenticada.
* **RF-PED-013:** exibir troco de forma destacada no cartão e no detalhe do pedido.
* **RF-PED-014:** fornecer resumo operacional do dia.
* **RF-PED-015:** fornecer dashboard por período com receita reconhecida na entrega.
* **RF-PED-016:** permitir ao cliente repetir localmente o último pedido ainda compatível com o catálogo.
* **RF-PED-017:** registrar auditoria das mudanças de status.
* **RF-PED-018:** permitir anexar coordenadas válidas e opcionais a um pedido
  de delivery, sem substituir o endereço textual obrigatório.
* **RF-PED-019:** disponibilizar no detalhe operacional um atalho para abrir a
  localização anexada no mapa.
* **RF-PED-020:** permitir consulta pública do andamento por código UUID não sequencial, sem nome, telefone ou endereço do cliente.
* **RF-PED-021:** adicionar a etapa `SAIU_ENTREGA` somente ao fluxo de delivery.
* **RF-PED-022:** imprimir comanda operacional completa e explicitamente não fiscal a partir do detalhe autenticado.
* **RF-PED-023:** ao solicitar a localização, coletar leituras recentes até
  obter precisão aceitável, preencher o endereço por geocodificação reversa e
  mantê-lo editável para confirmação e correção pelo cliente.
* **RF-PED-024:** disponibilizar à equipe um histórico paginado pesquisável por
  número, cliente, telefone ou operador, com filtros de status e período.
* **RF-PED-025:** apresentar o prefixo brasileiro `+55` fixo no checkout e
  enviar ao backend o telefone completo com DDI.
* **RF-PED-026:** conservar no navegador até 20 pedidos recentes, permitindo
  consultar cada acompanhamento no mesmo aparelho sem cadastro.
* **RF-PED-027:** acrescentar R$ 1,00 uma única vez ao total quando a forma de
  pagamento for cartão de crédito ou débito, em delivery ou retirada.
* **RF-PED-028:** permitir ao administrador alternar entre funcionamento
  automático, aberto manualmente e fechado manualmente, com auditoria.

## 6. Requisitos não funcionais

* **RNF-PED-001 — Integridade:** a confirmação deve usar transação PostgreSQL com `COMMIT` ou `ROLLBACK` integral.
* **RNF-PED-002 — Concorrência:** idempotência deve serializar requisições concorrentes da mesma chave.
* **RNF-PED-003 — Segurança:** consultas e alterações internas exigem token válido, usuário ativo e papel autorizado.
* **RNF-PED-004 — Abuso:** a cotação pública fica sujeita a 60 requisições por minuto por IP; a confirmação, a 30.
* **RNF-PED-005 — Precisão:** valores monetários são calculados e persistidos em decimal, sem confiar em ponto flutuante do navegador.
* **RNF-PED-006 — Temporalidade:** regras diárias usam `America/Fortaleza` de forma explícita.
* **RNF-PED-007 — Observabilidade:** erros de validação, conflito e indisponibilidade devem retornar respostas distintas e compreensíveis.
* **RNF-PED-008 — Recuperação:** o cliente deve conservar uma tentativa pendente até receber confirmação definitiva ou erro que permita correção.

## 7. Critérios de aceitação

1. Alterar total ou preço no navegador não muda o valor calculado pelo backend.
2. Dois envios simultâneos com a mesma chave e a mesma intenção resultam em um único pedido.
3. A mesma chave com intenção diferente retorna conflito e não altera o pedido original.
4. Delivery sem endereço, telefone inválido e troco menor ou igual ao total são rejeitados.
5. O pedido confirmado mantém seus preços e opções após alterações no catálogo.
6. Atendente não reabre cancelado; administrador pode reabrir para `RECEBIDO`.
7. Pedido entregue não aceita nova transição e sua receita entra no dia de `entregue_em`.
8. Cancelados não entram no faturamento nem no ticket médio.
9. A equipe visualiza claramente o valor de troco e todos os componentes do item.
10. Um novo pedido fora do horário é bloqueado, sem impedir a recuperação de um pedido já criado.
11. GPS parcial ou fora das faixas de latitude/longitude é rejeitado.
12. O cliente pode finalizar delivery apenas com o endereço quando não quiser
    ou não conseguir compartilhar a localização.
13. A localização automática não aceita leitura com precisão estimada superior
    a 120 metros; quando aceita, substitui o campo de endereço sem bloqueá-lo
    para edição manual.
14. A URL pública de acompanhamento não devolve dados pessoais e reflete as etapas do pedido.
15. Delivery passa por `SAIU_ENTREGA`; retirada segue diretamente de `PRONTO` para `ENTREGUE`.
16. A comanda impressa contém montagem, observações, entrega, pagamento e troco, sem se apresentar como documento fiscal.
17. O campo de telefone mostra `+55` fixo e recebe apenas DDD e número nacional.
18. Dois pedidos consecutivos continuam disponíveis em “Meus pedidos” no mesmo navegador.
19. Crédito e débito exibem e persistem R$ 1,00 de acréscimo; PIX e dinheiro não recebem a taxa.
20. O controle manual do painel altera imediatamente o status público e o
    bloqueio do checkout; “Usar horário” restaura a agenda diária.

## 8. Lacunas conhecidas da implementação

Permanece fora do escopo a criação de pedido pelo painel interno. A busca
histórica administrativa já existe; para clientes, a lista de pedidos recentes
é deliberadamente local ao navegador e não expõe busca pública por telefone.
