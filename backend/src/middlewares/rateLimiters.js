const rateLimit = require("express-rate-limit");

// specs/seguranca/design.md: TASK-SEC-003.
// Parâmetros iniciais confirmados no requirements/design; store em
// memória no MVP (uma instância), migrar para Redis é ponto de
// evolução se o backend passar a rodar em múltiplas instâncias.

const PERFIS = Object.freeze({
  publico: { windowMs: 60 * 1000, limit: 60 },
  autenticado: { windowMs: 60 * 1000, limit: 120 },
  criacaoPedido: { windowMs: 60 * 1000, limit: 30 },
  login: { windowMs: 15 * 60 * 1000, limit: 10 },
});

const mensagemComum = { error: { code: "MUITAS_REQUISICOES", message: "Muitas requisições, tente novamente em instantes." } };
const opcoesBase = (perfil, message = mensagemComum) => ({
  ...PERFIS[perfil],
  standardHeaders: true,
  legacyHeaders: false,
  // config/proxy resolve req.ip sem confiar em XFF; esse cabeçalho é ignorado.
  // Mantém as demais validações (IP válido, trust proxy permissivo etc.).
  validate: { xForwardedForHeader: false },
  message,
});

function chaveAutenticada(req) {
  return req.usuario?.id ? `usuario:${req.usuario.id}` : `ip:${req.ip}`;
}

function criarLimitadores() {
  return {
    publico: rateLimit(opcoesBase("publico")),
    autenticado: rateLimit({
      ...opcoesBase("autenticado"),
      keyGenerator: chaveAutenticada,
    }),
    criacaoPedido: rateLimit(opcoesBase("criacaoPedido", {
      error: { code: "MUITAS_REQUISICOES", message: "Muitos pedidos em pouco tempo, aguarde um instante." },
    })),
    login: rateLimit(opcoesBase("login", {
      error: { code: "MUITAS_TENTATIVAS", message: "Muitas tentativas, aguarde alguns minutos." },
    })),
  };
}

module.exports = { ...criarLimitadores(), criarLimitadores, chaveAutenticada, PERFIS };
