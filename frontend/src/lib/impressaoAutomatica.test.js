import test from "node:test";
import assert from "node:assert/strict";
import { ativarImpressao, estadoInicial, lerImpressao, pedidosParaImprimir, registrarEnvio } from "./impressaoAutomatica.js";
const estado = { ativo: true, desde: "2026-12-02T20:00:00Z", enviados: [2] };
const pedidos = [
  { id: 4, status: "EM_PREPARO", criado_em: "2026-12-02T20:03:00Z", status_pagamento: "PENDENTE" },
  { id: 3, status: "RECEBIDO", criado_em: "2026-12-02T20:02:00Z" },
  { id: 2, status: "RECEBIDO", criado_em: "2026-12-02T20:01:00Z" },
  { id: 1, status: "RECEBIDO", criado_em: "2026-12-02T19:59:00Z" },
  { id: 5, status: "CANCELADO", criado_em: "2026-12-02T20:04:00Z" },
];
test("imprime novos em ordem, inclusive Pix pendente, sem históricos ou cancelados", () => {
  assert.deepEqual(pedidosParaImprimir(pedidos, estado).map((p) => p.id), [3, 4]);
  assert.deepEqual(pedidosParaImprimir(pedidos, estadoInicial()), []);
});
test("persistência evita reimpressão após recarregar ou receber ids como texto", () => {
  const salvo = registrarEnvio(estado, "3");
  const restaurado = lerImpressao({ getItem: () => JSON.stringify(salvo) });
  assert.deepEqual(pedidosParaImprimir(pedidos, restaurado).map((p) => p.id), [4]);
});
test("configuração incompleta não ativa impressão", () => {
  assert.equal(lerImpressao({ getItem: () => '{"ativo":true,"enviados":[]}' }).ativo, false);
});

test("ativação usa IDs do servidor mesmo com relógio do caixa adiantado", () => {
  const ativo = ativarImpressao(pedidos);
  const novo = { id: 6, status: "RECEBIDO", criado_em: "2026-12-02T19:00:00Z" };
  assert.deepEqual(pedidosParaImprimir([...pedidos, novo], ativo).map((p) => p.id), [6]);
  const restaurado = lerImpressao({ getItem: () => JSON.stringify(registrarEnvio(ativo, 6)) });
  assert.deepEqual(pedidosParaImprimir([...pedidos, novo], restaurado), []);
});

test("ativação em lista vazia e reativação preservam proteção contra duplicação", () => {
  const ativo = ativarImpressao([]);
  assert.deepEqual(pedidosParaImprimir(pedidos, ativo).map((p) => p.id), [1, 2, 3, 4]);
  const reativado = ativarImpressao([], registrarEnvio(ativo, 3));
  assert.deepEqual(pedidosParaImprimir(pedidos, reativado).map((p) => p.id), [1, 2, 4]);
});
