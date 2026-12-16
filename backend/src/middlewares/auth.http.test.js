const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { SignJWT } = require("jose");
const { pool } = require("../config/db");
const { getJwtSecret, jwtIssuer, jwtAudience } = require("../config/auth");
const { errorHandler } = require("./errorHandler");
const { requireSenhaAtualizada } = require("./auth");

const SEGREDO_TESTE = "0123456789abcdef0123456789abcdef";

async function token({ sub = "7", issuer = jwtIssuer, audience = jwtAudience, expiracao, segredo } = {}) {
  const agora = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(sub)
    .setIssuedAt(agora)
    .setExpirationTime(expiracao ?? agora + 3600)
    .sign(segredo || getJwtSecret());
}

async function iniciar(app, t) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

async function requisitar(base, caminho, { bearer, method = "GET", body, headers = {} } = {}) {
  const resposta = await fetch(`${base}${caminho}`, {
    method,
    headers: {
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: resposta.status,
    body: resposta.status === 204 ? null : await resposta.json(),
  };
}

function adulterarAssinatura(jwt) {
  const partes = jwt.split(".");
  partes[2] = `${partes[2][0] === "a" ? "b" : "a"}${partes[2].slice(1)}`;
  return partes.join(".");
}

test("HTTP de autenticação rejeita token ausente, inválido, adulterado, expirado e claims incorretos", async (t) => {
  const segredoAnterior = process.env.AUTH_JWT_SECRET;
  process.env.AUTH_JWT_SECRET = SEGREDO_TESTE;
  t.after(() => { process.env.AUTH_JWT_SECRET = segredoAnterior; });

  let consultas = 0;
  t.mock.method(pool, "query", async () => { consultas += 1; return { rows: [] }; });
  const app = express();
  app.use("/api/auth", require("../modules/autenticacao/routes"));
  app.use(errorHandler);
  const base = await iniciar(app, t);

  const valido = await token();
  const casos = [
    undefined,
    "token-invalido",
    adulterarAssinatura(valido),
    await token({ expiracao: Math.floor(Date.now() / 1000) - 60 }),
    await token({ issuer: "emissor-incorreto" }),
    await token({ audience: "audiencia-incorreta" }),
    await token({ sub: "nao-numerico" }),
    await token({ segredo: new TextEncoder().encode("fedcba9876543210fedcba9876543210") }),
  ];

  for (const bearer of casos) {
    const resposta = await requisitar(base, "/api/auth/me", { bearer });
    assert.equal(resposta.status, 401);
    assert.equal(resposta.body.error.code, "NAO_AUTENTICADO");
  }
  assert.equal(consultas, 0, "token recusado não deve consultar o usuário");
});

test("HTTP relê usuário, bloqueia removido/inativo e usa o papel atual do banco", async (t) => {
  const segredoAnterior = process.env.AUTH_JWT_SECRET;
  process.env.AUTH_JWT_SECRET = SEGREDO_TESTE;
  t.after(() => { process.env.AUTH_JWT_SECRET = segredoAnterior; });

  let usuarioAtual = null;
  t.mock.method(pool, "query", async (sql) => {
    if (sql.includes("FROM usuarios WHERE id")) {
      return { rows: usuarioAtual ? [{ ...usuarioAtual }] : [] };
    }
    if (sql.includes("SELECT * FROM produtos")) return { rows: [] };
    throw new Error(`SQL inesperado no teste HTTP: ${sql}`);
  });

  const app = express();
  app.use(express.json({ limit: "50kb" }));
  app.use("/api/auth", require("../modules/autenticacao/routes"));
  app.use("/api/admin/catalogo", require("../modules/catalogo/admin.routes"));
  app.use("/api/usuarios", require("../modules/usuarios/routes"));
  app.use(errorHandler);
  const base = await iniciar(app, t);
  const bearer = await token();

  const removido = await requisitar(base, "/api/auth/me", { bearer });
  assert.equal(removido.status, 401);

  usuarioAtual = { id: 7, nome: "Ana", email: "ana@example.com", senha_hash: "nao-deve-sair", role: "atendente", ativo: false };
  const inativo = await requisitar(base, "/api/auth/me", { bearer });
  assert.equal(inativo.status, 403);

  usuarioAtual.ativo = true;
  const sessao = await requisitar(base, "/api/auth/me", { bearer });
  assert.equal(sessao.status, 200);
  assert.deepEqual(sessao.body.usuario, {
    id: 7, nome: "Ana", email: "ana@example.com", role: "atendente", ativo: true, troca_senha_obrigatoria: false,
  });
  assert.equal(Object.hasOwn(sessao.body.usuario, "senha_hash"), false);
  assert.equal((await requisitar(base, "/api/auth/logout", { bearer, method: "POST" })).status, 204);

  const catalogoNegado = await requisitar(base, "/api/admin/catalogo/produtos?role=administrador&usuario_id=1", {
    bearer,
    method: "POST",
    headers: { "x-role": "administrador", "x-usuario-id": "1" },
    body: { nome: "Injetado", tipo: "MELHORADO", role: "administrador", usuario_id: 1 },
  });
  assert.equal(catalogoNegado.status, 403);
  const equipeNegada = await requisitar(base, "/api/usuarios?role=administrador&usuario_id=1", {
    bearer,
    headers: { "x-role": "administrador", "x-usuario-id": "1" },
  });
  assert.equal(equipeNegada.status, 403);

  usuarioAtual.role = "administrador";
  const catalogoPermitido = await requisitar(base, "/api/admin/catalogo/produtos", { bearer });
  assert.equal(catalogoPermitido.status, 200);
  assert.deepEqual(catalogoPermitido.body, { produtos: [] });
});

test("senha provisória bloqueia rotas internas até a substituição", () => {
  let erro;
  let prosseguiu = false;
  requireSenhaAtualizada(
    { usuario: { troca_senha_obrigatoria: true } },
    {},
    (falha) => { erro = falha; prosseguiu = !falha; },
  );
  assert.equal(erro.statusCode, 403);
  assert.match(erro.message, /senha provisória/i);

  requireSenhaAtualizada(
    { usuario: { troca_senha_obrigatoria: false } },
    {},
    (falha) => { erro = falha; prosseguiu = !falha; },
  );
  assert.equal(prosseguiu, true);
});
