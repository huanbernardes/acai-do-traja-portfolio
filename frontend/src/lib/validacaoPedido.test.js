import test from "node:test";
import assert from "node:assert/strict";
import {
  LIMITES_PEDIDO,
  erroEncerraTentativa,
  validarLimitesPedido,
} from "./validacaoPedido.js";

test("bloqueia endereço e observação acima dos limites antes da requisição", () => {
  assert.deepEqual(
    validarLimitesPedido({
      tipo_entrega: "DELIVERY",
      endereco: "e".repeat(LIMITES_PEDIDO.endereco + 1),
      itens: [{ observacao: "o".repeat(LIMITES_PEDIDO.observacao + 1) }],
    }),
    {
      endereco: "O endereço deve ter no máximo 500 caracteres.",
      itens: "A observação de cada item deve ter no máximo 250 caracteres. Edite o item antes de continuar.",
    },
  );
});

test("aceita textos exatamente no limite e ignora endereço na retirada", () => {
  assert.deepEqual(
    validarLimitesPedido({
      tipo_entrega: "DELIVERY",
      endereco: "e".repeat(LIMITES_PEDIDO.endereco),
      itens: [{ observacao: "o".repeat(LIMITES_PEDIDO.observacao) }],
    }),
    {},
  );
  assert.deepEqual(
    validarLimitesPedido({ tipo_entrega: "RETIRADA", endereco: "e".repeat(501), itens: [] }),
    {},
  );
});

test("413 encerra a tentativa inválida sem tratar indisponibilidade temporária como definitiva", () => {
  assert.equal(erroEncerraTentativa({ status: 413 }), true);
  assert.equal(erroEncerraTentativa({ status: 400 }), true);
  assert.equal(erroEncerraTentativa({ status: 422 }), true);
  assert.equal(erroEncerraTentativa({ status: 409, code: "CONFLITO" }), true);
  assert.equal(erroEncerraTentativa({ status: 429 }), false);
  assert.equal(erroEncerraTentativa({ status: 503 }), false);
});
