const { pool } = require("../../config/db");
const { regrasValidas } = require("./regras");
const { listarPublicas } = require("../promocoes/service");

async function listar(req, res, next) {
  try {
    const [produtosResult, tamanhosResult, opcoesResult, promocoes] = await Promise.all([
      pool.query("SELECT id, nome, tipo, descricao, imagem_url, ativo FROM produtos ORDER BY id"),
      pool.query(`SELECT t.id, t.produto_id, t.nome, t.volume_ml, t.preco, t.imagem_url, t.ativo,
                         r.max_frutas, r.max_caldas, r.max_acompanhamentos
                  FROM tamanhos t
                  JOIN produtos p ON p.id = t.produto_id
                  LEFT JOIN regras_tamanho r ON r.tamanho_id = t.id
                  ORDER BY t.produto_id, t.preco`),
      pool.query(`SELECT id, tipo, nome, preco, ordem, max_por_item
                  FROM (
                    SELECT DISTINCT ON (o.tipo, o.nome)
                      o.id, o.tipo, o.nome, COALESCE(o.preco_adicional, 0) AS preco, o.ordem, o.max_por_item
                    FROM opcoes_catalogo o
                    JOIN categorias c ON c.id = o.categoria_id
                    WHERE o.ativo = TRUE AND c.ativo = TRUE
                    ORDER BY o.tipo, o.nome, o.ordem, o.id
                  ) opcoes_unicas
                  ORDER BY tipo, ordem, nome, id`),
      listarPublicas(pool),
    ]);

    const tamanhosPorProduto = new Map();
    for (const tamanho of tamanhosResult.rows) {
      const produto = produtosResult.rows.find((p) => p.id === tamanho.produto_id);
      if (!regrasValidas(tamanho, produto?.tipo)) continue;
      const lista = tamanhosPorProduto.get(tamanho.produto_id) || [];
      lista.push({
        id: tamanho.id, nome: tamanho.nome, volume_ml: tamanho.volume_ml,
        preco: Number(tamanho.preco), imagem_url: tamanho.imagem_url, ativo: tamanho.ativo,
        regras: tamanho.max_frutas === null ? null : {
          max_frutas: tamanho.max_frutas, max_caldas: tamanho.max_caldas,
          max_acompanhamentos: tamanho.max_acompanhamentos,
        },
      });
      tamanhosPorProduto.set(tamanho.produto_id, lista);
    }

    return res.json({
      produtos: produtosResult.rows.map((produto) => ({
        ...produto,
        tamanhos: tamanhosPorProduto.get(produto.id) || [],
        tipos_opcao_permitidos: ["BROWNIE", "BEBIDA"].includes(produto.tipo)
          ? []
          : produto.tipo === "MELHORADO"
          ? ["CALDA", "ADICIONAL"]
          : produto.tipo === "ACAI_COM_CREME"
            ? ["FRUTA", "CALDA", "ACOMPANHAMENTO", "CREME", "ADICIONAL", "ADICIONAL_COMUM"]
            : ["FRUTA", "CALDA", "ACOMPANHAMENTO", "CREME", "ADICIONAL", "ADICIONAL_COMUM"],
      })),
      opcoes: opcoesResult.rows.map((opcao) => ({ ...opcao, preco: Number(opcao.preco) })),
      promocoes,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { listar };
