function textoConfigurado(valor, limite) {
  if (typeof valor !== "string") return "";
  const texto = valor.trim();
  if (!texto || texto.length > limite || /[\u0000-\u001f\u007f]/.test(texto)) return "";
  return texto;
}

function crc16Pix(texto) {
  let crc = 0xffff;
  for (const byte of Buffer.from(texto, "utf8")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function lerCamposPix(payload) {
  const campos = [];
  let cursor = 0;
  while (cursor < payload.length) {
    const id = payload.slice(cursor, cursor + 2);
    const tamanhoTexto = payload.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(tamanhoTexto)) return null;
    const tamanho = Number(tamanhoTexto);
    const fim = cursor + 4 + tamanho;
    if (fim > payload.length) return null;
    campos.push({ id, valor: payload.slice(cursor + 4, fim) });
    cursor = fim;
  }
  return campos;
}

function codificarCampo({ id, valor }) {
  return `${id}${String(valor.length).padStart(2, "0")}${valor}`;
}

function payloadPixValido(payload) {
  if (!/^000201[ -~]{20,1012}6304[0-9a-f]{4}$/i.test(payload)) return false;
  const campos = lerCamposPix(payload);
  if (!campos || campos.at(-1)?.id !== "63" || campos.at(-1)?.valor.length !== 4) return false;
  return crc16Pix(payload.slice(0, -4)) === campos.at(-1).valor.toUpperCase();
}

function normalizarValorPix(valor) {
  if (typeof valor !== "string" && typeof valor !== "number") return null;
  const texto = String(valor).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(texto)) return null;
  const numero = Number(texto);
  if (!Number.isFinite(numero) || numero <= 0 || numero >= 10_000_000_000) return null;
  return numero.toFixed(2);
}

function payloadPixComValor(payload, valor) {
  if (!payloadPixValido(payload)) return null;
  const valorFormatado = normalizarValorPix(valor);
  if (!valorFormatado) return null;

  const campos = lerCamposPix(payload).filter((campo) => !["54", "63"].includes(campo.id));
  const antesDoPais = campos.findIndex((campo) => campo.id === "58");
  campos.splice(antesDoPais >= 0 ? antesDoPais : campos.length, 0, { id: "54", valor: valorFormatado });
  const semCrc = campos.map(codificarCampo).join("");
  const entradaCrc = `${semCrc}6304`;
  return `${entradaCrc}${crc16Pix(entradaCrc)}`;
}

function configuracaoPix(ambiente = process.env, valor = undefined) {
  const copiaCola = textoConfigurado(ambiente.PIX_COPIA_COLA, 1024);
  const recebedor = textoConfigurado(ambiente.PIX_RECEBEDOR, 120);
  if (!payloadPixValido(copiaCola) || !recebedor) return { disponivel: false };
  const payload = valor === undefined ? copiaCola : payloadPixComValor(copiaCola, valor);
  if (!payload) return { disponivel: false };
  return { disponivel: true, copia_cola: payload, recebedor };
}

module.exports = { configuracaoPix, crc16Pix, lerCamposPix, payloadPixComValor, payloadPixValido };
