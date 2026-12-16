const { pool } = require("../config/db");

const CAMPOS_PERMITIDOS = {
  pedidos: new Set(["numero", "status", "status_pagamento", "tipo_entrega", "forma_pagamento", "subtotal", "desconto", "valor_total", "taxa_pagamento", "promocao_titulo"]),
  usuarios: new Set(["nome", "role", "ativo"]),
  produtos: new Set(["nome", "tipo", "descricao", "imagem_url", "ativo"]),
  tamanhos: new Set(["produto_id", "nome", "volume_ml", "preco", "imagem_url", "ativo", "regras"]),
  opcoes_catalogo: new Set(["categoria_id", "tipo", "nome", "preco_adicional", "ordem", "max_por_item", "ativo"]),
  configuracoes_loja: new Set(["modo_funcionamento"]),
  promocoes: new Set(["tipo", "titulo", "descricao", "imagem_url", "codigo", "tamanho_id", "quantidade_combo", "preco_promocional", "desconto_tipo", "desconto_valor", "desconto_maximo", "pedido_minimo", "limite_usos", "max_aplicacoes_pedido", "exibir_inicio", "inicio_em", "fim_em", "ativo"]),
};

const CHAVES_SENSIVEIS = /^(senha|senha_hash|password|token|authorization|segredo|secret)$/i;

function sanitizarValor(valor) {
  if (Array.isArray(valor)) return valor.map(sanitizarValor);
  if (!valor || typeof valor !== "object") return valor;
  return Object.fromEntries(
    Object.entries(valor)
      .filter(([chave]) => !CHAVES_SENSIVEIS.test(chave))
      .map(([chave, conteudo]) => [chave, sanitizarValor(conteudo)]),
  );
}

function sanitizarDadosAuditoria(entidade, dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) return null;
  const permitidos = CAMPOS_PERMITIDOS[entidade];
  if (!permitidos) return null;
  const seguro = Object.fromEntries(
    Object.entries(dados)
      .filter(([chave]) => permitidos.has(chave) && !CHAVES_SENSIVEIS.test(chave))
      .map(([chave, valor]) => [chave, sanitizarValor(valor)]),
  );
  return Object.keys(seguro).length ? seguro : null;
}

// specs/seguranca/design.md: TASK-SEC-036.
// Chamado explicitamente nos pontos críticos (login, criação/
// cancelamento/reabertura de pedido, alteração de status, alteração
// de preço, alteração de permissão). Recebe uma connection opcional
// para poder participar da mesma transação de quem chamou.
async function registrarAuditoria(
  { usuarioId, acao, entidade, entidadeId, antes = null, depois = null },
  conn = pool
) {
  const dadosAntes = sanitizarDadosAuditoria(entidade, antes);
  const dadosDepois = sanitizarDadosAuditoria(entidade, depois);
  await conn.query(
    `INSERT INTO logs_auditoria (usuario_id, acao, entidade, entidade_id, dados_antes, dados_depois)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      usuarioId ?? null,
      acao,
      entidade,
      entidadeId ?? null,
      dadosAntes ? JSON.stringify(dadosAntes) : null,
      dadosDepois ? JSON.stringify(dadosDepois) : null,
    ]
  );
}

module.exports = { registrarAuditoria, sanitizarDadosAuditoria };
