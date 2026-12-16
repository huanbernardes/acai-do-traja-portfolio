import test from "node:test";
import assert from "node:assert/strict";
import { lerTentativa, salvarTentativa, removerTentativa, lerConclusao, salvarConclusao } from "./tentativaPedido.js";
function storage() {
  const valores = new Map();
  return { getItem: (k) => valores.get(k) ?? null, setItem: (k,v) => valores.set(k,v), removeItem: (k) => valores.delete(k) };
}
const tentativa = { chave: "mesma-chave", payload: { itens: [{ tamanho_id: 1 }], cotacao_hash: "abc" }, cotacao: { itens: [{ preco: 14 }] }, carrinhoId: "uid-1" };
test("recarregamento recupera a mesma chave, payload e cotação", () => {
  const db = storage();
  salvarTentativa(tentativa, db);
  assert.deepEqual(lerTentativa(db), tentativa);
});
test("falha no storage bloqueia envio em vez de perder proteção", () => {
  assert.throws(() => salvarTentativa(tentativa, { setItem() { throw new Error("quota"); } }), /quota/);
});
test("não remove tentativa de outra aba", () => {
  const db = storage();
  salvarTentativa(tentativa, db);
  removerTentativa("outra-chave", db);
  assert.ok(lerTentativa(db));
  removerTentativa(tentativa.chave, db);
  assert.equal(lerTentativa(db), null);
});
test("conclusão identifica carrinho já enviado, não uma nova compra", () => {
  const db = storage();
  salvarConclusao(tentativa, db);
  assert.equal(lerConclusao(db).carrinhoId, "uid-1");
  assert.notEqual(lerConclusao(db).carrinhoId, "uid-nova-compra");
});
