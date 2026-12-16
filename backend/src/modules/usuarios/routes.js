const express = require("express");

const {
  verifyToken,
  loadUsuario,
  requireAtivo,
  requireSenhaAtualizada,
} = require("../../middlewares/auth");

const { requireRole } = require("../../middlewares/rbac");
const rateLimiters = require("../../middlewares/rateLimiters");

const {
  listar,
  criar,
  atualizar,
} = require("./controller");

const router = express.Router();

const somenteAdministrador = [
  verifyToken,
  loadUsuario,
  requireAtivo,
  rateLimiters.autenticado,
  requireSenhaAtualizada,
  requireRole("administrador"),
];

router.get("/", somenteAdministrador, listar);

router.post("/", somenteAdministrador, criar);

router.patch("/:id", somenteAdministrador, atualizar);

module.exports = router;
