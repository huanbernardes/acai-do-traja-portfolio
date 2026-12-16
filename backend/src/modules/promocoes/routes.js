const express = require("express");
const { pool } = require("../../config/db");
const { listarPublicas } = require("./service");

const router = express.Router();
router.get("/", async (req, res, next) => {
  try { res.json({ promocoes: await listarPublicas(pool) }); }
  catch (erro) { next(erro); }
});
module.exports = router;
