const express = require("express");
const { pool } = require("../../config/db");
const { verifyToken, loadUsuario, requireAtivo, requireSenhaAtualizada } = require("../../middlewares/auth");
const { requireRole } = require("../../middlewares/rbac");
const rateLimiters = require("../../middlewares/rateLimiters");
const { Errors } = require("../../utils/AppError");
const { consultarHistorico, filtrosHistorico, listarPedidos } = require("./consultas");
const { consultarDashboard, consultarResumoHoje, periodoDashboard } = require("./dashboard");
const { TRANSICOES, alterarStatusPedido } = require("./status");
const { confirmarPagamentoPix } = require("./pagamento");

const router = express.Router();
const acessoInterno = [
  verifyToken,
  loadUsuario,
  requireAtivo,
  rateLimiters.autenticado,
  requireSenhaAtualizada,
  requireRole("administrador", "atendente"),
];

function idPedido(valor) {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw Errors.requisicaoInvalida("Identificador de pedido inválido.");
  }
  return id;
}

function serializarPedido(pedido) {
  return {
    ...pedido,
    valor_total: Number(pedido.valor_total),
    subtotal: Number(pedido.subtotal || pedido.valor_total),
    desconto: Number(pedido.desconto || 0),
    taxa_pagamento: Number(pedido.taxa_pagamento || 0),
    troco_para: pedido.troco_para == null ? null : Number(pedido.troco_para),
    itens_resumo: Array.isArray(pedido.itens_resumo)
      ? pedido.itens_resumo.map((item) => ({ ...item, valor: Number(item.valor) }))
      : [],
  };
}

router.get("/resumo/hoje", acessoInterno, async (_req, res, next) => {
  try {
    res.json({ resumo: await consultarResumoHoje(pool) });
  } catch (erro) {
    next(erro);
  }
});

router.get("/dashboard", acessoInterno, async (req, res, next) => {
  try {
    const { inicio, fim } = periodoDashboard(req.query);
    res.json(await consultarDashboard(pool, inicio, fim));
  } catch (erro) {
    next(erro);
  }
});

router.get("/historico", acessoInterno, async (req, res, next) => {
  try {
    const filtros = filtrosHistorico(req.query, new Set(Object.keys(TRANSICOES)));
    const resultado = await consultarHistorico(pool, filtros);
    res.json({
      ...resultado,
      pedidos: resultado.pedidos.map(serializarPedido),
    });
  } catch (erro) {
    next(erro);
  }
});

router.get("/", acessoInterno, async (req, res, next) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status.trim() : null;
    if (status && !Object.hasOwn(TRANSICOES, status)) {
      throw Errors.requisicaoInvalida("Status de pedido inválido.");
    }

    const rows = await listarPedidos(pool, status);

    res.json({ pedidos: rows.map(serializarPedido) });
  } catch (erro) {
    next(erro);
  }
});

router.patch("/:id/status", acessoInterno, async (req, res, next) => {
  try {
    const id = idPedido(req.params.id);
    const status = typeof req.body?.status === "string" ? req.body.status.trim() : "";
    if (!Object.hasOwn(TRANSICOES, status)) {
      throw Errors.requisicaoInvalida("Status de pedido inválido.");
    }

    const pedido = await alterarStatusPedido(pool, { id, status, usuario: req.usuario });
    res.json({ pedido: serializarPedido(pedido) });
  } catch (erro) {
    next(erro);
  }
});

router.patch("/:id/pagamento/confirmar", acessoInterno, async (req, res, next) => {
  try {
    const pedido = await confirmarPagamentoPix(pool, { id: idPedido(req.params.id), usuario: req.usuario });
    res.json({ pedido: serializarPedido(pedido) });
  } catch (erro) {
    next(erro);
  }
});

router.get("/:id", acessoInterno, async (req, res, next) => {
  try {
    const id = idPedido(req.params.id);
    const pedidoResult = await pool.query(
      `SELECT
        p.*,
        p.cliente_nome_snapshot AS cliente_nome,
        p.cliente_telefone_snapshot AS cliente_telefone
      FROM pedidos p
      WHERE p.id = $1`,
      [id],
    );
    if (!pedidoResult.rows.length) {
      throw Errors.naoEncontrado("Pedido não encontrado.");
    }

    const itensResult = await pool.query(
      `SELECT
        i.id, i.quantidade, i.preco_snapshot, i.observacao, i.modo_creme,
        i.produto_nome_snapshot AS produto_nome,
        i.produto_tipo_snapshot AS produto_tipo,
        i.nome_snapshot AS tamanho_nome, i.volume_snapshot
      FROM itens_pedido i
      WHERE i.pedido_id = $1
      ORDER BY i.id`,
      [id],
    );

    const opcoesResult = await pool.query(
      `SELECT
        po.item_pedido_id, po.quantidade, po.preco_snapshot,
        po.nome_snapshot AS nome, po.tipo,
        COALESCE(catalogo.ordem, 2147483647) AS ordem
      FROM pedido_opcoes po
      INNER JOIN itens_pedido i ON i.id = po.item_pedido_id
      LEFT JOIN opcoes_catalogo catalogo ON catalogo.id = po.opcao_id
      WHERE i.pedido_id = $1
      ORDER BY po.item_pedido_id, po.tipo, COALESCE(catalogo.ordem, 2147483647), po.nome_snapshot, po.id`,
      [id],
    );

    const opcoesPorItem = new Map();
    for (const opcao of opcoesResult.rows) {
      const lista = opcoesPorItem.get(opcao.item_pedido_id) || [];
      lista.push({
        ...opcao,
        preco_unitario: Number(opcao.preco_snapshot),
        subtotal: Number(opcao.preco_snapshot) * opcao.quantidade,
      });
      opcoesPorItem.set(opcao.item_pedido_id, lista);
    }

    const itens = itensResult.rows.map((item) => {
      const opcoes = opcoesPorItem.get(item.id) || [];
      const valorCremes = opcoes
        .filter((opcao) => opcao.tipo === "CREME")
        .reduce((maior, opcao) => Math.max(maior, opcao.preco_unitario), 0);
      const valorDemaisOpcoes = opcoes
        .filter((opcao) => opcao.tipo !== "CREME")
        .reduce((total, opcao) => total + opcao.subtotal, 0);
      const precoUnitario = Number(item.preco_snapshot) + valorDemaisOpcoes + valorCremes;

      return {
        ...item,
        preco_unitario: precoUnitario,
        subtotal: precoUnitario * item.quantidade,
        opcoes,
      };
    });

    res.json({
      pedido: serializarPedido(pedidoResult.rows[0]),
      itens,
    });
  } catch (erro) {
    next(erro);
  }
});

module.exports = router;
