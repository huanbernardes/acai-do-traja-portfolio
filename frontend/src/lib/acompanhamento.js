import { LOJA } from "../config/loja.js";

/** Etapas que o cliente enxerga. No delivery há uma a mais: "saiu para entrega". */
export const ETAPAS_RETIRADA = ["RECEBIDO", "EM_PREPARO", "PRONTO", "ENTREGUE"];
export const ETAPAS_DELIVERY = ["RECEBIDO", "EM_PREPARO", "PRONTO", "SAIU_ENTREGA", "ENTREGUE"];
export const STATUS_FINAIS = new Set(["ENTREGUE", "CANCELADO"]);

const HORARIO_DA_ETAPA = {
  RECEBIDO: "criado_em",
  EM_PREPARO: "em_preparo_em",
  PRONTO: "pronto_em",
  SAIU_ENTREGA: "saiu_entrega_em",
  ENTREGUE: "entregue_em",
};

const retirada = (pedido) => pedido.tipo_entrega === "RETIRADA";
export const etapasDoTipo = (pedido) => (retirada(pedido) ? ETAPAS_RETIRADA : ETAPAS_DELIVERY);

function textosDaEtapa(etapa, pedido) {
  switch (etapa) {
    case "RECEBIDO":
      return { titulo: "Pedido recebido", texto: "A loja já recebeu o seu pedido." };
    case "EM_PREPARO":
      return { titulo: "Em preparo", texto: "Estamos montando o seu pedido." };
    case "PRONTO":
      return retirada(pedido)
        ? { titulo: "Pronto para retirar", texto: "Pode vir buscar no balcão." }
        : { titulo: "Pronto", texto: "Seu pedido está pronto e já vai sair para entrega." };
    case "SAIU_ENTREGA":
      return { titulo: "Saiu para entrega", texto: "Está a caminho do seu endereço." };
    default:
      return retirada(pedido)
        ? { titulo: "Retirado", texto: "Bom apetite!" }
        : { titulo: "Entregue", texto: "Bom apetite!" };
  }
}

/**
 * Linha do tempo do pedido. Cada etapa é "feita", "atual" ou "pendente";
 * um pedido cancelado mostra só o que aconteceu e termina em "cancelada".
 */
export function etapasDoPedido(pedido) {
  if (pedido.status === "CANCELADO") {
    return [
      { id: "RECEBIDO", ...textosDaEtapa("RECEBIDO", pedido), hora: pedido.criado_em, estado: "feita" },
      {
        id: "CANCELADO",
        titulo: "Pedido cancelado",
        texto: "A loja cancelou este pedido.",
        hora: pedido.cancelado_em || null,
        estado: "cancelada",
      },
    ];
  }

  const etapas = etapasDoTipo(pedido);
  const posicao = etapas.indexOf(pedido.status);
  return etapas.map((etapa, indice) => {
    const concluido = indice < posicao || pedido.status === "ENTREGUE";
    const estado = concluido ? "feita" : indice === posicao ? "atual" : "pendente";
    return {
      id: etapa,
      ...textosDaEtapa(etapa, pedido),
      hora: estado === "pendente" ? null : pedido[HORARIO_DA_ETAPA[etapa]] || null,
      estado,
    };
  });
}

/** Destaque no topo da tela: o que está acontecendo agora, em uma frase. */
export function destaqueDoStatus(pedido) {
  switch (pedido.status) {
    case "RECEBIDO":
      if (pedido.status_pagamento === "PENDENTE") {
        return { tom: "recebido", titulo: "Aguardando pagamento Pix", texto: "Pague pelo QR Code ou Copia e Cola. A loja confirma o recebimento separadamente do preparo." };
      }
      return { tom: "recebido", titulo: "Pedido enviado!", texto: "A loja já recebeu e vai confirmar em instantes." };
    case "EM_PREPARO":
      return { tom: "preparo", titulo: "Estamos preparando seu pedido", texto: "Fica pertinho: assim que ficar pronto, esta tela avisa." };
    case "PRONTO":
      return retirada(pedido)
        ? { tom: "pronto", titulo: "Pronto para retirar!", texto: "Pode vir buscar no balcão." }
        : { tom: "pronto", titulo: "Seu pedido está pronto!", texto: "Ele já vai sair para entrega." };
    case "SAIU_ENTREGA":
      return { tom: "entrega", titulo: "Saiu para entrega!", texto: "Seu pedido está a caminho do seu endereço." };
    case "ENTREGUE":
      return {
        tom: "entregue",
        titulo: retirada(pedido) ? "Pedido retirado" : "Pedido entregue",
        texto: "Bom apetite! Obrigado por pedir no Traja.",
      };
    case "CANCELADO":
      return { tom: "cancelado", titulo: "Pedido cancelado", texto: "Se precisar de ajuda, fale com a loja pelo WhatsApp." };
    default:
      return { tom: "recebido", titulo: "Acompanhe seu pedido", texto: "" };
  }
}

/** Para a barra de progresso: etapa atual (1..total) e quantas etapas existem. */
export function progressoDoPedido(pedido) {
  const etapas = etapasDoTipo(pedido);
  if (pedido.status === "CANCELADO") return { atual: 0, total: etapas.length };
  return { atual: Math.max(0, etapas.indexOf(pedido.status) + 1), total: etapas.length };
}

const MINUTO = 60 * 1000;

/**
 * Janela de previsão (estimativa do dono) contada a partir da hora do pedido.
 * Só existe enquanto o pedido ainda não chegou ao cliente: na retirada some quando fica pronto.
 */
export function previsaoDoPedido(pedido, agora = Date.now(), { min, max } = LOJA.previsaoMinutos) {
  if (pedido.status_pagamento === "PENDENTE") return null;
  const aberto = retirada(pedido)
    ? ["RECEBIDO", "EM_PREPARO"].includes(pedido.status)
    : ["RECEBIDO", "EM_PREPARO", "PRONTO", "SAIU_ENTREGA"].includes(pedido.status);
  const inicio = pedido.status_pagamento === "CONFIRMADO" && pedido.pagamento_confirmado_em
    ? pedido.pagamento_confirmado_em
    : pedido.criado_em;
  const criado = new Date(inicio).getTime();
  if (!aberto || !Number.isFinite(criado)) return null;
  const de = new Date(criado + min * MINUTO);
  const ate = new Date(criado + max * MINUTO);
  return {
    de,
    ate,
    rotulo: retirada(pedido) ? "Previsão para retirar" : "Previsão de entrega",
    atrasado: agora > ate.getTime(),
  };
}

export function primeiroNome(nome) {
  const texto = String(nome || "").trim();
  return texto ? texto[0].toUpperCase() + texto.slice(1) : "";
}
