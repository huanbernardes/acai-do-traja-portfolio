const test = require("node:test");
const assert = require("node:assert/strict");
const { validarRegras, regrasValidas } = require("./regras");
const { salvarTamanho } = require("./tamanhos");
const { buscarTamanho } = require("../checkout/tamanho");

const regras = { max_frutas: 1, max_caldas: 1, max_acompanhamentos: 4 };

test("limites PP, P, M, G e GG são aceitos sem modificar valores", () => {
  for (const [frutas, caldas, acompanhamentos] of [[1,1,4], [2,1,5], [2,1,7], [3,2,10], [4,3,13]]) {
    const entrada = { max_frutas: frutas, max_caldas: caldas, max_acompanhamentos: acompanhamentos };
    assert.deepEqual(validarRegras(entrada, "ACAI_TIGELA"), entrada);
  }
});

test("Açaí com creme usa os mesmos limites do açaí", () => {
  assert.deepEqual(validarRegras(regras, "ACAI_COM_CREME"), regras);
});

test("rejeita regras ausentes, incompletas e valores inválidos", () => {
  for (const entrada of [null, undefined, {}, { ...regras, max_frutas: null }, ...[-1, 0.5, "2", NaN, Infinity, true, 2147483648].map((valor) => ({ ...regras, max_frutas: valor }))]) {
    assert.throws(() => validarRegras(entrada, "ACAI_TIGELA"), { statusCode: 400 });
  }
  assert.equal(regrasValidas(regras, "TIPO_DESCONHECIDO"), false);
});

test("Melhorado mantém 0 frutas, 1 calda e 0 acompanhamentos", () => {
  const limites = { max_frutas: 0, max_caldas: 1, max_acompanhamentos: 0 };
  assert.deepEqual(validarRegras(limites, "MELHORADO"), limites);
  for (const campo of Object.keys(limites)) {
    assert.throws(() => validarRegras({ ...limites, [campo]: 2 }, "MELHORADO"));
  }
});

test("Brownie e bebida são produtos simples sem opções de montagem", () => {
  const regras = { max_frutas: 0, max_caldas: 0, max_acompanhamentos: 0 };
  assert.equal(regrasValidas(regras, "BROWNIE"), true);
  assert.equal(regrasValidas(regras, "BEBIDA"), true);
  assert.equal(regrasValidas({ ...regras, max_caldas: 1 }, "BEBIDA"), false);
});

function banco({ existente = regras, tipo = "ACAI_TIGELA", falharRegras = false, ativo = true } = {}) {
  const chamadas = [];
  const conn = {
    async query(sql, valores) {
      chamadas.push({ sql, valores });
      if (sql.startsWith("SELECT tipo")) return { rows: [{ tipo }] };
      if (sql.startsWith("SELECT t.*")) return { rows: [{ id: 7, tipo, ativo }] };
      if (sql.startsWith("SELECT max_frutas")) return { rows: existente ? [existente] : [] };
      if (sql.startsWith("INSERT INTO regras_tamanho") && falharRegras) throw new Error("Falha simulada");
      if (sql.startsWith("INSERT INTO tamanhos") || sql.startsWith("UPDATE tamanhos")) return { rows: [{ id: 7, nome: "PP", ativo }] };
      return { rows: [] };
    },
    release() { chamadas.push({ sql: "RELEASE" }); },
  };
  return { pool: { connect: async () => conn }, chamadas };
}
const campos = { produto_id: 1, nome: "PP", preco: 14, volume_ml: null, regras };

test("criação grava tamanho e regras antes de confirmar a transação", async () => {
  const { pool, chamadas } = banco();
  const result = await salvarTamanho(pool, null, campos);
  assert.deepEqual(result.regras, regras);
  assert.deepEqual(chamadas.filter((c) => ["BEGIN", "COMMIT", "RELEASE"].includes(c.sql)).map((c) => c.sql), ["BEGIN", "COMMIT", "RELEASE"]);
  const insert = chamadas.findIndex((c) => c.sql.startsWith("INSERT INTO regras_tamanho"));
  assert.ok(insert > chamadas.findIndex((c) => c.sql.startsWith("INSERT INTO tamanhos")));
  assert.ok(insert < chamadas.findIndex((c) => c.sql === "COMMIT"));
  assert.deepEqual(chamadas[insert].valores, [7, 1, 1, 4]);
});

test("falha ao salvar regras desfaz a criação do tamanho", async () => {
  const { pool, chamadas } = banco({ falharRegras: true });
  await assert.rejects(salvarTamanho(pool, null, campos), /Falha simulada/);
  assert.equal(chamadas.some((c) => c.sql === "COMMIT"), false);
  assert.deepEqual(chamadas.slice(-2).map((c) => c.sql), ["ROLLBACK", "RELEASE"]);
});

test("não cria tamanho sem regras", async () => {
  const { pool, chamadas } = banco();
  await assert.rejects(salvarTamanho(pool, null, { ...campos, regras: undefined }), { statusCode: 400 });
  assert.equal(chamadas.some((c) => c.sql.startsWith("INSERT INTO tamanhos")), false);
});

test("edição de preço preserva regras existentes", async () => {
  const { pool, chamadas } = banco();
  assert.deepEqual((await salvarTamanho(pool, 7, { preco: 16 })).regras, regras);
  assert.equal(chamadas.some((c) => c.sql.startsWith("INSERT INTO regras_tamanho")), false);
});

test("foto pode ser definida e removida por tamanho", async () => {
  const comFoto = banco();
  await salvarTamanho(comFoto.pool, 7, { imagem_url: "https://cdn.exemplo/pp.webp" });
  const updateComFoto = comFoto.chamadas.find((c) => c.sql.includes("UPDATE tamanhos"));
  assert.deepEqual(updateComFoto.valores.slice(3, 5), [true, "https://cdn.exemplo/pp.webp"]);

  const semFoto = banco();
  await salvarTamanho(semFoto.pool, 7, { imagem_url: null });
  const updateSemFoto = semFoto.chamadas.find((c) => c.sql.includes("UPDATE tamanhos"));
  assert.deepEqual(updateSemFoto.valores.slice(3, 5), [true, null]);
});

test("alteração de tamanho registra preço, disponibilidade e regras na mesma transação", async () => {
  const { pool, chamadas } = banco();
  await salvarTamanho(pool, 7, { preco: 16, ativo: false }, { usuarioId: 2 });
  const log = chamadas.find((chamada) => chamada.sql.includes("INSERT INTO logs_auditoria"));
  assert.equal(log.valores[0], 2);
  assert.equal(log.valores[1], "TAMANHO_ALTERADO");
  assert.equal(log.valores[2], "tamanhos");
  assert.equal(log.valores[3], 7);
  assert.ok(chamadas.findIndex((chamada) => chamada === log) < chamadas.findIndex((chamada) => chamada.sql === "COMMIT"));
});

test("permite reparar legado sem regras e bloqueia ativação incompleta", async () => {
  const { pool } = banco({ existente: null, ativo: false });
  await assert.rejects(salvarTamanho(pool, 7, { ativo: true }), { statusCode: 400 });
  assert.deepEqual((await salvarTamanho(pool, 7, { regras, ativo: true })).regras, regras);
});

test("permite desativar tamanho legado incompleto", async () => {
  const { pool } = banco({ existente: null });
  assert.equal((await salvarTamanho(pool, 7, { ativo: false })).regras, null);
});

test("checkout rejeita tamanho sem regras mesmo antes de ler suas opções", async () => {
  for (const limites of [null, { ...regras, max_caldas: null }]) {
    const conn = { query: async () => ({ rows: [{ id: 7, tipo: "ACAI_TIGELA", ...limites }] }) };
    await assert.rejects(buscarTamanho(conn, 7), /regras de montagem incompletas/);
  }
});

test("checkout aceita regras válidas e rejeita Melhorado mal configurado", async () => {
  const conn = { query: async () => ({ rows: [{ id: 7, tipo: "ACAI_TIGELA", ...regras }] }) };
  assert.equal((await buscarTamanho(conn, 7)).max_acompanhamentos, 4);
  await assert.rejects(buscarTamanho({ query: async () => ({ rows: [{ tipo: "MELHORADO", ...regras }] }) }, 7));
});
