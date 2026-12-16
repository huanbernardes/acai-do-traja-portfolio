import test from "node:test";
import assert from "node:assert/strict";
import { destaqueDoStatus, etapasDoPedido, previsaoDoPedido, progressoDoPedido } from "./acompanhamento.js";

const base = {
  tipo_entrega: "RETIRADA",
  criado_em: "2026-09-29T04:14:00Z",
  em_preparo_em: "2026-09-29T04:16:00Z",
  pronto_em: null,
  saiu_entrega_em: null,
  entregue_em: null,
  cancelado_em: null,
};
const delivery = { ...base, tipo_entrega: "DELIVERY" };

test("retirada em preparo: recebido feito, preparo atual, o resto pendente", () => {
  const etapas = etapasDoPedido({ ...base, status: "EM_PREPARO" });
  assert.deepEqual(etapas.map((e) => e.estado), ["feita", "atual", "pendente", "pendente"]);
  assert.equal(etapas[0].hora, base.criado_em);
  assert.equal(etapas[1].hora, base.em_preparo_em);
  assert.equal(etapas[2].hora, null);
});

test("delivery tem a etapa extra 'saiu para entrega'", () => {
  const etapas = etapasDoPedido({ ...delivery, status: "SAIU_ENTREGA", pronto_em: "2026-09-29T04:30:00Z", saiu_entrega_em: "2026-09-29T04:33:00Z" });
  assert.deepEqual(etapas.map((e) => e.id), ["RECEBIDO", "EM_PREPARO", "PRONTO", "SAIU_ENTREGA", "ENTREGUE"]);
  assert.deepEqual(etapas.map((e) => e.estado), ["feita", "feita", "feita", "atual", "pendente"]);
  assert.equal(etapas[3].hora, "2026-09-29T04:33:00Z");
  assert.equal(etapasDoPedido({ ...base, status: "PRONTO" }).some((e) => e.id === "SAIU_ENTREGA"), false);
});

test("pedido entregue tem todas as etapas feitas, mesmo se pulou 'saiu'", () => {
  const etapas = etapasDoPedido({ ...delivery, status: "ENTREGUE", pronto_em: "2026-09-29T04:25:00Z", entregue_em: "2026-09-29T04:50:00Z" });
  assert.ok(etapas.every((e) => e.estado === "feita"));
  assert.equal(etapas[3].hora, null);
  assert.equal(etapas[4].hora, "2026-09-29T04:50:00Z");
});

test("pedido cancelado termina na etapa cancelada", () => {
  const etapas = etapasDoPedido({ ...base, status: "CANCELADO", cancelado_em: "2026-09-29T04:20:00Z" });
  assert.deepEqual(etapas.map((e) => e.estado), ["feita", "cancelada"]);
  assert.equal(progressoDoPedido({ ...base, status: "CANCELADO" }).atual, 0);
});

test("textos mudam entre retirada e delivery", () => {
  const r = etapasDoPedido({ ...base, status: "PRONTO" })[2];
  const d = etapasDoPedido({ ...delivery, status: "PRONTO" })[2];
  assert.match(r.titulo, /retirar/i);
  assert.match(d.texto, /entrega/i);
  assert.equal(destaqueDoStatus({ ...base, status: "ENTREGUE" }).titulo, "Pedido retirado");
  assert.equal(destaqueDoStatus({ ...delivery, status: "ENTREGUE" }).titulo, "Pedido entregue");
  assert.equal(destaqueDoStatus({ ...delivery, status: "SAIU_ENTREGA" }).titulo, "Saiu para entrega!");
});

test("progresso acompanha a etapa atual e o total depende do tipo", () => {
  assert.deepEqual(progressoDoPedido({ ...base, status: "EM_PREPARO" }), { atual: 2, total: 4 });
  assert.deepEqual(progressoDoPedido({ ...delivery, status: "SAIU_ENTREGA" }), { atual: 4, total: 5 });
  assert.deepEqual(progressoDoPedido({ ...delivery, status: "ENTREGUE" }), { atual: 5, total: 5 });
});

test("previsão de 35 a 45 min a partir da hora do pedido", () => {
  const criado = new Date(delivery.criado_em).getTime();
  const previsao = previsaoDoPedido({ ...delivery, status: "EM_PREPARO" }, criado + 10 * 60000);
  assert.equal(previsao.de.getTime(), criado + 35 * 60000);
  assert.equal(previsao.ate.getTime(), criado + 45 * 60000);
  assert.equal(previsao.rotulo, "Previsão de entrega");
  assert.equal(previsao.atrasado, false);
  assert.equal(previsaoDoPedido({ ...delivery, status: "EM_PREPARO" }, criado + 50 * 60000).atrasado, true);
});

test("previsão some quando o pedido já chegou ao cliente", () => {
  assert.equal(previsaoDoPedido({ ...delivery, status: "ENTREGUE" }), null);
  assert.equal(previsaoDoPedido({ ...delivery, status: "CANCELADO" }), null);
  assert.equal(previsaoDoPedido({ ...base, status: "PRONTO" }), null);
  assert.equal(previsaoDoPedido({ ...base, status: "EM_PREPARO" }).rotulo, "Previsão para retirar");
  assert.ok(previsaoDoPedido({ ...delivery, status: "SAIU_ENTREGA" }));
});

test("Pix pendente não promete prazo e Pix confirmado conta da confirmação", () => {
  const criado = "2026-09-29T20:00:00.000Z";
  const confirmado = "2026-09-29T20:10:00.000Z";
  assert.equal(previsaoDoPedido({ ...delivery, criado_em: criado, status: "RECEBIDO", status_pagamento: "PENDENTE" }), null);
  const previsao = previsaoDoPedido({ ...delivery, criado_em: criado, pagamento_confirmado_em: confirmado, status: "RECEBIDO", status_pagamento: "CONFIRMADO" });
  assert.equal(previsao.de.toISOString(), "2026-09-29T20:45:00.000Z");
});
