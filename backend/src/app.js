const express = require("express");
require("dotenv").config();

const { helmetMiddleware, corsMiddleware } = require("./middlewares/security");
const rateLimiters = require("./middlewares/rateLimiters");
const { errorHandler } = require("./middlewares/errorHandler");
const { requestContext } = require("./middlewares/requestContext");
const { ping } = require("./config/db");
const { consultarStatusLoja } = require("./modules/loja/status");
const { configuracaoPix } = require("./config/pix");

const app = express();
require("./config/proxy").configurarProxy(app);

// specs/seguranca/design.md: ordem do pipeline.
app.use(requestContext);
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(express.json({ limit: "50kb", inflate: false })); // Somente JSON sem compressão.

// Healthcheck público: confirma que a API está de pé e que a conexão
// com o Postgres está funcionando, sem expor nenhum dado sensível.
app.get("/api/health", rateLimiters.publico, async (req, res, next) => {
  try {
    const dbOk = await ping();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? "ok" : "degradado",
      db: dbOk ? "conectado" : "indisponível",
    });
  } catch (err) {
    next(err);
  }
});
app.get("/api/loja/status", rateLimiters.publico, async (req, res, next) => {
  try {
    res.json(await consultarStatusLoja());
  } catch (erro) {
    next(erro);
  }
});
app.get("/api/loja/pix", rateLimiters.publico, (req, res) => res.json(configuracaoPix(process.env, req.query.valor)));

app.use("/api/auth", require("./modules/autenticacao/routes"));
app.use("/api/usuarios", require("./modules/usuarios/routes"));
app.use("/api/catalogo", rateLimiters.publico, require("./modules/catalogo/routes"));
app.use("/api/admin/catalogo", require("./modules/catalogo/admin.routes"));
app.use("/api/admin/promocoes", require("./modules/promocoes/admin.routes"));
app.use("/api/admin/loja", require("./modules/loja/routes"));
app.use("/api/promocoes", rateLimiters.publico, require("./modules/promocoes/routes"));
app.use("/api/checkout", require("./modules/checkout/routes"));
app.use("/api/acompanhamento", rateLimiters.publico, require("./modules/acompanhamento/routes"));
app.use("/api/geocodificacao", rateLimiters.publico, require("./modules/geocodificacao/routes"));
app.use("/api/pedidos", require("./modules/pedidos/routes"));

app.use((req, res, next) => {
  const { Errors } = require("./utils/AppError");
  next(Errors.naoEncontrado("Rota não existe."));
});

app.use(errorHandler);

module.exports = app;
