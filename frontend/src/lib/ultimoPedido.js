import { lerJSON, gravarJSON } from "./storage.js";

const CHAVE = "acai-do-traja.ultimo-pedido";
const CHAVE_HISTORICO = "acai-do-traja.historico-pedidos.v1";
const LIMITE_HISTORICO = 20;

function pedidoValido(pedido) {
  return pedido && typeof pedido.numero === "string" && Array.isArray(pedido.itens);
}

export function listarPedidosRecentes() {
  const historico = lerJSON(CHAVE_HISTORICO, []);
  if (Array.isArray(historico)) {
    const validos = historico.filter(pedidoValido).slice(0, LIMITE_HISTORICO);
    if (validos.length) return validos;
  }
  const legado = lerJSON(CHAVE, null);
  return pedidoValido(legado) ? [legado] : [];
}

export function lerUltimoPedido() {
  return listarPedidosRecentes()[0] || null;
}

export function salvarUltimoPedido(pedido) {
  const anteriores = listarPedidosRecentes();
  const identificador = pedido.codigo || pedido.numero;
  const historico = [pedido, ...anteriores.filter((item) => (item.codigo || item.numero) !== identificador)].slice(0, LIMITE_HISTORICO);
  gravarJSON(CHAVE_HISTORICO, historico);
  // Mantido por uma versão para compatibilidade com instalações anteriores.
  gravarJSON(CHAVE, pedido);
}

const DOZE_HORAS = 12 * 60 * 60 * 1000;

/** Último pedido feito neste aparelho, se ainda vale acompanhar (tem código e é de hoje). */
export function pedidoRecente(agora = Date.now()) {
  const pedido = lerUltimoPedido();
  if (!pedido?.codigo) return null;
  const feitoEm = new Date(pedido.criadoEm).getTime();
  return Number.isFinite(feitoEm) && agora - feitoEm <= DOZE_HORAS ? pedido : null;
}
