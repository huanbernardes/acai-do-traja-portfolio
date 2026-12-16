const test = require("node:test");
const assert = require("node:assert/strict");
const { statusLoja } = require("./horario");

test("loja abre todos os dias, das 17h30 às 23h15 em Fortaleza", () => {
  assert.equal(statusLoja(new Date("2026-10-05T17:30:00-03:00")).aberto, true);
  assert.equal(statusLoja(new Date("2026-10-07T20:00:00-03:00")).aberto, true);
  assert.equal(statusLoja(new Date("2026-10-11T23:14:59-03:00")).aberto, true);
});

test("loja fica fechada fora da janela de atendimento", () => {
  assert.equal(statusLoja(new Date("2026-10-05T17:29:59-03:00")).aberto, false);
  assert.equal(statusLoja(new Date("2026-10-05T23:15:00-03:00")).aberto, false);
});

test("homologação fica aberta até o corte automático de 05/10/2026", () => {
  assert.equal(statusLoja(new Date("2026-10-04T23:59:59-03:00"), { NODE_ENV: "production" }).aberto, true);
  assert.equal(statusLoja(new Date("2026-10-05T00:00:00-03:00"), { NODE_ENV: "production" }).aberto, false);
});

test("sobreposição abre somente em desenvolvimento depois do corte", () => {
  const foraDoHorario = new Date("2026-10-07T12:00:00-03:00");
  assert.equal(statusLoja(foraDoHorario, { NODE_ENV: "development", FORCAR_LOJA_ABERTA_TESTES: "true" }).aberto, true);
  assert.equal(statusLoja(foraDoHorario, { NODE_ENV: "production", FORCAR_LOJA_ABERTA_TESTES: "true" }).aberto, false);
});
