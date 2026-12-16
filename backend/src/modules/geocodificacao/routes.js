const express = require("express");
const { AppError, Errors } = require("../../utils/AppError");
const { consultarEndereco, validarCoordenadas } = require("./reversa");

const router = express.Router();
const cache = new Map();
const MAX_ENDERECOS_CACHE = 256;
let emAndamento = false;
let ultimaConsulta = 0;

function chave({ latitude, longitude }) {
  return `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
}

async function consultarRespeitandoLimite(coordenadas) {
  const agora = Date.now();
  for (const [id, entrada] of cache) {
    if (entrada.expiraEm <= agora) cache.delete(id);
  }
  const salvo = cache.get(chave(coordenadas));
  if (salvo && salvo.expiraEm > agora) return Promise.resolve(salvo.valor);

  if (emAndamento || agora - ultimaConsulta < 1000) {
    throw new AppError(429, "GEOCODIFICACAO_OCUPADA", "Tente novamente em instantes ou digite o endereço manualmente.");
  }
  emAndamento = true;
  try {
    ultimaConsulta = Date.now();
    const valor = await consultarEndereco(coordenadas);
    if (cache.size >= MAX_ENDERECOS_CACHE) cache.delete(cache.keys().next().value);
    cache.set(chave(coordenadas), { valor, expiraEm: Date.now() + 24 * 60 * 60 * 1000 });
    return valor;
  } finally {
    emAndamento = false;
  }
}

router.get("/reversa", async (req, res, next) => {
  try {
    const coordenadas = validarCoordenadas(req.query.latitude, req.query.longitude);
    if (!coordenadas) throw Errors.requisicaoInvalida("Latitude ou longitude inválida.");
    const resultado = await consultarRespeitandoLimite(coordenadas);
    res.set("Cache-Control", "private, max-age=86400");
    res.json({ ...resultado, ...coordenadas });
  } catch (erro) {
    if (erro.statusCode === 429) res.set("Retry-After", "1");
    if (erro.statusCode) return next(erro);
    next(new AppError(502, "GEOCODIFICACAO_INDISPONIVEL", "Não foi possível identificar o endereço. Digite-o manualmente."));
  }
});

module.exports = router;
