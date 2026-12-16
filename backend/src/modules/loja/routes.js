const express = require("express");
const { pool } = require("../../config/db");
const { verifyToken, loadUsuario, requireAtivo, requireSenhaAtualizada } = require("../../middlewares/auth");
const { requireRole } = require("../../middlewares/rbac");
const rateLimiters = require("../../middlewares/rateLimiters");
const { alterarModoLoja, consultarStatusLoja } = require("./status");

const router = express.Router();
const protecao = [verifyToken, loadUsuario, requireAtivo, rateLimiters.autenticado, requireSenhaAtualizada, requireRole("administrador")];

router.patch("/status", protecao, async (req, res, next) => {
  let conn;
  try {
    conn = await pool.connect();
    await alterarModoLoja(conn, { modo: req.body?.modo, usuarioId: req.usuario.id });
    res.json(await consultarStatusLoja(pool));
  } catch (erro) {
    next(erro);
  }
});

module.exports = router;
