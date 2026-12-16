const { createHash } = require("node:crypto");
const { Errors } = require("../../utils/AppError");
const { buscarTamanho } = require("./tamanho");
const { LIMITES, textoOpcional } = require("../../utils/validacao");
const { calcularMelhorBeneficio } = require("../promocoes/service");
const TIPOS_OPCAO = new Set(["FRUTA", "CALDA", "ACOMPANHAMENTO", "CREME", "ADICIONAL", "ADICIONAL_COMUM"]);
const MODOS_CREME = new Set(["MEIO_A_MEIO", "CREME_COMPLETO"]);
const FORMAS_CARTAO = new Set(["CARTAO_CREDITO", "CARTAO_DEBITO"]);
const TAXA_CARTAO = 1;
const MAX_UNIDADES_PEDIDO = 20;
const MAX_OPCOES_ITEM = 50;
const erroCheckout = (mensagem) => Errors.requisicaoInvalida(mensagem);

async function buscarOpcoes(conn, ids) {
  if (!ids.length) return new Map();
  const result = await conn.query(
    "SELECT o.id, o.tipo, o.nome, COALESCE(o.preco_adicional, 0) AS preco, o.ordem, o.max_por_item FROM opcoes_catalogo o JOIN categorias c ON c.id=o.categoria_id WHERE o.id = ANY($1::int[]) AND o.ativo = TRUE AND c.ativo = TRUE",
    [ids]
  );
  return new Map(result.rows.map((opcao) => [Number(opcao.id), opcao]));
}


async function prepararCarrinho(conn, itens, { formaPagamento = null, cupom = null } = {}) {
  if (!Array.isArray(itens) || itens.length === 0) throw erroCheckout("Adicione ao menos um item ao carrinho.");

  let unidades = 0;
  for (const item of itens) {
    if (!Number.isSafeInteger(item?.tamanho_id) || !Number.isSafeInteger(item.quantidade) || item.quantidade < 1) {
      throw erroCheckout("Cada item precisa de tamanho_id e quantidade válida.");
    }
    unidades += item.quantidade;
    if (unidades > MAX_UNIDADES_PEDIDO) {
      throw erroCheckout(`Cada pedido aceita no máximo ${MAX_UNIDADES_PEDIDO} unidades somando todos os produtos.`);
    }
    if (item.opcoes !== undefined && !Array.isArray(item.opcoes)) {
      throw erroCheckout("As opções de cada item precisam ser uma lista válida.");
    }
    if ((item.opcoes?.length || 0) > MAX_OPCOES_ITEM) {
      throw erroCheckout(`Cada item aceita no máximo ${MAX_OPCOES_ITEM} opções.`);
    }
    for (const escolha of item.opcoes || []) {
      if (!Number.isSafeInteger(escolha?.id) || escolha.id < 1 || escolha.id > 2147483647 ||
          !Number.isSafeInteger(escolha.quantidade) || escolha.quantidade < 1) {
        throw erroCheckout("Uma opção do carrinho é inválida.");
      }
    }
  }

    const idsOpcoes = [...new Set(itens.flatMap((item) => (item.opcoes || []).map((opcao) => opcao.id)))];
    const catalogoOpcoes = await buscarOpcoes(conn, idsOpcoes);
    const tamanhosCotados = new Map();
    const preparados = [];
    let totalCentavos = 0;
    for (const item of itens) {
      if (!tamanhosCotados.has(item.tamanho_id)) {
        tamanhosCotados.set(item.tamanho_id, await buscarTamanho(conn, item.tamanho_id));
      }
      const tamanho = tamanhosCotados.get(item.tamanho_id);
      const modoCreme = item.modo_creme ?? null;
      const opcoes = [];
      for (const escolha of item.opcoes || []) {
        const opcao = catalogoOpcoes.get(escolha.id);
        if (!opcao) throw erroCheckout("Uma opção do carrinho não está mais disponível.");
        if (!TIPOS_OPCAO.has(opcao.tipo)) throw erroCheckout("Tipo de opção inválido.");
        opcoes.push({ ...opcao, quantidade: escolha.quantidade });
      }
      if (["BROWNIE", "BEBIDA"].includes(tamanho.tipo) && opcoes.length > 0) {
        throw erroCheckout("Este produto não aceita opções de montagem.");
      }
      if (tamanho.tipo === "MELHORADO" && opcoes.some((opcao) => ["FRUTA", "ACOMPANHAMENTO", "CREME", "ADICIONAL_COMUM"].includes(opcao.tipo))) {
        throw erroCheckout("Melhorado não permite frutas, acompanhamentos ou cremes.");
      }
      if (!["ACAI_TIGELA", "ACAI_COM_CREME"].includes(tamanho.tipo) && modoCreme !== null) {
        throw erroCheckout("A montagem de creme só se aplica ao produto Cremes.");
      }
      const porTipo = opcoes.reduce((acc, opcao) => ({ ...acc, [opcao.tipo]: (acc[opcao.tipo] || 0) + opcao.quantidade }), {});
      const limites = { FRUTA: tamanho.max_frutas, CALDA: tamanho.max_caldas, ACOMPANHAMENTO: tamanho.max_acompanhamentos };
      for (const [tipo, limite] of Object.entries(limites)) {
        if ((porTipo[tipo] || 0) > limite) throw erroCheckout(`O tamanho escolhido permite no máximo ${limite} opção(ões) de ${tipo.toLowerCase()}.`);
      }
      const repeticoes = opcoes.reduce((acc, opcao) => ({ ...acc, [opcao.id]: (acc[opcao.id] || 0) + opcao.quantidade }), {});
      const acimaDoLimite = opcoes.find((opcao) => repeticoes[opcao.id] > Number(opcao.max_por_item || 2));
      if (acimaDoLimite) {
        throw erroCheckout(`${acimaDoLimite.nome} pode ser escolhido no máximo ${acimaDoLimite.max_por_item || 2} vez(es) por item.`);
      }
      const cremes = opcoes.filter((opcao) => opcao.tipo === "CREME");
      const quantidadeCremes = cremes.reduce((total, opcao) => total + opcao.quantidade, 0);
      if (quantidadeCremes > 2) throw erroCheckout("O pedido permite no máximo dois cremes.");
      if (tamanho.tipo === "ACAI_TIGELA") {
        if (modoCreme === null && quantidadeCremes > 0) {
          throw erroCheckout("Escolha Meio a meio para adicionar creme ao Traja na tigela.");
        }
        if (modoCreme !== null && modoCreme !== "MEIO_A_MEIO") {
          throw erroCheckout("Traja na tigela aceita apenas Açaí tradicional ou Meio a meio.");
        }
        if (modoCreme === "MEIO_A_MEIO" && (quantidadeCremes !== 1 || cremes[0]?.quantidade !== 1)) {
          throw erroCheckout("Meio a meio exige exatamente um sabor de creme.");
        }
      }
      if (tamanho.tipo === "ACAI_COM_CREME") {
        if (!MODOS_CREME.has(modoCreme)) {
          throw erroCheckout("Escolha entre Meio a meio e Creme completo.");
        }
        if (cremes.some((opcao) => opcao.quantidade !== 1) || new Set(cremes.map((opcao) => opcao.id)).size !== cremes.length) {
          throw erroCheckout("Escolha cada sabor de creme apenas uma vez.");
        }
        if (modoCreme === "MEIO_A_MEIO" && quantidadeCremes !== 1) {
          throw erroCheckout("Meio a meio exige exatamente um sabor de creme.");
        }
        if (modoCreme === "CREME_COMPLETO" && (quantidadeCremes < 1 || quantidadeCremes > 2)) {
          throw erroCheckout("Creme completo permite um ou dois sabores.");
        }
      }
      const cremesCotados = cremes.map((opcao) => ({
        ...opcao,
        preco: tamanho.tipo === "ACAI_COM_CREME" ? 0 : opcao.preco,
      }));
      const opcoesCotadas = opcoes.map((opcao) =>
        opcao.tipo === "CREME" ? cremesCotados.find((creme) => creme.id === opcao.id) : opcao
      );
      const precoCremes = tamanho.tipo === "ACAI_COM_CREME" || !cremes.length
        ? 0
        : Math.max(...cremes.map((opcao) => Number(opcao.preco)));
      const precoDemaisOpcoes = opcoes.filter((opcao) => opcao.tipo !== "CREME").reduce((total, opcao) => total + Number(opcao.preco) * opcao.quantidade, 0);
      const valorUnitario = Math.round((Number(tamanho.preco) + precoDemaisOpcoes + precoCremes) * 100);
      totalCentavos += valorUnitario * item.quantidade;
      const observacao = textoOpcional(item.observacao, "Observação", LIMITES.observacao);
      preparados.push({ tamanho, quantidade: item.quantidade, modo_creme: modoCreme, opcoes: opcoesCotadas, valor_unitario: valorUnitario / 100, observacao });
    }

  const cotados = preparados.map((item) => ({
    tamanho_id: item.tamanho.id,
    tamanho_nome: item.tamanho.nome,
    produto_nome: item.tamanho.produto_nome,
    tipo: item.tamanho.tipo,
    modo_creme: item.modo_creme,
    preco: Number(item.tamanho.preco),
    quantidade: item.quantidade,
    opcoes: item.opcoes.map((o) => ({ ...o, preco: Number(o.preco) })),
    observacao: item.observacao,
    valor_unitario: item.valor_unitario,
    regras: {
      max_frutas: item.tamanho.max_frutas,
      max_caldas: item.tamanho.max_caldas,
      max_acompanhamentos: item.tamanho.max_acompanhamentos,
    },
  }));
  const beneficio = await calcularMelhorBeneficio(conn, preparados, totalCentavos, cupom);
  const descontoCentavos = beneficio?.descontoCentavos || 0;
  const taxaPagamento = FORMAS_CARTAO.has(formaPagamento) ? TAXA_CARTAO : 0;
  const cotacao = {
    itens: cotados,
    subtotal: totalCentavos / 100,
    desconto: descontoCentavos / 100,
    beneficio: beneficio?.publico || null,
    taxa_pagamento: taxaPagamento,
    valor_total: (totalCentavos - descontoCentavos) / 100 + taxaPagamento,
  };
  const hash = createHash("sha256").update(JSON.stringify(cotacao)).digest("hex");
  return { preparados, beneficio, valorTotal: cotacao.valor_total, cotacao: { ...cotacao, hash } };
}

function conferirCotacao(hash, cotacao) {
  if (typeof hash !== "string" || hash !== cotacao.hash) {
    throw Errors.conflito("O carrinho precisa ser revisado: preços ou opções mudaram. Confira os valores atualizados e confirme novamente.");
  }
}
module.exports = { prepararCarrinho, conferirCotacao, TAXA_CARTAO };
