const test = require("node:test");
const assert = require("node:assert/strict");
const { formatarEndereco, validarCoordenadas, consultarEndereco } = require("./reversa");

test("valida latitude e longitude antes de consultar o provedor", () => {
  assert.deepEqual(validarCoordenadas("-8.0123", "-34.9012"), { latitude: -8.0123, longitude: -34.9012 });
  assert.equal(validarCoordenadas("91", "0"), null);
  assert.equal(validarCoordenadas("0", "181"), null);
  assert.equal(validarCoordenadas("abc", "0"), null);
});

test("monta um endereço brasileiro curto e editável com os campos do OpenStreetMap", () => {
  const endereco = formatarEndereco({
    house_number: "123",
    road: "Rua Exemplo",
    suburb: "Ouro Preto",
    city: "Olinda",
    state: "Pernambuco",
    postcode: "53370-000",
  });
  assert.equal(endereco, "Rua Exemplo, 123, Ouro Preto, Olinda - PE, 53370-000");
});

test("consulta reversa identifica a aplicação e devolve endereço formatado", async () => {
  let chamada;
  const fetchFake = async (url, opcoes) => {
    chamada = { url: String(url), opcoes };
    return {
      ok: true,
      json: async () => ({ address: { road: "Rua Exemplo", suburb: "Bairro", city: "Olinda", state: "Pernambuco" } }),
    };
  };

  const resultado = await consultarEndereco({ latitude: -8.01, longitude: -34.9 }, fetchFake);
  assert.equal(resultado.endereco, "Rua Exemplo, Bairro, Olinda - PE");
  assert.match(chamada.url, /\/reverse\?/);
  assert.match(chamada.opcoes.headers["User-Agent"], /AcaiDoTraja/);
});
