const express = require("express");
const rateLimiters = require("../../middlewares/rateLimiters");
const { finalizar, cotar } = require("./controller");

const router = express.Router();

// Checkout é público por definição: não recebe nem valida JWT de cliente.
router.post("/cotacao", rateLimiters.publico, cotar);
router.post("/", rateLimiters.criacaoPedido, finalizar);

module.exports = router;
