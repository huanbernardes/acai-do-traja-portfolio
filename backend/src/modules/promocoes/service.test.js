const test = require("node:test");
const assert = require("node:assert/strict");
const { calcularMelhorBeneficio, descontoDoCombo, descontoDoCupom, normalizarCodigo } = require("./service");

const tamanhoP = { id: 2, preco: "16.00" };
const preparados = [
  { tamanho: tamanhoP, quantidade: 1 },
  { tamanho: tamanhoP, quantidade: 1 },
];
const combo = { id: 1, tipo: "COMBO", titulo: "2 P por 30", tamanho_id: 2, quantidade_combo: 2, preco_promocional: "30.00", pedido_minimo: 0, max_aplicacoes_pedido: 1 };

test("combo considera unidades montadas separadamente e desconta apenas o preço-base", () => {
  assert.equal(descontoDoCombo(combo, preparados), 200);
  assert.equal(descontoDoCombo(combo, [{ tamanho: tamanhoP, quantidade: 1 }]), 0);
});

test("combo também pode ser configurado para uma unidade", () => {
  const comboUnitario = { ...combo, quantidade_combo: 1, preco_promocional: "15.00" };
  assert.equal(descontoDoCombo(comboUnitario, [{ tamanho: tamanhoP, quantidade: 1 }]), 100);
});

test("cupom percentual respeita pedido mínimo e teto", () => {
  const cupom = { desconto_tipo: "PERCENTUAL", desconto_valor: 20, desconto_maximo: 5, pedido_minimo: 20 };
  assert.equal(descontoDoCupom(cupom, 4000), 500);
  assert.throws(() => descontoDoCupom(cupom, 1900), /pedido mínimo/);
});

test("cupom por tamanho desconta somente os itens elegíveis com seus adicionais", () => {
  const cupom = { tamanho_id: 2, desconto_tipo: "PERCENTUAL", desconto_valor: 10, desconto_maximo: null, pedido_minimo: 30 };
  const itens = [
    { tamanho: tamanhoP, quantidade: 2, valor_unitario: 18 },
    { tamanho: { id: 3, preco: "20.00" }, quantidade: 1, valor_unitario: 20 },
  ];
  assert.equal(descontoDoCupom(cupom, 5600, itens), 360);
});

test("cupom por tamanho rejeita carrinho sem item participante", () => {
  const cupom = { tamanho_id: 2, desconto_tipo: "VALOR_FIXO", desconto_valor: 5, desconto_maximo: null, pedido_minimo: 0 };
  const itens = [{ tamanho: { id: 3 }, quantidade: 1, valor_unitario: 20 }];
  assert.throws(() => descontoDoCupom(cupom, 2000, itens), /não é válido/);
});

test("cupom antigo sem tamanho continua valendo para o carrinho inteiro", () => {
  const cupom = { tamanho_id: null, desconto_tipo: "PERCENTUAL", desconto_valor: 10, desconto_maximo: null, pedido_minimo: 0 };
  assert.equal(descontoDoCupom(cupom, 5000, []), 500);
});

test("promoções não acumulam e a maior vantagem prevalece", async () => {
  const cupom = { id: 2, tipo: "CUPOM", titulo: "Cinco reais", codigo: "MENOS5", desconto_tipo: "VALOR_FIXO", desconto_valor: 5, pedido_minimo: 0 };
  const banco = { query: async (sql) => ({ rows: sql.includes("tipo='COMBO'") ? [combo] : [cupom] }) };
  const melhor = await calcularMelhorBeneficio(banco, preparados, 3200, "menos5");
  assert.equal(melhor.publico.codigo, "MENOS5");
  assert.equal(melhor.descontoCentavos, 500);
});

test("normalização de cupom aceita formato seguro e rejeita entrada arbitrária", () => {
  assert.equal(normalizarCodigo("  oferta_10 "), "OFERTA_10");
  assert.throws(() => normalizarCodigo("x; drop table"), /3 a 30/);
});
