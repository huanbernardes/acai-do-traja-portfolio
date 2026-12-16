import test from "node:test";
import assert from "node:assert/strict";
import { precoUnitario, valorCobradoOpcao } from "./precos.js";

test("creme repetido mostra e cobra o preço uma única vez", () => {
  const creme = { tipo: "CREME", nome: "Chocomenta", preco: 2, quantidade: 2 };
  assert.equal(valorCobradoOpcao(creme), 2);
  assert.equal(precoUnitario({ preco: 19, opcoes: [creme] }), 21);
});

test("opção que não é creme continua multiplicando preço pela quantidade", () => {
  const adicional = { tipo: "ADICIONAL", nome: "KitKat", preco: 2, quantidade: 2 };
  assert.equal(valorCobradoOpcao(adicional), 4);
  assert.equal(precoUnitario({ preco: 19, opcoes: [adicional] }), 23);
});

test("Açaí com creme não soma o preço cadastral dos sabores incluídos", () => {
  const creme = { tipo: "CREME", nome: "Cupuaçu", preco: 2, quantidade: 1 };
  assert.equal(precoUnitario({ tipo: "ACAI_COM_CREME", preco: 16, opcoes: [creme] }), 16);
});

test("Traja na tigela meio a meio soma R$ 2 do creme", () => {
  const creme = { tipo: "CREME", nome: "Cupuaçu", preco: 2, quantidade: 1 };
  assert.equal(precoUnitario({ tipo: "ACAI_TIGELA", preco: 14, opcoes: [creme] }), 16);
});
