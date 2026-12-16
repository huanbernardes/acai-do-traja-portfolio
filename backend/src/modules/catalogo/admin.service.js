const { Errors } = require("../../utils/AppError");
const { registrarAuditoria } = require("../../utils/auditoria");

const TIPOS_GRATIS = new Set(["FRUTA", "CALDA", "ACOMPANHAMENTO"]);

async function transacionar(pool, trabalho) {
  const conn = await pool.connect();
  try {
    await conn.query("BEGIN");
    const resultado = await trabalho(conn);
    await conn.query("COMMIT");
    return resultado;
  } catch (erro) {
    await conn.query("ROLLBACK");
    throw erro;
  } finally {
    conn.release();
  }
}

const snapshotProduto = (produto) => ({
  nome: produto.nome,
  tipo: produto.tipo,
  descricao: produto.descricao,
  imagem_url: produto.imagem_url,
  ativo: produto.ativo,
});

const snapshotOpcao = (opcao) => ({
  categoria_id: opcao.categoria_id,
  tipo: opcao.tipo,
  nome: opcao.nome,
  preco_adicional: opcao.preco_adicional == null ? null : Number(opcao.preco_adicional),
  ordem: opcao.ordem,
  max_por_item: opcao.max_por_item,
  ativo: opcao.ativo,
});

async function criarProduto(pool, campos, usuarioId) {
  return transacionar(pool, async (conn) => {
    const result = await conn.query(
      "INSERT INTO produtos(nome,tipo,descricao,imagem_url) VALUES($1,$2,$3,$4) RETURNING *",
      [campos.nome, campos.tipo, campos.descricao, campos.imagem_url],
    );
    const produto = result.rows[0];
    if (campos.preco != null) {
      const tamanho = await conn.query(
        "INSERT INTO tamanhos(produto_id,nome,volume_ml,preco) VALUES($1,'Unidade',NULL,$2) RETURNING id",
        [produto.id, campos.preco],
      );
      await conn.query(
        "INSERT INTO regras_tamanho(tamanho_id,max_frutas,max_caldas,max_acompanhamentos) VALUES($1,0,0,0)",
        [tamanho.rows[0].id],
      );
    }
    await registrarAuditoria({
      usuarioId,
      acao: "PRODUTO_CRIADO",
      entidade: "produtos",
      entidadeId: produto.id,
      depois: snapshotProduto(produto),
    }, conn);
    return produto;
  });
}

async function atualizarProduto(pool, id, campos, usuarioId) {
  return transacionar(pool, async (conn) => {
    const atual = await conn.query("SELECT * FROM produtos WHERE id=$1 FOR UPDATE", [id]);
    if (!atual.rows.length) throw Errors.naoEncontrado("Produto não encontrado.");
    const anterior = atual.rows[0];
    const result = await conn.query(
      "UPDATE produtos SET nome=$1, descricao=$2, imagem_url=$3, ativo=$4 WHERE id=$5 RETURNING *",
      [
        campos.nome ?? anterior.nome,
        campos.descricao === undefined ? anterior.descricao : campos.descricao,
        campos.imagem_url === undefined ? anterior.imagem_url : campos.imagem_url,
        campos.ativo ?? anterior.ativo,
        id,
      ],
    );
    const produto = result.rows[0];
    await registrarAuditoria({
      usuarioId,
      acao: "PRODUTO_ALTERADO",
      entidade: "produtos",
      entidadeId: produto.id,
      antes: snapshotProduto(anterior),
      depois: snapshotProduto(produto),
    }, conn);
    return produto;
  });
}

async function criarOpcao(pool, campos, usuarioId) {
  return transacionar(pool, async (conn) => {
    const result = await conn.query(
      `INSERT INTO opcoes_catalogo(categoria_id,tipo,nome,preco_adicional,max_por_item)
       VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [campos.categoria_id, campos.tipo, campos.nome, campos.preco_adicional, campos.max_por_item ?? 2],
    );
    const opcao = result.rows[0];
    await registrarAuditoria({
      usuarioId,
      acao: "OPCAO_CRIADA",
      entidade: "opcoes_catalogo",
      entidadeId: opcao.id,
      depois: snapshotOpcao(opcao),
    }, conn);
    return opcao;
  });
}

async function atualizarOpcao(pool, id, campos, usuarioId) {
  return transacionar(pool, async (conn) => {
    const atual = await conn.query("SELECT * FROM opcoes_catalogo WHERE id=$1 FOR UPDATE", [id]);
    if (!atual.rows.length) throw Errors.naoEncontrado("Opção não encontrada.");
    const anterior = atual.rows[0];
    if (TIPOS_GRATIS.has(anterior.tipo) && campos.preco_adicional !== undefined) {
      throw Errors.requisicaoInvalida("Opções gratuitas não possuem preço adicional.");
    }
    if (anterior.tipo !== "CREME" && campos.preco_adicional === 0) {
      throw Errors.requisicaoInvalida("Somente cremes podem ficar grátis por promoção.");
    }
    if (anterior.tipo === "ADICIONAL_COMUM" && (campos.ativo ?? anterior.ativo)
      && !(Number(campos.preco_adicional ?? anterior.preco_adicional) > 0)) {
      throw Errors.requisicaoInvalida("Defina o preço do adicional comum antes de ativar.");
    }
    const result = await conn.query(
      `UPDATE opcoes_catalogo
       SET nome=$1, preco_adicional=$2, ativo=$3, ordem=$4, max_por_item=$5
       WHERE id=$6 RETURNING *`,
      [
        campos.nome ?? anterior.nome,
        campos.preco_adicional === undefined ? anterior.preco_adicional : campos.preco_adicional,
        campos.ativo ?? anterior.ativo,
        campos.ordem ?? anterior.ordem,
        campos.max_por_item ?? anterior.max_por_item,
        id,
      ],
    );
    const opcao = result.rows[0];
    await registrarAuditoria({
      usuarioId,
      acao: "OPCAO_ALTERADA",
      entidade: "opcoes_catalogo",
      entidadeId: opcao.id,
      antes: snapshotOpcao(anterior),
      depois: snapshotOpcao(opcao),
    }, conn);
    return opcao;
  });
}

module.exports = { criarProduto, atualizarProduto, criarOpcao, atualizarOpcao };
