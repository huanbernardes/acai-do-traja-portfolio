const express = require("express");

const {
  verifyToken,
  loadUsuario,
  requireAtivo,
} = require("../../middlewares/auth");

const rateLimiters = require("../../middlewares/rateLimiters");
const { alterarSenha, login, logout, me } = require("./controller");

const router = express.Router();
const acessoAutenticado = [verifyToken, loadUsuario, requireAtivo, rateLimiters.autenticado];

router.post("/login", rateLimiters.login, login);
router.get("/me", acessoAutenticado, me);
router.post("/logout", acessoAutenticado, logout);
router.patch("/senha", acessoAutenticado, alterarSenha);

module.exports = router;
