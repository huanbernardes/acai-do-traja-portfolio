import { requisitar } from "./client.js";

export const buscarCatalogo = (signal) => requisitar("/api/catalogo", { signal });

export const buscarStatusLoja = (signal) => requisitar("/api/loja/status", { signal });

export const buscarConfiguracaoPix = (valor, signal) =>
  requisitar(`/api/loja/pix?valor=${encodeURIComponent(Number(valor).toFixed(2))}`, { signal });

export const buscarEnderecoPorCoordenadas = (latitude, longitude, signal) =>
  requisitar(`/api/geocodificacao/reversa?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`, { signal });

export const cotarCarrinho = (itens, formaPagamento, cupom) => requisitar("/api/checkout/cotacao", {
  metodo: "POST",
  corpo: { itens, forma_pagamento: formaPagamento, ...(cupom ? { cupom } : {}) },
});

/** A chave de idempotência evita pedido duplicado se o cliente tocar duas vezes ou repetir após falha de rede. */
export async function enviarPedido(payload, chaveIdempotencia) {
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), 30000);
  try {
    return await requisitar("/api/checkout", {
    metodo: "POST",
    corpo: payload,
    cabecalhos: { "Idempotency-Key": chaveIdempotencia },
    signal: controle.signal,
  });
  } catch (erro) {
    if (erro.name === "AbortError") throw new Error("O servidor demorou para confirmar. O pedido pode ter sido registrado; use Retomar confirmação.");
    throw erro;
  } finally { clearTimeout(prazo); }
}

/** Consulta pública do andamento do pedido; o código é o da URL /pedido/<codigo>. */
export const buscarAcompanhamento = (codigo, signal) =>
  requisitar(`/api/acompanhamento/${encodeURIComponent(codigo)}`, { signal });
