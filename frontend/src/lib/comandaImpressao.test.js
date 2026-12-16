import test from "node:test";
import assert from "node:assert/strict";
import { montarDadosComanda } from "./comandaImpressao.js";

const detalhe = {
  pedido: {
    id: 42,
    numero: "PED-0042",
    status: "EM_PREPARO",
    criado_em: "2026-09-30T22:10:00.000Z",
    cliente_nome: "Ana",
    cliente_telefone: "(81) 99999-0000",
    tipo_entrega: "DELIVERY",
    endereco_entrega: "Rua das Flores, 10",
    forma_pagamento: "DINHEIRO",
    troco_para: "50.00",
    valor_total: "26.00",
  },
  itens: [{
    id: 7,
    quantidade: 1,
    produto_nome: "Ninho",
    produto_tipo: "BROWNIE",
    tamanho_nome: "Unidade",
    subtotal: "8.00",
    observacao: "Sem cobertura",
    opcoes: [],
  }],
};

test("monta uma comanda operacional completa e explicitamente não fiscal", () => {
  const dados = montarDadosComanda(detalhe, new Date("2026-09-30T23:00:00.000Z"));

  assert.equal(dados.numero, "PED-0042");
  assert.equal(dados.avisoFiscal, "NÃO É DOCUMENTO FISCAL");
  assert.equal(dados.cliente.nome, "Ana");
  assert.equal(dados.entrega.endereco, "Rua das Flores, 10");
  assert.equal(dados.pagamento.forma, "Dinheiro");
  assert.equal(dados.pagamento.trocoPara, 50);
  assert.equal(dados.pagamento.levarTroco, 24);
  assert.equal(dados.itens[0].nome, "Brownie de Ninho");
  assert.equal(dados.itens[0].observacao, "Sem cobertura");
});

test("comanda não inventa CPF, CNPJ, troco ou endereço para retirada", () => {
  const dados = montarDadosComanda({
    pedido: {
      ...detalhe.pedido,
      tipo_entrega: "RETIRADA",
      endereco_entrega: null,
      forma_pagamento: "PIX",
      status_pagamento: "PENDENTE",
      troco_para: null,
    },
    itens: detalhe.itens,
  });

  assert.equal(dados.entrega.endereco, null);
  assert.equal(dados.pagamento.trocoPara, null);
  assert.equal(dados.pagamento.levarTroco, null);
  assert.equal(dados.pagamento.situacao, "Aguardando confirmação");
  assert.equal("cpf" in dados.loja, false);
  assert.equal("cnpj" in dados.loja, false);
});
