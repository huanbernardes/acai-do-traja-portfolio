function caminhoParaLog(caminho) {
  if (/^\/api\/acompanhamento\/.+/i.test(caminho)) return "/api/acompanhamento/:codigo";
  return caminho;
}

function escrever(nivel, evento, campos = {}) {
  const registro = JSON.stringify({
    timestamp: new Date().toISOString(),
    level: nivel,
    event: evento,
    ...campos,
  });

  if (nivel === "error") console.error(registro);
  else if (nivel === "warn") console.warn(registro);
  else console.log(registro);
}

module.exports = {
  caminhoParaLog,
  info(evento, campos) { escrever("info", evento, campos); },
  warn(evento, campos) { escrever("warn", evento, campos); },
  error(evento, campos) { escrever("error", evento, campos); },
};
