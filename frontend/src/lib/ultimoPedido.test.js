import test from "node:test";
import assert from "node:assert/strict";

const dados = new Map();
global.window = { localStorage: {
  getItem: (chave) => dados.has(chave) ? dados.get(chave) : null,
  setItem: (chave, valor) => dados.set(chave, valor),
  removeItem: (chave) => dados.delete(chave),
} };

const { lerUltimoPedido, listarPedidosRecentes, salvarUltimoPedido } = await import("./ultimoPedido.js");

test("mantém vários pedidos recentes no mesmo navegador", () => {
  dados.clear();
  salvarUltimoPedido({ numero: "PED-0001", codigo: "a", itens: [] });
  salvarUltimoPedido({ numero: "PED-0002", codigo: "b", itens: [] });
  assert.deepEqual(listarPedidosRecentes().map((p) => p.numero), ["PED-0002", "PED-0001"]);
  assert.equal(lerUltimoPedido().numero, "PED-0002");
});

test("não duplica o mesmo pedido ao recuperar uma confirmação", () => {
  dados.clear();
  salvarUltimoPedido({ numero: "PED-0003", codigo: "c", total: 10, itens: [] });
  salvarUltimoPedido({ numero: "PED-0003", codigo: "c", total: 11, itens: [] });
  assert.equal(listarPedidosRecentes().length, 1);
  assert.equal(listarPedidosRecentes()[0].total, 11);
});
