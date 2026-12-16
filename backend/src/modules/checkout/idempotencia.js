const { createHash } = require("node:crypto");
const { AppError } = require("../../utils/AppError");

function assinaturaPedido(body) {
  // Apenas campos que pertencem ao contrato; ordem das propriedades não importa.
  return createHash("sha256").update(JSON.stringify({
    nome: body.nome.trim(), telefone: body.telefone.replace(/\D/g, ""),
    endereco: body.tipo_entrega === "RETIRADA" ? null : body.endereco?.trim(),
    latitude: body.tipo_entrega === "RETIRADA" ? null : (body.latitude ?? null),
    longitude: body.tipo_entrega === "RETIRADA" ? null : (body.longitude ?? null),
    tipo_entrega: body.tipo_entrega || "DELIVERY", forma_pagamento: body.forma_pagamento,
    troco_para: body.forma_pagamento === "DINHEIRO" ? (body.troco_para ?? null) : null,
    cupom: typeof body.cupom === "string" ? body.cupom.trim().toUpperCase() : null,
    itens: body.itens.map((item) => ({
      tamanho_id: item?.tamanho_id, quantidade: item?.quantidade,
      modo_creme: item?.modo_creme ?? null,
      observacao: typeof item?.observacao === "string" ? item.observacao.trim() : "",
      opcoes: Array.isArray(item?.opcoes) ? item.opcoes.map((o) => ({ id: o?.id, quantidade: o?.quantidade })) : item?.opcoes,
    })),
  })).digest("hex");
}

async function recuperarPedido(conn, chave, hash) {
  // Lock transacional compartilhado por todas as instâncias da API. Liberado no
  // COMMIT/ROLLBACK; em READ COMMITTED o SELECT após a espera vê o pedido vencedor.
  await conn.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [chave]);
  const result = await conn.query("SELECT requisicao_hash, resposta_checkout FROM pedidos WHERE idempotency_key=$1", [chave]);
  if (!result.rows.length) return null;
  const anterior = result.rows[0];
  if (anterior.requisicao_hash !== hash || !anterior.resposta_checkout) {
    throw new AppError(409, "CHAVE_IDEMPOTENCIA_CONFLITANTE", "Esta tentativa pertence a outro pedido ou a uma versão antiga. Confira com a loja antes de iniciar outro pedido.");
  }
  return { ...anterior.resposta_checkout, repetido: true };
}

module.exports = { assinaturaPedido, recuperarPedido };
