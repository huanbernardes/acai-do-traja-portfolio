const test = require("node:test");
const assert = require("node:assert/strict");
const { criarSandbox } = require("../../../test-support/checkout-sandbox");

test("cotação e checkout recusam mais de 50 opções por item", async (t) => {
  const { app } = criarSandbox();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const itens = [{ tamanho_id: 1, quantidade: 1, opcoes: Array.from({ length: 51 }, () => ({ id: 2, quantidade: 1 })) }];
  for (const caminho of ["/api/checkout/cotacao", "/api/checkout"]) {
    const resposta = await fetch(`http://127.0.0.1:${server.address().port}${caminho}`, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "opcoes-demais" },
      body: JSON.stringify({ nome: "Cliente", telefone: "81999999999", tipo_entrega: "RETIRADA", forma_pagamento: "PIX", itens }),
    });
    assert.equal(resposta.status, 400);
    assert.match((await resposta.json()).error.message, /máximo 50 opções/);
  }
});

test("combo preserva o preço total quando o catálogo muda entre leituras do mesmo tamanho", async (t) => {
  const { app, estado } = criarSandbox();
  estado.promocoes = [{ id: 1, tipo: "COMBO", titulo: "Duas unidades por 20", tamanho_id: 1,
    quantidade_combo: 2, preco_promocional: 20, pedido_minimo: 0, max_aplicacoes_pedido: 1 }];
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const post = (caminho, corpo) => fetch(`http://127.0.0.1:${server.address().port}${caminho}`, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "combo-concorrente" }, body: JSON.stringify(corpo),
  });
  const itens = [{ tamanho_id: 1, quantidade: 1 }, { tamanho_id: 1, quantidade: 1 }];
  const cotacao = await (await post("/api/checkout/cotacao", { itens })).json();
  assert.equal(cotacao.valor_total, 20);
  // A conexão em READ COMMITTED pode observar um novo preço na próxima consulta.
  estado.precos = [14, 10];
  const resposta = await post("/api/checkout", { nome: "Cliente", telefone: "81999999999", tipo_entrega: "RETIRADA",
    forma_pagamento: "PIX", itens, cotacao_hash: cotacao.hash });
  assert.equal(resposta.status, 201);
  assert.equal((await resposta.json()).pedido.valor_total, 20);
});

test("HTTP integrado: preços, rejeição, concorrência, resposta perdida e recuperação", async (t) => {
  const { app, estado } = criarSandbox();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, chave = "tentativa-1") => fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": chave }, body: JSON.stringify(body) });
  const itens = [{ tamanho_id: 1, quantidade: 1, opcoes: [{ id: 2, quantidade: 1 }] }];
  const cotar = async () => (await post("/api/checkout/cotacao", { itens })).json();
  const cotacao = await cotar();
  assert.equal(cotacao.valor_total, 17);
  assert.equal(estado.pedidos.length, 0);
  assert.equal(estado.clientes, 0);
  const payload = { nome: "Cliente Fictício", telefone: "81999999999", tipo_entrega: "RETIRADA", forma_pagamento: "PIX", itens, cotacao_hash: cotacao.hash };
  estado.preco = 16;
  assert.equal((await post("/api/checkout", payload)).status, 409);
  assert.equal(estado.clientes, 0);
  payload.cotacao_hash = (await cotar()).hash;
  const respostas = await Promise.all([post("/api/checkout", payload), post("/api/checkout", payload)]);
  assert.deepEqual(respostas.map((r) => r.status).sort(), [200, 201]);
  const pedidos = await Promise.all(respostas.map((r) => r.json()));
  assert.deepEqual(pedidos[0].pedido, pedidos[1].pedido);
  assert.equal(estado.pedidos.length, 1);
  assert.deepEqual(estado.itens[0], {
    pedido_id: 1,
    tamanho_id: 1,
    produto_nome_snapshot: "Açaí na tigela",
    produto_tipo_snapshot: "ACAI_TIGELA",
    tamanho_nome_snapshot: "PP",
  });
  assert.deepEqual(estado.auditoria[0], {
    usuario_id: null,
    acao: "PEDIDO_CRIADO",
    entidade: "pedidos",
    entidade_id: 1,
    dados_antes: null,
    dados_depois: {
      numero: "PED-0001",
      status: "RECEBIDO",
      tipo_entrega: "RETIRADA",
      forma_pagamento: "PIX",
      valor_total: 19,
      subtotal: 19,
      desconto: 0,
      taxa_pagamento: 0,
    },
  });
  assert.equal((await post("/api/checkout", { ...payload, nome: "Outra pessoa" })).status, 409);
  estado.perderResposta = true;
  await assert.rejects(post("/api/checkout", payload, "tentativa-2"));
  assert.equal(estado.pedidos.length, 2);
  estado.aberto = false;
  estado.ativo = false;
  estado.preco = 99;
  const repetido = await post("/api/checkout", payload, "tentativa-2");
  assert.equal(repetido.status, 200);
  assert.equal((await repetido.json()).pedido.valor_total, 19);
  assert.equal(estado.pedidos.length, 2);
  assert.equal(estado.clientes, 1);
  assert.equal((await post("/api/checkout", payload, "tentativa-3")).status, 400);
  assert.equal((await post("/api/checkout/cotacao", { itens })).status, 400);
});

test("checkout com telefone existente preserva cadastro e usa os dados do novo pedido", async (t) => {
  const { app, estado } = criarSandbox();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, chave) => fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": chave }, body: JSON.stringify(body) });
  const itens = [{ tamanho_id: 1, quantidade: 1 }];
  const cotacao = await (await post("/api/checkout/cotacao", { itens }, "cotacao-cliente")).json();
  const base = { tipo_entrega: "DELIVERY", forma_pagamento: "PIX", itens, cotacao_hash: cotacao.hash };
  const primeiro = { nome: "Cliente Original", telefone: "81999999999", endereco: "Rua Um, 10" };
  const segundo = { nome: "Cliente do Pedido", telefone: "(81) 99999-9999", endereco: "Rua Dois, 20" };

  const inicial = await post("/api/checkout", { ...base, ...primeiro }, "primeiro-pedido");
  assert.equal(inicial.status, 201);
  const { cliente } = await inicial.json();
  const resposta = await post("/api/checkout", { ...base, ...segundo }, "segundo-pedido");
  assert.equal(resposta.status, 201);
  assert.deepEqual((await resposta.json()).cliente, { id: cliente.id, ...segundo });
  assert.equal(estado.clientes, 1);
  assert.deepEqual(estado.cadastros.get(primeiro.telefone), { id: cliente.id, telefone_normalizado: primeiro.telefone, ...primeiro });
  const pedido = estado.pedidos[1];
  assert.equal(pedido.cliente_id, cliente.id);
  assert.equal(pedido.cliente_nome_snapshot, segundo.nome);
  assert.equal(pedido.cliente_telefone_snapshot, segundo.telefone);
  assert.equal(pedido.endereco_entrega, segundo.endereco);
});

test("cotação e finalização aceitam 20 unidades e rejeitam 21 somadas em várias linhas", async (t) => {
  const { app, estado } = criarSandbox();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, chave) => fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": chave }, body: JSON.stringify(body) });
  const base = { nome: "Cliente", telefone: "81999999999", tipo_entrega: "RETIRADA", forma_pagamento: "PIX" };
  const itens = [{ tamanho_id: 1, quantidade: 12 }, { tamanho_id: 1, quantidade: 8, opcoes: [{ id: 2, quantidade: 1 }] }];
  const acimaDoLimite = [itens[0], { ...itens[1], quantidade: 9 }];

  const cotacao = await post("/api/checkout/cotacao", { itens }, "cotacao-20");
  assert.equal(cotacao.status, 200);
  const { hash } = await cotacao.json();
  const cotacaoRecusada = await post("/api/checkout/cotacao", { itens: acimaDoLimite }, "cotacao-21");
  const pedidoRecusado = await post("/api/checkout", { ...base, itens: acimaDoLimite, cotacao_hash: hash }, "pedido-21");
  for (const resposta of [cotacaoRecusada, pedidoRecusado]) {
    assert.equal(resposta.status, 400);
    assert.match((await resposta.json()).error.message, /máximo 20 unidades/);
  }
  assert.equal(estado.pedidos.length, 0);
  assert.equal(estado.clientes, 0);

  const pedido = await post("/api/checkout", { ...base, itens, cotacao_hash: hash }, "pedido-20");
  assert.equal(pedido.status, 201);
  assert.deepEqual((await pedido.json()).itens.map(({ quantidade }) => quantidade), [12, 8]);
});

test("troco: só se aplica a dinheiro, precisa ser maior que o total e fica salvo no pedido", async (t) => {
  const { app, estado } = criarSandbox();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, chave) => fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": chave }, body: JSON.stringify(body) });
  const itens = [{ tamanho_id: 1, quantidade: 1, opcoes: [{ id: 2, quantidade: 1 }] }];
  const cotacao = await (await post("/api/checkout/cotacao", { itens }, "cot-1")).json();
  const base = { nome: "Cliente Fictício", telefone: "81999999999", tipo_entrega: "RETIRADA", itens, cotacao_hash: cotacao.hash };
  assert.equal((await post("/api/checkout", { ...base, forma_pagamento: "PIX", troco_para: 20 }, "t-pix-troco")).status, 400);
  assert.equal((await post("/api/checkout", { ...base, forma_pagamento: "DINHEIRO", troco_para: 17 }, "t-igual")).status, 400);
  assert.equal((await post("/api/checkout", { ...base, forma_pagamento: "DINHEIRO", troco_para: -5 }, "t-negativo")).status, 400);
  assert.equal(estado.pedidos.length, 0);
  const ok = await post("/api/checkout", { ...base, forma_pagamento: "DINHEIRO", troco_para: 50 }, "t-ok");
  assert.equal(ok.status, 201);
  assert.equal((await ok.json()).pedido.troco_para, 50);
  assert.equal(estado.pedidos.length, 1);
});

test("delivery aceita localização opcional completa e rejeita coordenadas parciais ou fora da faixa", async (t) => {
  const { app } = criarSandbox();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, chave) => fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": chave }, body: JSON.stringify(body) });
  const itens = [{ tamanho_id: 1, quantidade: 1, opcoes: [] }];
  const cotacao = await (await post("/api/checkout/cotacao", { itens }, "geo-cot")).json();
  const base = { nome: "Cliente", telefone: "81999999999", endereco: "Rua Exemplo, 10", tipo_entrega: "DELIVERY", forma_pagamento: "PIX", itens, cotacao_hash: cotacao.hash };

  assert.equal((await post("/api/checkout", { ...base, latitude: -8.01 }, "geo-parcial")).status, 400);
  assert.equal((await post("/api/checkout", { ...base, latitude: -91, longitude: -34.8 }, "geo-fora")).status, 400);
  const resposta = await post("/api/checkout", { ...base, latitude: -8.0089, longitude: -34.8553 }, "geo-ok");
  assert.equal(resposta.status, 201);
  const json = await resposta.json();
  assert.equal(Number(json.pedido.latitude), -8.0089);
  assert.equal(Number(json.pedido.longitude), -34.8553);
});
