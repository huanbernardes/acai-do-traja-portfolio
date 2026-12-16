const express = require("express");
const { listar } = require("./controller");

const router = express.Router();

// Catálogo é público: o checkout convidado precisa consultar disponibilidade
// e preços de referência, que são recalculados novamente ao finalizar.
router.get("/", listar);

module.exports = router;
