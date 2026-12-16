const { AppError } = require("../utils/AppError");
const { traduzirErroPostgres } = require("../utils/validacao");
const logger = require("../utils/logger");

// specs/seguranca/design.md: nunca retornar stack trace ou detalhe
// interno ao cliente em produção. Erros não mapeados viram 500
// genérico; o detalhe completo só vai para o log do servidor.
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
  }

  // Erros conhecidos do parser do Express também fazem parte do contrato
  // público. Não devem cair no 500 nem devolver detalhes do payload recebido.
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({
      error: { code: "JSON_INVALIDO", message: "O corpo da requisição contém JSON inválido." },
    });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      error: { code: "PAYLOAD_MUITO_GRANDE", message: "O corpo da requisição excede o limite permitido." },
    });
  }
  if (err?.type === "encoding.unsupported") {
    return res.status(415).json({
      error: { code: "CODIFICACAO_NAO_SUPORTADA", message: "Envie JSON sem compressão." },
    });
  }

  const erroBanco = traduzirErroPostgres(err);
  if (erroBanco) {
    return res.status(erroBanco.statusCode).json({
      error: { code: erroBanco.code, message: erroBanco.message },
    });
  }

  const caminho = logger.caminhoParaLog(req.path);
  const exposeDetail = process.env.NODE_ENV !== "production";
  logger.error("http_unhandled_error", {
    requestId: req.requestId,
    path: caminho,
    method: req.method,
    errorName: err?.name || "Error",
    ...(exposeDetail && caminho === req.path ? { stack: err?.stack } : {}),
  });

  return res.status(500).json({
    error: {
      code: "ERRO_INTERNO",
      message: "Ocorreu um erro interno. Tente novamente.",
      ...(exposeDetail ? { detalheDev: err.message } : {}),
    },
  });
}

module.exports = { errorHandler };
