const { TextEncoder } = require("util");

const encoder = new TextEncoder();
const jwtIssuer = "acai-do-traja-api";
const jwtAudience = "acai-do-traja-painel";
const jwtExpiresIn = process.env.AUTH_JWT_EXPIRES_IN || "8h";

function getJwtSecret() {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_JWT_SECRET deve ter ao menos 32 caracteres.");
  }
  return encoder.encode(secret);
}

module.exports = { getJwtSecret, jwtIssuer, jwtAudience, jwtExpiresIn };
