export const CHAVE_IMPRESSAO = "traja.impressao-automatica.v1";
export const estadoInicial = () => ({ ativo: false, desde: null, enviados: [] });

// IDs vêm da sequência do servidor; o relógio do caixa pode estar adiantado.
export function ativarImpressao(pedidos, anterior = estadoInicial()) {
  return {
    ...anterior,
    ativo: true,
    desde: new Date().toISOString(),
    ultimoIdInicial: Math.max(0, ...pedidos.map((pedido) => Number(pedido.id))),
  };
}

export function lerImpressao(storage) {
  const valor = JSON.parse(storage.getItem(CHAVE_IMPRESSAO) || "null");
  if (!valor || typeof valor.ativo !== "boolean" || !Array.isArray(valor.enviados)
    || (valor.ultimoIdInicial != null && !Number.isSafeInteger(valor.ultimoIdInicial))
    || (valor.ativo && !Number.isFinite(Date.parse(valor.desde)))) return estadoInicial();
  return valor;
}

export function pedidosParaImprimir(pedidos, estado) {
  if (!estado.ativo) return [];
  const enviados = new Set(estado.enviados.map(String));
  return pedidos.filter((pedido) => pedido.status !== "CANCELADO"
    && (estado.ultimoIdInicial != null
      ? Number(pedido.id) > estado.ultimoIdInicial
      : Date.parse(pedido.criado_em) >= Date.parse(estado.desde))
    && !enviados.has(String(pedido.id)))
    .sort((a, b) => Date.parse(a.criado_em) - Date.parse(b.criado_em));
}

export function registrarEnvio(estado, id) {
  return { ...estado, enviados: [...new Set([...estado.enviados.map(String), String(id)])].slice(-1000) };
}
