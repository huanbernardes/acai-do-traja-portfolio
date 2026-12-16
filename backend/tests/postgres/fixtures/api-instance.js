const app = require("../../../src/app");

const server = app.listen(0, "127.0.0.1", () => {
  if (process.send) process.send({ tipo: "pronta", porta: server.address().port });
});

function encerrar() {
  server.close(() => process.exit(0));
  server.closeAllConnections();
}

process.on("message", (mensagem) => {
  if (mensagem?.tipo === "encerrar") encerrar();
});
process.on("SIGTERM", encerrar);
