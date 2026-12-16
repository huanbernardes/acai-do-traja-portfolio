const bcrypt = require("bcryptjs");
const { pool } = require("../config/db");
const { LIMITES, textoObrigatorio, emailNormalizado, senhaValida } = require("../utils/validacao");
const { salvarAdministrador } = require("./admin");

async function run() {
  const nome = textoObrigatorio(process.env.ADMIN_NOME, "ADMIN_NOME", LIMITES.nomeUsuario);
  const email = emailNormalizado(process.env.ADMIN_EMAIL);
  const senha = process.env.ADMIN_SENHA;

  if (!email || !senhaValida(senha)) {
    throw new Error(`Defina ADMIN_EMAIL válido e ADMIN_SENHA entre ${LIMITES.senhaCaracteresMin} caracteres e ${LIMITES.senhaBytes} bytes.`);
  }

  const senhaHash = await bcrypt.hash(senha, 12);
  const usuario = await salvarAdministrador(pool, { nome, email, senhaHash });
  console.log(`Administrador pronto: ${usuario.email}`);
}

run()
  .catch((err) => {
    console.error("Falha ao preparar administrador:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
