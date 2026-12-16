const helmet = require("helmet");
const cors = require("cors");
const { Errors } = require("../utils/AppError");

function origemLocal(origem) {
  try {
    const hostname = new URL(origem).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

function criarOrigensPermitidas(env = process.env) {
  const configuradas = [
    env.FRONTEND_URL,
    ...(env.CORS_ALLOWED_ORIGINS || "").split(","),
  ].map((origem) => origem?.trim()).filter(Boolean);
  if (env.NODE_ENV !== "production") configuradas.push("http://localhost:5173");
  return [...new Set(configuradas.filter((origem) => env.NODE_ENV !== "production" || !origemLocal(origem)))];
}

function criarCorsOptions(env = process.env) {
  const allowedOrigins = criarOrigensPermitidas(env);
  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(Errors.semPermissao("Origem não permitida por CORS."));
    },
    credentials: true,
  };
}

const corsOptions = criarCorsOptions();

module.exports = {
  helmetMiddleware: helmet(),
  corsMiddleware: cors(corsOptions),
  criarOrigensPermitidas,
  criarCorsOptions,
};
