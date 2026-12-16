const { pool } = require("../../config/db");
const { Errors } = require("../../utils/AppError");
const { consultarStatusLoja } = require("../loja/status");
const { prepararCarrinho, conferirCotacao } = require("./cotacao");
const { assinaturaPedido, recuperarPedido } = require("./idempotencia");
const { registrarAuditoria } = require("../../utils/auditoria");
const { LIMITES, textoObrigatorio } = require("../../utils/validacao");
const { registrarUtilizacao } = require("../promocoes/service");

const FORMAS_PAGAMENTO = new Set(["PIX", "DINHEIRO", "CARTAO_CREDITO", "CARTAO_DEBITO"]);

function telefoneNormalizado(telefone) {
  return typeof telefone === "string" ? telefone.replace(/\D/g, "") : "";
}

/** Número curto e sequencial (PED-0042). */
async function proximoNumeroPedido(conn) {
  const { rows } = await conn.query("SELECT nextval('pedidos_numero_seq') AS n");
  return `PED-${String(rows[0].n).padStart(4, "0")}`;
}

function erroCheckout(mensagem) {
  return Errors.requisicaoInvalida(mensagem);
}

function validarLocalizacao(latitude, longitude, tipoEntrega) {
  if (tipoEntrega === "RETIRADA") return { latitude: null, longitude: null };
  const ausente = latitude === undefined && longitude === undefined;
  if (ausente) return { latitude: null, longitude: null };
  if (typeof latitude !== "number" || typeof longitude !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw erroCheckout("A localização enviada é inválida. Tente capturar novamente ou prossiga apenas com o endereço.");
  }
  return { latitude, longitude };
}

async function finalizar(req, res, next) {
  const { nome, telefone, endereco, latitude, longitude, forma_pagamento, tipo_entrega = "DELIVERY", itens, troco_para, cupom } = req.body || {};
  const telefoneLimpo = telefoneNormalizado(telefone);
  const chaveIdempotencia = req.get("Idempotency-Key");

  if (!["DELIVERY", "RETIRADA"].includes(tipo_entrega) || !FORMAS_PAGAMENTO.has(forma_pagamento) ||
      !Array.isArray(itens) || itens.length === 0) {
    return next(erroCheckout("Informe nome, telefone, dados de entrega válidos, forma de pagamento e ao menos um item."));
  }
  let nomeValido;
  let enderecoValido = null;
  let localizacao;
  try {
    nomeValido = textoObrigatorio(nome, "Nome", LIMITES.nomeCliente);
    if (typeof telefone !== "string" || !telefone.trim() || telefone.trim().length > LIMITES.telefone ||
        telefoneLimpo.length < LIMITES.telefoneDigitosMin || telefoneLimpo.length > LIMITES.telefoneDigitosMax) {
      throw erroCheckout(`Telefone deve ter entre ${LIMITES.telefoneDigitosMin} e ${LIMITES.telefoneDigitosMax} dígitos.`);
    }
    if (tipo_entrega === "DELIVERY") enderecoValido = textoObrigatorio(endereco, "Endereço", LIMITES.endereco);
    localizacao = validarLocalizacao(latitude, longitude, tipo_entrega);
  } catch (erro) {
    return next(erro);
  }
  if (!chaveIdempotencia || chaveIdempotencia.length > 64) {
    return next(erroCheckout("Envie uma chave de idempotência válida no cabeçalho Idempotency-Key."));
  }
  if (troco_para !== undefined && troco_para !== null) {
    if (forma_pagamento !== "DINHEIRO") return next(erroCheckout("Troco só se aplica a pagamentos em dinheiro."));
    if (typeof troco_para !== "number" || !Number.isFinite(troco_para) || troco_para <= 0) {
      return next(erroCheckout("Informe um valor de troco válido."));
    }
  }

  let conn;
  try {
    conn = await pool.connect();
    await conn.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    const hash = assinaturaPedido(req.body);
    const existente = await recuperarPedido(conn, chaveIdempotencia, hash);
    if (existente) {
      await conn.query("COMMIT");
      return res.status(200).json(existente);
    }
    if (!(await consultarStatusLoja(conn, { bloquear: true })).aberto) throw erroCheckout("Que pena, no momento não estamos atendendo.");

    const { preparados, beneficio, valorTotal, cotacao } = await prepararCarrinho(conn, itens, { formaPagamento: forma_pagamento, cupom });
    conferirCotacao(req.body.cotacao_hash, cotacao);
    if (troco_para != null && troco_para <= valorTotal) {
      throw erroCheckout(`O troco precisa ser para um valor maior que o total do pedido (${valorTotal}).`);
    }

    const telefonePedido = telefone.trim();
    const { rows: [clienteNovo] } = await conn.query(
      `INSERT INTO clientes (nome, telefone, telefone_normalizado, endereco)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (telefone_normalizado) DO NOTHING
       RETURNING id`,
      [nomeValido, telefonePedido, telefoneLimpo, enderecoValido]
    );
    // Em READ COMMITTED, uma nova consulta vê o cadastro que outro checkout acabou de inserir.
    const clienteId = clienteNovo?.id ?? (await conn.query(
      "SELECT id FROM clientes WHERE telefone_normalizado = $1",
      [telefoneLimpo],
    )).rows[0]?.id;
    if (clienteId == null) throw Errors.conflito("Não foi possível vincular o cliente ao pedido. Tente novamente.");

    const pedidoResult = await conn.query(
      `INSERT INTO pedidos (
         numero, cliente_id, cliente_nome_snapshot, cliente_telefone_snapshot,
         origem, endereco_entrega, latitude, longitude, forma_pagamento, tipo_entrega,
         subtotal, desconto, valor_total, taxa_pagamento, promocao_id, promocao_titulo_snapshot, cupom_codigo_snapshot,
         idempotency_key, troco_para,
         status_pagamento
       )
       VALUES ($1, $2, $3, $4, 'CHECKOUT', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
       RETURNING id, numero, codigo_acompanhamento, status, status_pagamento, subtotal, desconto,
                 valor_total, taxa_pagamento, promocao_titulo_snapshot, cupom_codigo_snapshot,
                 troco_para, latitude, longitude, criado_em`,
      [
        await proximoNumeroPedido(conn), clienteId, nomeValido, telefonePedido,
        enderecoValido, localizacao.latitude, localizacao.longitude, forma_pagamento,
        tipo_entrega, cotacao.subtotal, cotacao.desconto, valorTotal, cotacao.taxa_pagamento,
        beneficio?.promocao.id ?? null, beneficio?.promocao.titulo ?? null,
        beneficio?.promocao.tipo === "CUPOM" ? beneficio.promocao.codigo : null,
        chaveIdempotencia, troco_para ?? null,
        forma_pagamento === "PIX" ? "PENDENTE" : "NAO_APLICAVEL",
      ]
    );
    const pedido = pedidoResult.rows[0];
    await registrarUtilizacao(conn, beneficio, pedido.id);
    for (const item of preparados) {
      const itemResult = await conn.query(
        `INSERT INTO itens_pedido (
           pedido_id, tamanho_id, produto_nome_snapshot, produto_tipo_snapshot,
           nome_snapshot, volume_snapshot, preco_snapshot, quantidade, observacao, modo_creme
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [
          pedido.id, item.tamanho.id, item.tamanho.produto_nome, item.tamanho.tipo,
          item.tamanho.nome, item.tamanho.volume_ml, item.tamanho.preco,
          item.quantidade, item.observacao, item.modo_creme,
        ]
      );
      for (const opcao of item.opcoes) {
        await conn.query(
          `INSERT INTO pedido_opcoes (pedido_id, item_pedido_id, opcao_id, tipo, nome_snapshot, preco_snapshot, quantidade)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [pedido.id, itemResult.rows[0].id, opcao.id, opcao.tipo, opcao.nome, opcao.preco, opcao.quantidade]
        );
      }
    }
    await registrarAuditoria({
      acao: "PEDIDO_CRIADO",
      entidade: "pedidos",
      entidadeId: pedido.id,
      depois: {
        numero: pedido.numero,
        status: pedido.status,
        tipo_entrega,
        forma_pagamento,
        valor_total: Number(pedido.valor_total),
        subtotal: Number(pedido.subtotal),
        desconto: Number(pedido.desconto),
        taxa_pagamento: Number(pedido.taxa_pagamento || 0),
        promocao_titulo: pedido.promocao_titulo_snapshot,
      },
    }, conn);
    const cliente = { id: clienteId, nome: nomeValido, telefone: telefonePedido, endereco: enderecoValido };
    const resposta = { pedido, cliente, itens: cotacao.itens };
    await conn.query("UPDATE pedidos SET requisicao_hash=$1,resposta_checkout=$2::jsonb WHERE id=$3", [hash, JSON.stringify(resposta), pedido.id]);
    // O relógio pode ter atravessado o fechamento durante a montagem do pedido.
    if (!(await consultarStatusLoja(conn)).aberto) throw erroCheckout("Que pena, no momento não estamos atendendo.");
    await conn.query("COMMIT");
    return res.status(201).json(resposta);
  } catch (err) {
    if (conn) await conn.query("ROLLBACK");
    next(err);
  } finally {
    if (conn) conn.release();
  }
}

async function cotar(req, res, next) {
  let conn;
  try {
    conn = await pool.connect();
    await conn.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const formaPagamento = req.body?.forma_pagamento;
    if (formaPagamento != null && !FORMAS_PAGAMENTO.has(formaPagamento)) throw erroCheckout("Forma de pagamento inválida.");
    const { cotacao } = await prepararCarrinho(conn, req.body?.itens, { formaPagamento, cupom: req.body?.cupom });
    await conn.query("COMMIT");
    res.json(cotacao);
  } catch (erro) {
    if (conn) await conn.query("ROLLBACK");
    next(erro);
  } finally { if (conn) conn.release(); }
}

module.exports = { finalizar, cotar, validarLocalizacao };
