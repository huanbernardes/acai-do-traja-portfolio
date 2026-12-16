const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fork } = require("node:child_process");
const { Client } = require("pg");
const { calcularMelhorBeneficio, registrarUtilizacao } = require("../../src/modules/promocoes/service");
const { alterarModoLoja, consultarStatusLoja } = require("../../src/modules/loja/status");

async function ambiente(t) {
  const config = { host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, ssl: false };
  const conn = new Client(config);
  await conn.connect();
  const schema = `seguranca_${process.pid}_${Date.now()}`;
  await conn.query(`CREATE SCHEMA ${schema}`);
  await conn.query(`SET search_path TO ${schema}`);
  const outros = [];
  t.after(async () => {
    await conn.query("ROLLBACK");
    await Promise.allSettled(outros.map((c) => c.end()));
    await conn.query(`DROP SCHEMA ${schema} CASCADE`);
    await conn.end();
  });
  const dir = path.join(__dirname, "../../src/db/migrations");
  for (const arquivo of (await fs.readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    await conn.query(await fs.readFile(path.join(dir, arquivo), "utf8"));
  }
  const pedido = (await conn.query(`INSERT INTO pedidos(numero,valor_total,idempotency_key,origem,tipo_entrega,
    forma_pagamento,cliente_nome_snapshot,cliente_telefone_snapshot)
    VALUES('TESTE',10,'teste','CHECKOUT','RETIRADA','PIX','Cliente fictício','81999999999') RETURNING id`)).rows[0];
  await conn.query(`INSERT INTO promocoes(chave,tipo,titulo,codigo,desconto_tipo,desconto_valor)
    VALUES('teste','CUPOM','Desconto fictício','MENOS2','VALOR_FIXO',2)`);
  return { conn, pedido, schema, async conectar() {
    const outro = new Client(config); await outro.connect();
    await outro.query(`SET search_path TO ${schema}`); outros.push(outro); return outro;
  } };
}

test("promoção que vence durante a transação não é utilizada", async (t) => {
  const { conn, pedido } = await ambiente(t);
  await conn.query("UPDATE promocoes SET fim_em=date_trunc('milliseconds',clock_timestamp())+interval '1 second'");
  await conn.query("BEGIN");
  const beneficio = await calcularMelhorBeneficio(conn, [], 1000, "MENOS2");
  assert.equal(beneficio.descontoCentavos, 200);
  await conn.query("SELECT pg_sleep(1.1)");
  await assert.rejects(registrarUtilizacao(conn, beneficio, pedido.id), { statusCode: 409 });
});

test("promoção que vence esperando um bloqueio também é recusada", async (t) => {
  const { conn, pedido, conectar } = await ambiente(t);
  const guarda = await conectar();
  await conn.query("UPDATE promocoes SET fim_em=date_trunc('milliseconds',clock_timestamp())+interval '1 second'");
  await conn.query("BEGIN");
  const beneficio = await calcularMelhorBeneficio(conn, [], 1000, "MENOS2");
  const pid = (await conn.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
  await guarda.query("BEGIN");
  await guarda.query("SELECT id FROM promocoes FOR UPDATE");
  const uso = registrarUtilizacao(conn, beneficio, pedido.id).then(() => null, (erro) => erro);
  try {
    await aguardar(async () => {
      await guarda.query("SELECT pg_stat_clear_snapshot()");
      return (await guarda.query("SELECT 1 FROM pg_stat_activity WHERE pid=$1 AND wait_event_type='Lock'", [pid])).rowCount > 0;
    });
    await guarda.query("SELECT pg_sleep(1.1)");
  } finally {
    await guarda.query("COMMIT");
  }
  assert.equal((await uso)?.statusCode, 409);
});

test("validade futura com precisão do PostgreSQL não invalida uma promoção sem alteração de preço", async (t) => {
  const { conn, pedido } = await ambiente(t);
  await conn.query("UPDATE promocoes SET fim_em=date_trunc('milliseconds',clock_timestamp())+interval '1 hour 1 microsecond'");
  await conn.query("BEGIN");
  const beneficio = await calcularMelhorBeneficio(conn, [], 1000, "MENOS2");
  await assert.doesNotReject(registrarUtilizacao(conn, beneficio, pedido.id));
  await conn.query("COMMIT");
});

test("reativar promoção com os mesmos termos permite uso e mantém o limite de utilizações", async (t) => {
  const { conn, pedido } = await ambiente(t);
  await conn.query("UPDATE promocoes SET limite_usos=1");
  const beneficio = await calcularMelhorBeneficio(conn, [], 1000, "MENOS2");
  await conn.query("UPDATE promocoes SET ativo=FALSE, atualizado_em=clock_timestamp()");
  await conn.query("UPDATE promocoes SET ativo=TRUE, atualizado_em=clock_timestamp()");
  await conn.query("BEGIN");
  await registrarUtilizacao(conn, beneficio, pedido.id);
  await conn.query("COMMIT");
  await assert.rejects(calcularMelhorBeneficio(conn, [], 1000, "MENOS2"), /esgotado/);
});

test("duas utilizações concorrentes respeitam a última unidade disponível da promoção", async (t) => {
  const { conn, pedido, conectar } = await ambiente(t);
  await conn.query("UPDATE promocoes SET limite_usos=1");
  const outroPedido = (await conn.query(`INSERT INTO pedidos(numero,valor_total,idempotency_key,origem,tipo_entrega,
    forma_pagamento,cliente_nome_snapshot,cliente_telefone_snapshot)
    VALUES('OUTRO',10,'outro','CHECKOUT','RETIRADA','PIX','Outro cliente','81988888888') RETURNING id`)).rows[0];
  const clientes = [await conectar(), await conectar()];
  await Promise.all(clientes.map((c) => c.query("BEGIN")));
  const beneficios = await Promise.all(clientes.map((c) => calcularMelhorBeneficio(c, [], 1000, "MENOS2")));
  const resultados = await Promise.all(clientes.map(async (c, i) => {
    try {
      await registrarUtilizacao(c, beneficios[i], [pedido.id, outroPedido.id][i]);
      await c.query("COMMIT"); return 201;
    } catch (erro) {
      await c.query("ROLLBACK"); return erro.statusCode;
    }
  }));
  assert.deepEqual(resultados.sort(), [201, 409]);
});

async function iniciarApi(t, schema, { relogio = false } = {}) {
  const processo = fork(path.join(__dirname, relogio ? "fixtures/api-clock-instance.js" : "fixtures/api-instance.js"), [], {
    env: { ...process.env, FORCAR_LOJA_ABERTA_TESTES: relogio ? "false" : "true", PGOPTIONS: `-c search_path=${schema}`, PGAPPNAME: schema },
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  t.after(() => processo.kill());
  const porta = await new Promise((resolve, reject) => {
    const limite = setTimeout(() => { processo.kill(); reject(new Error("API não iniciou.")); }, 15000);
    processo.once("error", reject);
    processo.once("message", (msg) => { clearTimeout(limite); resolve(msg.porta); });
  });
  const post = (caminho, corpo, chave = "pedido-seguro") => fetch(`http://127.0.0.1:${porta}${caminho}`, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": chave }, body: JSON.stringify(corpo),
  });
  post.relogio = (agora) => new Promise((resolve) => {
    processo.once("message", resolve);
    processo.send({ tipo: "relogio", agora });
  });
  return post;
}

async function aguardar(condicao) {
  const limite = Date.now() + 5000;
  while (!(await condicao())) {
    if (Date.now() > limite) throw new Error("A operação concorrente não atingiu a barreira.");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test("fechamento manual aguarda o checkout em curso e impede novos pedidos sem impedir recuperação", async (t) => {
  const { conn, schema, conectar } = await ambiente(t);
  const produto = (await conn.query("INSERT INTO produtos(nome,tipo) VALUES('Produto fictício','ACAI_TIGELA') RETURNING id")).rows[0];
  const tamanho = (await conn.query("INSERT INTO tamanhos(produto_id,nome,preco) VALUES($1,'P',10) RETURNING id", [produto.id])).rows[0];
  await conn.query("INSERT INTO regras_tamanho(tamanho_id,max_frutas,max_caldas,max_acompanhamentos) VALUES($1,1,1,4)", [tamanho.id]);
  await conn.query("UPDATE configuracoes_loja SET modo_funcionamento='ABERTA'");
  const post = await iniciarApi(t, schema);
  const itens = [{ tamanho_id: tamanho.id, quantidade: 1 }];
  const cotacao = await (await post("/api/checkout/cotacao", { itens })).json();
  const body = { nome: "Cliente", telefone: "81999999999", tipo_entrega: "RETIRADA", forma_pagamento: "PIX", itens, cotacao_hash: cotacao.hash };
  const guarda = await conectar();
  const administrador = await conectar();
  await administrador.query("SET application_name='fechamento_audit'");
  await guarda.query("SELECT pg_advisory_lock(30301,1)");
  await conn.query(`CREATE FUNCTION pausar_cliente() RETURNS trigger AS $$ BEGIN
    PERFORM pg_advisory_xact_lock(30301,1); RETURN NEW; END; $$ LANGUAGE plpgsql;
    CREATE TRIGGER pausar_cliente BEFORE INSERT ON clientes FOR EACH ROW EXECUTE FUNCTION pausar_cliente()`);
  let pedido;
  let fechamento;
  let fechou = false;
  let fechouAntesDoPedido;
  try {
    pedido = post("/api/checkout", body);
    await aguardar(async () => (await conn.query("SELECT 1 FROM pg_stat_activity WHERE application_name=$1 AND wait_event='advisory'", [schema])).rowCount > 0);
    fechamento = alterarModoLoja(administrador, { modo: "FECHADA", usuarioId: null }).then(() => { fechou = true; });
    await aguardar(async () => fechou || (await conn.query("SELECT 1 FROM pg_stat_activity WHERE application_name='fechamento_audit' AND wait_event_type='Lock'")).rowCount > 0);
    fechouAntesDoPedido = fechou;
  } finally {
    await guarda.query("SELECT pg_advisory_unlock(30301,1)");
    if (fechamento) await fechamento;
  }
  assert.equal((await pedido).status, 201);
  assert.equal(fechouAntesDoPedido, false, "O fechamento não pode ser confirmado antes do pedido já admitido.");
  assert.equal((await consultarStatusLoja(conn)).aberto, false);
  assert.equal((await post("/api/checkout", body, "novo-pedido-fechado")).status, 400);
  assert.equal((await post("/api/checkout", body)).status, 200);
});

test("mudança concorrente no desconto exige revisar a cotação antes de usar a promoção", async (t) => {
  const { conn, pedido, conectar } = await ambiente(t);
  const administrador = await conectar();
  await conn.query("BEGIN");
  const beneficio = await calcularMelhorBeneficio(conn, [], 1000, "MENOS2");
  assert.equal(beneficio.descontoCentavos, 200);
  await administrador.query("UPDATE promocoes SET desconto_valor=5, atualizado_em=clock_timestamp()");
  await assert.rejects(registrarUtilizacao(conn, beneficio, pedido.id), { statusCode: 409 });
  await conn.query("ROLLBACK");
  assert.equal((await calcularMelhorBeneficio(conn, [], 1000, "MENOS2")).descontoCentavos, 500);
});

test("checkout que atravessa o horário de fechamento reverte o pedido e permite nova tentativa na abertura", async (t) => {
  const { conn, schema, conectar } = await ambiente(t);
  const produto = (await conn.query("INSERT INTO produtos(nome,tipo) VALUES('Produto fictício','ACAI_TIGELA') RETURNING id")).rows[0];
  const tamanho = (await conn.query("INSERT INTO tamanhos(produto_id,nome,preco) VALUES($1,'P',10) RETURNING id", [produto.id])).rows[0];
  await conn.query("INSERT INTO regras_tamanho(tamanho_id,max_frutas,max_caldas,max_acompanhamentos) VALUES($1,1,1,4)", [tamanho.id]);
  const post = await iniciarApi(t, schema, { relogio: true });
  const itens = [{ tamanho_id: tamanho.id, quantidade: 1 }];
  const cotacao = await (await post("/api/checkout/cotacao", { itens })).json();
  const body = { nome: "Cliente", telefone: "81999999999", tipo_entrega: "RETIRADA", forma_pagamento: "PIX", itens, cotacao_hash: cotacao.hash };
  const guarda = await conectar();
  await guarda.query("SELECT pg_advisory_lock(30301,2)");
  await conn.query(`CREATE FUNCTION pausar_cliente() RETURNS trigger AS $$ BEGIN
    PERFORM pg_advisory_xact_lock(30301,2); RETURN NEW; END; $$ LANGUAGE plpgsql;
    CREATE TRIGGER pausar_cliente BEFORE INSERT ON clientes FOR EACH ROW EXECUTE FUNCTION pausar_cliente()`);
  const pedido = post("/api/checkout", body);
  try {
    await aguardar(async () => (await conn.query("SELECT 1 FROM pg_stat_activity WHERE application_name=$1 AND wait_event='advisory'", [schema])).rowCount > 0);
    await post.relogio("2026-12-16T02:16:00.000Z");
  } finally {
    await guarda.query("SELECT pg_advisory_unlock(30301,2)");
  }
  assert.equal((await pedido).status, 400);
  await post.relogio("2026-12-16T22:00:00.000Z");
  assert.equal((await post("/api/checkout", body)).status, 201);
});
