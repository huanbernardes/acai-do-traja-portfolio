const test = require("node:test");
const assert = require("node:assert/strict");
const { registrarAuditoria, sanitizarDadosAuditoria } = require("./auditoria");

test("auditoria mantém somente campos permitidos e remove segredos aninhados", () => {
  assert.deepEqual(sanitizarDadosAuditoria("usuarios", {
    nome: "Atendente",
    role: "atendente",
    ativo: true,
    email: "pessoal@example.com",
    senha: "não pode aparecer",
    token: "não pode aparecer",
  }), { nome: "Atendente", role: "atendente", ativo: true });

  assert.deepEqual(sanitizarDadosAuditoria("tamanhos", {
    nome: "M",
    regras: { max_frutas: 2, senha_hash: "oculto", token: "oculto" },
    campo_desconhecido: "descartado",
  }), { nome: "M", regras: { max_frutas: 2 } });

  assert.deepEqual(sanitizarDadosAuditoria("opcoes_catalogo", {
    nome: "Granola",
    ordem: 3,
    max_por_item: 1,
    campo_desconhecido: "descartado",
  }), { nome: "Granola", ordem: 3, max_por_item: 1 });

  assert.deepEqual(sanitizarDadosAuditoria("configuracoes_loja", {
    modo_funcionamento: "FECHADA",
    segredo: "descartado",
  }), { modo_funcionamento: "FECHADA" });
});

test("entidade sem allowlist não persiste payload arbitrário", () => {
  assert.equal(sanitizarDadosAuditoria("desconhecida", { segredo: "x", qualquer: "y" }), null);
});

test("registrarAuditoria envia ao banco apenas o payload sanitizado", async () => {
  let valores;
  const conn = { async query(_sql, params) { valores = params; } };
  await registrarAuditoria({
    usuarioId: 2,
    acao: "USUARIO_CRIADO",
    entidade: "usuarios",
    entidadeId: 5,
    depois: { nome: "Operador", role: "atendente", ativo: true, senha_hash: "hash", token: "jwt" },
  }, conn);
  assert.deepEqual(valores, [
    2,
    "USUARIO_CRIADO",
    "usuarios",
    5,
    null,
    JSON.stringify({ nome: "Operador", role: "atendente", ativo: true }),
  ]);
});
