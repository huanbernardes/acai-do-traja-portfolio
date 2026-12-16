const { randomUUID } = require("node:crypto");
const logger = require("../utils/logger");

const ID_SEGURO = /^[A-Za-z0-9._:-]{1,100}$/;

function requestContext(req, res, next) {
  const recebido = req.get("x-request-id");
  req.requestId = ID_SEGURO.test(recebido || "") ? recebido : randomUUID();
  res.setHeader("X-Request-Id", req.requestId);

  const caminho = logger.caminhoParaLog(req.path);
  const inicio = process.hrtime.bigint();
  res.once("finish", () => {
    const duracaoMs = Number(process.hrtime.bigint() - inicio) / 1e6;
    logger.info("http_request_completed", {
      requestId: req.requestId,
      method: req.method,
      path: caminho,
      statusCode: res.statusCode,
      durationMs: Number(duracaoMs.toFixed(2)),
    });
  });

  next();
}

module.exports = { requestContext };
