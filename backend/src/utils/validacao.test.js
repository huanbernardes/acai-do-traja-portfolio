const test = require("node:test");
const assert = require("node:assert/strict");
const {
  LIMITES,
  textoObrigatorio,
  emailNormalizado,
  senhaValida,
  traduzirErroPostgres,
} = require("./validacao");

test("texto obrigatório remove espaços e respeita o limite declarado", () => {
  assert.equal(textoObrigatorio("  Ana  ", "Nome", 120), "Ana");
  assert.throws(
    () => textoObrigatorio("x".repeat(121), "Nome", 120),
    { statusCode: 400, code: "REQUISICAO_INVALIDA" },
  );
  assert.throws(
    () => textoObrigatorio("   ", "Nome", 120),
    { statusCode: 400, code: "REQUISICAO_INVALIDA" },
  );
});

test("observação de pedido possui limite operacional de 250 caracteres", () => {
  assert.equal(LIMITES.observacao, 250);
});

test("e-mail é normalizado e rejeita formato ou tamanho incompatível", () => {
  assert.equal(emailNormalizado("  ANA@EXAMPLE.COM  "), "ana@example.com");
  assert.equal(emailNormalizado("sem-arroba"), null);
  assert.equal(emailNormalizado(`${"a".repeat(149)}@example.com`), null);
  assert.equal(LIMITES.email, 160);
});

test("senha exige 8 caracteres e no máximo 72 bytes para o bcrypt", () => {
  assert.equal(senhaValida("1234567"), false);
  assert.equal(senhaValida("12345678"), true);
  assert.equal(senhaValida("a".repeat(72)), true);
  assert.equal(senhaValida("a".repeat(73)), false);
  assert.equal(senhaValida("á".repeat(36)), true);
  assert.equal(senhaValida("á".repeat(37)), false);
  assert.equal(LIMITES.senhaBytes, 72);
});

test("erros previsíveis do PostgreSQL viram AppError sem expor constraint", () => {
  const unico = traduzirErroPostgres({ code: "23505", constraint: "usuarios_email_key", detail: "segredo" });
  assert.deepEqual(
    { statusCode: unico.statusCode, code: unico.code, message: unico.message },
    { statusCode: 409, code: "CONFLITO", message: "Já existe um registro com esses dados." },
  );
  assert.equal(traduzirErroPostgres({ code: "23503" }).statusCode, 409);
  for (const code of ["23502", "23514", "22001", "22P02"]) {
    const erro = traduzirErroPostgres({ code });
    assert.equal(erro.statusCode, 400);
    assert.equal(erro.code, "REQUISICAO_INVALIDA");
  }
  assert.equal(traduzirErroPostgres({ code: "08006" }), null);
});
