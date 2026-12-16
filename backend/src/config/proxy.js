const { isIP } = require("node:net");

function configurarProxy(app, env = process.env) {
  // Fora do ingresso público do Render, cabeçalhos não identificam o cliente.
  app.set("trust proxy", false);
  if (env.RENDER !== "true" || env.RENDER_SERVICE_TYPE !== "web") return;

  // O ingresso público do Render passa por Cloudflare, que fornece este IP.
  // Não usar posições de X-Forwarded-For: a cadeia contém proxies variáveis.
  // https://render.com/articles/host-pocketbase-on-render
  app.use((req, _res, next) => {
    const ip = req.get("cf-connecting-ip");
    if (isIP(ip || "")) {
      Object.defineProperties(req, {
        ip: { value: ip, configurable: true },
        ips: { value: [ip], configurable: true },
      });
    }
    // Ausência/valor inválido conserva o endereço do socket, sem confiar em XFF.
    next();
  });
}

module.exports = { configurarProxy };
