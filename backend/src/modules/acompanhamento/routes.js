const express = require("express");
const { pool } = require("../../config/db");
const { Errors } = require("../../utils/AppError");
const { consultarAcompanhamento } = require("./consulta");

const router = express.Router();

// Público por definição: a chave é o código aleatório do pedido, não um login.
router.get("/:codigo", async (req, res, next) => {
  try {
    const resultado = await consultarAcompanhamento(pool, req.params.codigo);
    if (!resultado) throw Errors.naoEncontrado("Não encontramos esse pedido. Confira o link.");
    res.set("Cache-Control", "no-store");
    res.json(resultado);
  } catch (erro) {
    next(erro);
  }
});

module.exports = router;
