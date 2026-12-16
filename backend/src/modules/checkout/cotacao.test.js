const test = require("node:test");
const assert = require("node:assert/strict");
const { prepararCarrinho, conferirCotacao } = require("./cotacao");

const tamanho = { id: 1, nome: "PP", produto_nome: "Açaí", tipo: "ACAI_TIGELA", preco: "14.00", max_frutas: 1, max_caldas: 1, max_acompanhamentos: 4 };
const opcao = { id: 2, nome: "Oreo", tipo: "ADICIONAL", preco: "3.00" };
const itens = [{ tamanho_id: 1, quantidade: 2, opcoes: [{ id: 2, quantidade: 2 }] }];
function banco(t = tamanho, o = opcao) {
  return { query: async (sql) => ({ rows: sql.includes("FROM tamanhos") ? (t ? [t] : []) : sql.includes("FROM promocoes") ? [] : (o ? [o] : []) }) };
}

test("cotação usa preços do banco e multiplica adicionais e unidades", async () => {
  const entrada = [{ ...itens[0], preco: 0.01, opcoes: [{ id: 2, quantidade: 2, preco: 0.01 }] }];
  const { cotacao } = await prepararCarrinho(banco(), entrada);
  assert.equal(cotacao.valor_total, 40);
  assert.equal(cotacao.itens[0].valor_unitario, 20);
  assert.equal(cotacao.itens[0].preco, 14);
  assert.equal(cotacao.itens[0].opcoes[0].preco, 3);
  assert.doesNotThrow(() => conferirCotacao(cotacao.hash, cotacao));
});

test("cotação propaga a ordem configurada da opção", async () => {
  const { cotacao } = await prepararCarrinho(banco(tamanho, { ...opcao, ordem: 7 }), itens);
  assert.equal(cotacao.itens[0].opcoes[0].ordem, 7);
});

test("alteração entre cotação e envio exige nova confirmação", async () => {
  const anterior = (await prepararCarrinho(banco(), itens)).cotacao;
  for (const db of [banco({ ...tamanho, preco: "16.00" }), banco(tamanho, { ...opcao, preco: "2.00" })]) {
    const atual = (await prepararCarrinho(db, itens)).cotacao;
    assert.throws(() => conferirCotacao(anterior.hash, atual), { statusCode: 409 });
  }
  assert.throws(() => conferirCotacao(undefined, anterior), { statusCode: 409 });
});

test("não cota tamanho, opção ou categoria indisponíveis", async () => {
  await assert.rejects(prepararCarrinho(banco(null), itens), /não está mais disponível/);
  await assert.rejects(prepararCarrinho(banco(tamanho, null), itens), /não está mais disponível/);
});

test("cotação aplica limites, repetição máxima e regras do Melhorado", async () => {
  await assert.rejects(prepararCarrinho(banco(tamanho, { ...opcao, tipo: "FRUTA", preco: 0 }), itens), /no máximo 1/);
  await assert.rejects(prepararCarrinho(banco(), [{ ...itens[0], opcoes: [{ id: 2, quantidade: 3 }] }]), /máximo 2/);
  await assert.rejects(prepararCarrinho(banco({ ...tamanho, tipo: "MELHORADO", max_frutas: 0, max_acompanhamentos: 0 }, { ...opcao, tipo: "CREME" }), itens), /não permite/);
});

test("cada acompanhamento respeita o próprio limite configurado", async () => {
  const bis = { ...opcao, nome: "Bis", tipo: "ACOMPANHAMENTO", preco: 0, max_por_item: 1 };
  await assert.rejects(
    prepararCarrinho(banco(tamanho, bis), [{ ...itens[0], quantidade: 1, opcoes: [{ id: 2, quantidade: 2 }] }]),
    /Bis pode ser escolhido no máximo 1/,
  );
  const granola = { ...bis, nome: "Granola", max_por_item: 3 };
  const { cotacao } = await prepararCarrinho(
    banco(tamanho, granola),
    [{ ...itens[0], quantidade: 1, opcoes: [{ id: 2, quantidade: 3 }] }],
  );
  assert.equal(cotacao.itens[0].opcoes[0].quantidade, 3);
});

test("checkout rejeita carrinho vazio e quantidades inválidas", async () => {
  for (const entrada of [[], null, ...[0, -1, 1.5, "2", 21].map((quantidade) => [{ ...itens[0], quantidade }])]) {
    await assert.rejects(prepararCarrinho(banco(), entrada));
  }
});

test("limite total de unidades é aplicado antes das consultas ao catálogo", async () => {
  const conn = { query: async () => assert.fail("Carrinho acima do limite não deve consultar o catálogo") };
  const entrada = [{ ...itens[0], quantidade: 10 }, { ...itens[0], quantidade: 11 }];
  await assert.rejects(prepararCarrinho(conn, entrada), {
    statusCode: 400,
    message: "Cada pedido aceita no máximo 20 unidades somando todos os produtos.",
  });
});

test("checkout rejeita observação acima de 250 caracteres", async () => {
  await assert.rejects(
    prepararCarrinho(banco(), [{ ...itens[0], observacao: "o".repeat(251) }]),
    /250 caracteres/,
  );
});

test("produto simples é cotado pelo preço cadastrado e não aceita montagem", async () => {
  const brownie = { ...tamanho, nome: "Unidade", produto_nome: "Ninho", tipo: "BROWNIE", preco: "8.00", max_frutas: 0, max_caldas: 0, max_acompanhamentos: 0 };
  const entrada = [{ tamanho_id: 1, quantidade: 2, opcoes: [] }];
  const { cotacao } = await prepararCarrinho(banco(brownie, null), entrada);
  assert.equal(cotacao.valor_total, 16);
  assert.equal(cotacao.itens[0].produto_nome, "Ninho");
  await assert.rejects(
    prepararCarrinho(banco(brownie, opcao), [{ ...entrada[0], opcoes: [{ id: 2, quantidade: 1 }] }]),
    /não aceita opções/,
  );
});

function bancoOpcoes(t, opcoesPorId) {
  return {
    query: async (sql, params) => {
      if (sql.includes("FROM tamanhos")) return { rows: t ? [t] : [] };
      if (sql.includes("FROM opcoes_catalogo")) {
        return { rows: params[0].map((id) => opcoesPorId[id]).filter(Boolean) };
      }
      if (sql.includes("FROM promocoes")) return { rows: [] };
      return { rows: [] };
    },
  };
}

test("Traja na tigela aceita Meio a meio com um creme por R$ 2", async () => {
  const opcoesPorId = { 10: { id: 10, nome: "Cupuaçu", tipo: "CREME", preco: "2.00" } };
  const entrada = [{ tamanho_id: 1, quantidade: 1, opcoes: [{ id: 10, quantidade: 1 }] }];
  await assert.rejects(prepararCarrinho(bancoOpcoes(tamanho, opcoesPorId), entrada), /Escolha Meio a meio/);
  const { cotacao } = await prepararCarrinho(bancoOpcoes(tamanho, opcoesPorId), [{ ...entrada[0], modo_creme: "MEIO_A_MEIO" }]);
  assert.equal(cotacao.valor_total, 16);
  assert.equal(cotacao.itens[0].opcoes[0].preco, 2);
});

test("cartão acrescenta R$ 1 uma única vez ao pedido", async () => {
  const { cotacao } = await prepararCarrinho(banco(), itens, { formaPagamento: "CARTAO_CREDITO" });
  assert.equal(cotacao.taxa_pagamento, 1);
  assert.equal(cotacao.valor_total, 41);
  const pix = (await prepararCarrinho(banco(), itens, { formaPagamento: "PIX" })).cotacao;
  assert.equal(pix.taxa_pagamento, 0);
  assert.equal(pix.valor_total, 40);
});

test("Açaí com creme valida Meio a meio e Creme completo sem cobrar sabores incluídos", async () => {
  const opcoesPorId = {
    10: { id: 10, nome: "Cupuaçu", tipo: "CREME", preco: "2.00" },
    11: { id: 11, nome: "Ninho", tipo: "CREME", preco: "2.00" },
  };
  const tamanhoComCreme = { ...tamanho, produto_nome: "Açaí com creme", tipo: "ACAI_COM_CREME", preco: "16.00" };
  await assert.rejects(
    prepararCarrinho(bancoOpcoes(tamanhoComCreme, opcoesPorId), [{ tamanho_id: 1, quantidade: 1, opcoes: [] }]),
    /Meio a meio e Creme completo/,
  );
  const meio = [{ tamanho_id: 1, quantidade: 1, modo_creme: "MEIO_A_MEIO", opcoes: [{ id: 10, quantidade: 1 }] }];
  const { cotacao: cotacaoMeio } = await prepararCarrinho(bancoOpcoes(tamanhoComCreme, opcoesPorId), meio);
  assert.equal(cotacaoMeio.valor_total, 16);
  assert.equal(cotacaoMeio.itens[0].modo_creme, "MEIO_A_MEIO");

  const completo = [{ tamanho_id: 1, quantidade: 1, modo_creme: "CREME_COMPLETO", opcoes: [{ id: 10, quantidade: 1 }, { id: 11, quantidade: 1 }] }];
  const { cotacao } = await prepararCarrinho(bancoOpcoes(tamanhoComCreme, opcoesPorId), completo);
  assert.equal(cotacao.valor_total, 16);
  assert.equal(cotacao.itens[0].valor_unitario, 16);
  assert.deepEqual(cotacao.itens[0].opcoes.map((o) => o.preco), [0, 0]);

  await assert.rejects(
    prepararCarrinho(bancoOpcoes(tamanhoComCreme, opcoesPorId), [{ ...completo[0], modo_creme: "MEIO_A_MEIO" }]),
    /exatamente um sabor/,
  );
  await assert.rejects(
    prepararCarrinho(bancoOpcoes(tamanhoComCreme, opcoesPorId), [{ ...completo[0], opcoes: [{ id: 10, quantidade: 2 }] }]),
    /apenas uma vez/,
  );
});

test("valores decimais retornam total em centavos", async () => {
  const { cotacao } = await prepararCarrinho(banco({ ...tamanho, preco: "14.10" }, { ...opcao, preco: "2.20" }), itens);
  assert.equal(cotacao.valor_total, 37);
});

test("rotas de cotação e confirmação não gravam pedido com preço divergente", async (t) => {
  const { pool } = require("../../config/db");
  const statusLoja = require("../loja/status");
  t.mock.method(statusLoja, "consultarStatusLoja", async () => ({ aberto: true }));
  delete require.cache[require.resolve("./controller")];
  const { cotar, finalizar } = require("./controller");
  const comandos = [];
  const conn = {
    async query(sql) {
      comandos.push(sql);
      if (sql.includes("FROM tamanhos")) return { rows: [tamanho] };
      if (sql.includes("FROM opcoes_catalogo")) return { rows: [opcao] };
      return { rows: [] };
    },
    release() {},
  };
  t.mock.method(pool, "connect", async () => conn);
  let resposta;
  await cotar({ body: { itens } }, { json: (valor) => { resposta = valor; } }, (erro) => { throw erro; });
  assert.equal(resposta.valor_total, 40);
  assert.ok(comandos[0].includes("READ ONLY"));
  let erro;
  await finalizar({ body: { nome: "Teste", telefone: "81999999999", tipo_entrega: "RETIRADA", forma_pagamento: "PIX", itens, cotacao_hash: "antiga" }, get: () => "teste" }, {}, (valor) => { erro = valor; });
  assert.equal(erro.statusCode, 409);
  assert.equal(comandos.some((sql) => /^(INSERT|UPDATE)/.test(sql)), false);
  assert.equal(comandos.at(-1), "ROLLBACK");
});

test("adicional comum cobra preço do catálogo sem consumir limite incluído", async () => {
  const { cotacao } = await prepararCarrinho(banco({ ...tamanho, max_frutas: 0, max_acompanhamentos: 0 },
    { ...opcao, nome: "Leite em pó", tipo: "ADICIONAL_COMUM", preco: "2.00" }), itens);
  assert.equal(cotacao.valor_total, 36);
  assert.equal(cotacao.itens[0].opcoes[0].tipo, "ADICIONAL_COMUM");
  const reajustado = (await prepararCarrinho(banco(tamanho,
    { ...opcao, tipo: "ADICIONAL_COMUM", preco: "4.50" }), itens)).cotacao;
  assert.equal(reajustado.valor_total, 46);
  assert.throws(() => conferirCotacao(cotacao.hash, reajustado), { statusCode: 409 });
});
