import test from "node:test";
import assert from "node:assert/strict";
import { cotacaoMudou } from "./cotacao.js";

const item = { tamanho_id: 1, produto_nome: "Açaí", tamanho_nome: "PP", preco: 14, opcoes: [{ id: 2, nome: "Oreo", tipo: "ADICIONAL", preco: 3 }] };
test("cotação idêntica não pede nova confirmação", () => {
  assert.equal(cotacaoMudou([item], { itens: [structuredClone(item)] }), false);
});
test("mudança compensada no total ainda exige revisão", () => {
  const novo = { ...item, preco: 15, opcoes: [{ ...item.opcoes[0], preco: 2 }] };
  assert.equal(cotacaoMudou([item], { itens: [novo] }), true);
});
test("renomear opção também exige revisão", () => {
  assert.equal(cotacaoMudou([item], { itens: [{ ...item, opcoes: [{ ...item.opcoes[0], nome: "KitKat" }] }] }), true);
});
test("mudança entre Meio a meio e Creme completo exige revisão", () => {
  const anterior = { ...item, modo_creme: "MEIO_A_MEIO" };
  const novo = { ...item, modo_creme: "CREME_COMPLETO" };
  assert.equal(cotacaoMudou([anterior], { itens: [novo] }), true);
});
