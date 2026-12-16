const test = require("node:test");
const assert = require("node:assert/strict");
const { configuracaoPix, crc16Pix, lerCamposPix, payloadPixComValor } = require("./pix");

function payloadTeste({ valor } = {}) {
  const campos = [
    "000201", "52040000", "5303986",
    ...(valor ? [`54${String(valor.length).padStart(2, "0")}${valor}`] : []),
    "5802BR", "5904LOJA", "6006OLINDA", "62070503***",
  ].join("");
  const entradaCrc = `${campos}6304`;
  return `${entradaCrc}${crc16Pix(entradaCrc)}`;
}

test("publica Pix somente quando código e recebedor estão completos", () => {
  const payload = payloadTeste();
  assert.deepEqual(configuracaoPix({}), { disponivel: false });
  assert.deepEqual(configuracaoPix({ PIX_COPIA_COLA: payload, PIX_RECEBEDOR: "Loja Teste" }), {
    disponivel: true,
    copia_cola: payload,
    recebedor: "Loja Teste",
  });
});

test("recusa caracteres de controle e valores excessivos", () => {
  assert.deepEqual(configuracaoPix({ PIX_COPIA_COLA: "abc\n123", PIX_RECEBEDOR: "Loja" }), { disponivel: false });
  assert.deepEqual(configuracaoPix({ PIX_COPIA_COLA: "x".repeat(1025), PIX_RECEBEDOR: "Loja" }), { disponivel: false });
});

test("não confunde uma chave Pix isolada com o payload Copia e Cola", () => {
  assert.deepEqual(configuracaoPix({ PIX_COPIA_COLA: "12345678-abcd-4321-abcd-123456789012", PIX_RECEBEDOR: "Loja" }), { disponivel: false });
});

test("insere o valor exato do pedido e recalcula o CRC", () => {
  const resultado = payloadPixComValor(payloadTeste(), 19);
  const campos = lerCamposPix(resultado);
  assert.equal(campos.find((campo) => campo.id === "54").valor, "19.00");
  assert.equal(campos.filter((campo) => campo.id === "54").length, 1);
  assert.equal(campos.at(-1).valor, crc16Pix(resultado.slice(0, -4)));
});

test("substitui valor anterior e recusa valores inválidos", () => {
  const resultado = payloadPixComValor(payloadTeste({ valor: "1.00" }), "26.5");
  assert.equal(lerCamposPix(resultado).find((campo) => campo.id === "54").valor, "26.50");
  for (const valor of [0, -1, "19,00", "abc", undefined]) {
    assert.equal(payloadPixComValor(payloadTeste(), valor), null);
  }
});
