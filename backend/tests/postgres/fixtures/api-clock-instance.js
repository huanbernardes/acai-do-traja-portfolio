// Relógio fictício exclusivo da integração; nunca importado pela API publicada.
const DateReal = Date;
let agora = DateReal.parse("2026-12-15T22:00:00.000Z");
global.Date = class extends DateReal {
  constructor(...args) { super(...(args.length ? args : [agora])); }
  static now() { return agora; }
};
process.on("message", (mensagem) => {
  if (mensagem?.tipo === "relogio") {
    agora = DateReal.parse(mensagem.agora);
    process.send({ tipo: "relogio", pronto: true });
  }
});
require("./api-instance");
