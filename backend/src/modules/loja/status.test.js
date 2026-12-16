const test = require("node:test");
const assert = require("node:assert/strict");
const { alterarModoLoja, combinarStatus } = require("./status");

const horarioFechado = { aberto: false, horario: "17:30 às 23:15, todos os dias", mensagem: "Fechado" };
const horarioAberto = { ...horarioFechado, aberto: true, mensagem: "Aberto agora" };

test("modo automático respeita o horário", () => {
  assert.equal(combinarStatus(horarioAberto, "AUTOMATICO").aberto, true);
  assert.equal(combinarStatus(horarioFechado, "AUTOMATICO").aberto, false);
});

test("modos manuais sobrepõem o horário e preservam o estado automático", () => {
  const aberta = combinarStatus(horarioFechado, "ABERTA");
  assert.equal(aberta.aberto, true);
  assert.equal(aberta.automatico_aberto, false);
  assert.equal(aberta.mensagem, "Aberto manualmente");

  const fechada = combinarStatus(horarioAberto, "FECHADA");
  assert.equal(fechada.aberto, false);
  assert.equal(fechada.automatico_aberto, true);
  assert.equal(fechada.mensagem, "Fechado manualmente");
});

test("alteração manual e auditoria são confirmadas na mesma transação", async () => {
  const comandos = [];
  let liberada = false;
  const conn = {
    async query(sql) {
      comandos.push(sql);
      if (sql.includes("FOR UPDATE")) return { rows: [{ modo_funcionamento: "AUTOMATICO" }] };
      if (sql.includes("RETURNING modo_funcionamento")) return { rows: [{ modo_funcionamento: "FECHADA" }] };
      return { rows: [] };
    },
    release() { liberada = true; },
  };
  assert.equal(await alterarModoLoja(conn, { modo: "FECHADA", usuarioId: 3 }), "FECHADA");
  assert.equal(comandos[0], "BEGIN");
  assert.ok(comandos.some((sql) => sql.includes("INSERT INTO logs_auditoria")));
  assert.equal(comandos.at(-1), "COMMIT");
  assert.equal(liberada, true);
});

test("modo inválido não inicia transação e sempre libera a conexão", async () => {
  const comandos = [];
  let liberada = false;
  const conn = { query: async (sql) => { comandos.push(sql); return { rows: [] }; }, release() { liberada = true; } };
  await assert.rejects(alterarModoLoja(conn, { modo: "QUALQUER", usuarioId: 3 }), /inválido/);
  assert.deepEqual(comandos, []);
  assert.equal(liberada, true);
});
