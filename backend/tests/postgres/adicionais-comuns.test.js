const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { Client } = require("pg");
const { getDbConnectionConfig } = require("../../src/config/dbConnection");
const { atualizarOpcao } = require("../../src/modules/catalogo/admin.service");
const { alterarStatusPedido } = require("../../src/modules/pedidos/status");
require("dotenv").config();

test("extras pagos e retorno de etapas preservam dados no PostgreSQL", async () => {
  const conn = new Client({ ...getDbConnectionConfig({ admin: true }), connectionTimeoutMillis: 5000 });
  const schema = `teste_extras_${process.pid}_${Date.now()}`;
  await conn.connect();
  try {
    await conn.query(`CREATE SCHEMA ${schema}`);
    await conn.query(`SET search_path TO ${schema}`);
    for (const pasta of ["migrations", "seeds"]) {
      const diretorio = path.join(__dirname, "../../src/db", pasta);
      for (const arquivo of (await fs.readdir(diretorio)).filter((nome) => nome.endsWith(".sql")).sort()) {
        await conn.query(await fs.readFile(path.join(diretorio, arquivo), "utf8"));
      }
    }
    const incluidos = (await conn.query("SELECT id, nome, preco_adicional FROM opcoes_catalogo WHERE tipo IN ('FRUTA','ACOMPANHAMENTO') ORDER BY id")).rows;
    const extras = (await conn.query("SELECT * FROM opcoes_catalogo WHERE tipo='ADICIONAL_COMUM' ORDER BY id")).rows;
    assert.equal(extras.length, 19);
    assert.ok(extras.every((extra) => Number(extra.preco_adicional) === 2));
    await conn.query(await fs.readFile(path.join(__dirname, "../../src/db/migrations/045_adicionais_comuns.sql"), "utf8"));
    assert.equal((await conn.query("SELECT count(*)::int AS total FROM opcoes_catalogo WHERE tipo='ADICIONAL_COMUM'")).rows[0].total, extras.length);

    const usuario = (await conn.query("INSERT INTO usuarios(nome,email,senha_hash,role) VALUES('Teste','extras@example.invalid','hash','administrador') RETURNING id,role")).rows[0];
    const pool = { connect: async () => ({ query: (sql, valores) => conn.query(sql, valores), release() {} }) };
    await atualizarOpcao(pool, extras[0].id, { preco_adicional: 3.5, max_por_item: 3 }, usuario.id);
    const alterado = (await conn.query("SELECT * FROM opcoes_catalogo WHERE id=$1", [extras[0].id])).rows[0];
    assert.equal(Number(alterado.preco_adicional), 3.5);
    assert.equal(alterado.max_por_item, 3);
    assert.deepEqual((await conn.query("SELECT id, nome, preco_adicional FROM opcoes_catalogo WHERE tipo IN ('FRUTA','ACOMPANHAMENTO') ORDER BY id")).rows, incluidos);

    const pedido = (await conn.query(`INSERT INTO pedidos(numero,status,valor_total,idempotency_key,tipo_entrega,forma_pagamento,status_pagamento,origem,cliente_nome_snapshot,cliente_telefone_snapshot)
      VALUES('TESTE-EXTRAS','RECEBIDO',18,'teste-extras','RETIRADA','PIX','PENDENTE','CHECKOUT','Cliente teste','81999999999') RETURNING id`)).rows[0];
    for (const status of ["EM_PREPARO", "PRONTO", "ENTREGUE", "EM_PREPARO"]) {
      await alterarStatusPedido(pool, { id: pedido.id, status, usuario });
    }
    const voltou = (await conn.query("SELECT * FROM pedidos WHERE id=$1", [pedido.id])).rows[0];
    assert.equal(voltou.status, "EM_PREPARO");
    assert.equal(voltou.status_pagamento, "PENDENTE");
    assert.equal(voltou.pronto_em, null);
    assert.equal(voltou.entregue_em, null);
    for (const status of ["CANCELADO", "EM_PREPARO"]) await alterarStatusPedido(pool, { id: pedido.id, status, usuario });
    assert.equal((await conn.query("SELECT cancelado_em FROM pedidos WHERE id=$1", [pedido.id])).rows[0].cancelado_em, null);
    assert.equal((await conn.query("SELECT count(*)::int AS total FROM logs_auditoria WHERE entidade='pedidos' AND entidade_id=$1", [pedido.id])).rows[0].total, 6);
  } finally {
    await conn.query("SET search_path TO public");
    await conn.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await conn.end();
  }
});
