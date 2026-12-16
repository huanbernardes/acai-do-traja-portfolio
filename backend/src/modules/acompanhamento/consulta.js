const CODIGO_VALIDO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Visão pública de um pedido: só o que o cliente precisa para acompanhar.
 * Não expõe telefone, endereço, troco nem o id interno.
 */
async function consultarAcompanhamento(pool, codigo) {
  if (typeof codigo !== "string" || !CODIGO_VALIDO.test(codigo)) return null;

  const pedidoResult = await pool.query(
    `SELECT id, numero, status, status_pagamento, tipo_entrega, forma_pagamento,
            subtotal, desconto, valor_total, taxa_pagamento, promocao_titulo_snapshot, cupom_codigo_snapshot,
            cliente_nome_snapshot AS cliente_nome,
            criado_em, pagamento_confirmado_em, em_preparo_em, pronto_em, saiu_entrega_em, entregue_em, cancelado_em
     FROM pedidos
     WHERE codigo_acompanhamento = $1`,
    [codigo.toLowerCase()],
  );
  if (!pedidoResult.rows.length) return null;
  const pedido = pedidoResult.rows[0];

  const itensResult = await pool.query(
    `SELECT i.id, i.quantidade, i.preco_snapshot, i.modo_creme,
            i.produto_nome_snapshot AS produto_nome,
            i.produto_tipo_snapshot AS produto_tipo,
            i.nome_snapshot AS tamanho_nome
     FROM itens_pedido i
     WHERE i.pedido_id = $1
     ORDER BY i.id`,
    [pedido.id],
  );
  const opcoesResult = await pool.query(
    `SELECT po.item_pedido_id, po.quantidade, po.preco_snapshot, po.nome_snapshot AS nome, po.tipo,
            COALESCE(catalogo.ordem, 2147483647) AS ordem
     FROM pedido_opcoes po
     LEFT JOIN opcoes_catalogo catalogo ON catalogo.id = po.opcao_id
     WHERE po.pedido_id = $1
     ORDER BY po.item_pedido_id, po.tipo, COALESCE(catalogo.ordem, 2147483647), po.nome_snapshot, po.id`,
    [pedido.id],
  );

  const opcoesPorItem = new Map();
  for (const opcao of opcoesResult.rows) {
    const lista = opcoesPorItem.get(opcao.item_pedido_id) || [];
    lista.push({
      tipo: opcao.tipo,
      nome: opcao.nome,
      quantidade: opcao.quantidade,
      preco: Number(opcao.preco_snapshot),
      ordem: Number(opcao.ordem),
    });
    opcoesPorItem.set(opcao.item_pedido_id, lista);
  }

  const itens = itensResult.rows.map((item) => {
    const opcoes = opcoesPorItem.get(item.id) || [];
    const valorCreme = opcoes
      .filter((o) => o.tipo === "CREME")
      .reduce((maior, o) => Math.max(maior, o.preco), 0);
    const valorDemais = opcoes
      .filter((o) => o.tipo !== "CREME")
      .reduce((total, o) => total + o.preco * o.quantidade, 0);
    const unitario = Number(item.preco_snapshot) + valorCreme + valorDemais;
    return {
      quantidade: item.quantidade,
      produto_nome: item.produto_nome,
      produto_tipo: item.produto_tipo,
      tamanho_nome: item.tamanho_nome,
      modo_creme: item.modo_creme,
      preco: Number(item.preco_snapshot),
      subtotal: unitario * item.quantidade,
      opcoes,
    };
  });

  return {
    pedido: {
      numero: pedido.numero,
      status: pedido.status,
      status_pagamento: pedido.status_pagamento,
      tipo_entrega: pedido.tipo_entrega,
      forma_pagamento: pedido.forma_pagamento,
      valor_total: Number(pedido.valor_total),
      subtotal: Number(pedido.subtotal || pedido.valor_total),
      desconto: Number(pedido.desconto || 0),
      taxa_pagamento: Number(pedido.taxa_pagamento || 0),
      promocao_titulo: pedido.promocao_titulo_snapshot,
      cupom_codigo: pedido.cupom_codigo_snapshot,
      primeiro_nome: String(pedido.cliente_nome || "").trim().split(/\s+/)[0] || null,
      criado_em: pedido.criado_em,
      pagamento_confirmado_em: pedido.pagamento_confirmado_em,
      em_preparo_em: pedido.em_preparo_em,
      pronto_em: pedido.pronto_em,
      saiu_entrega_em: pedido.saiu_entrega_em,
      entregue_em: pedido.entregue_em,
      cancelado_em: pedido.cancelado_em,
    },
    itens,
  };
}

module.exports = { consultarAcompanhamento, CODIGO_VALIDO };
