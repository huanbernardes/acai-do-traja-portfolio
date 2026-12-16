import test from "node:test";
import assert from "node:assert/strict";
import {
  acaoProduto,
  agruparMontagem,
  descricaoProduto,
  descricaoItemVitrine,
  limiteDoTipo,
  limiteRepeticaoOpcao,
  listarOpcoes,
  nomeProduto,
  nomeItemVitrine,
  nomeItemPedido,
  ordenarOpcoes,
  categoriasDaVitrine,
  opcoesDoGrupo,
  produtosPorSecao,
  resumoCurtoMontagem,
} from "./montagem.js";

const tamanho = { regras: { max_frutas: 2, max_caldas: 1, max_acompanhamentos: 5 } };
const acai = { tipo: "ACAI_TIGELA", tipos_opcao_permitidos: ["FRUTA", "CALDA", "ACOMPANHAMENTO", "CREME", "ADICIONAL"] };
const acaiComCreme = { tipo: "ACAI_COM_CREME", tipos_opcao_permitidos: ["FRUTA", "CALDA", "ACOMPANHAMENTO", "CREME", "ADICIONAL"] };
const melhorado = { tipo: "MELHORADO" };

test("Traja na tigela libera um creme e Cremes do Traja libera até 2 sabores", () => {
  assert.equal(limiteDoTipo("CREME", tamanho, acai), 1);
  assert.equal(limiteDoTipo("CREME", tamanho, acaiComCreme), 2);
  assert.equal(limiteDoTipo("CREME", tamanho, melhorado), 0);
});

test("cremes não alteram os limites de frutas, caldas e acompanhamentos", () => {
  assert.equal(limiteDoTipo("FRUTA", tamanho, acaiComCreme), 2);
  assert.equal(limiteDoTipo("CALDA", tamanho, acaiComCreme), 1);
  assert.equal(limiteDoTipo("ACOMPANHAMENTO", tamanho, acaiComCreme), 5);
});

test("Traja na tigela cobra R$ 2 e Cremes do Traja inclui o sabor", () => {
  const catalogo = { opcoes: [{ id: 1, tipo: "CREME", nome: "Cupuaçu", preco: 2 }] };
  assert.equal(opcoesDoGrupo(catalogo, acai, "CREME")[0].preco, 2);
  assert.equal(opcoesDoGrupo(catalogo, acaiComCreme, "CREME")[0].preco, 0);
});

test("descreve um ou dois sabores incluídos para a cozinha", () => {
  const banana = { tipo: "FRUTA", nome: "Banana", quantidade: 1 };
  assert.deepEqual(listarOpcoes([banana]), ["Banana"]);
  assert.deepEqual(
    listarOpcoes([banana, { tipo: "CREME", nome: "Cupuaçu", preco: 0, quantidade: 1 }], { modoCreme: "MEIO_A_MEIO" }),
    ["Meio a meio: açaí + Cupuaçu", "Banana"],
  );
  assert.deepEqual(
    listarOpcoes(
      [{ tipo: "CREME", nome: "Cupuaçu", preco: 0, quantidade: 1 }, { tipo: "CREME", nome: "Ninho", preco: 0, quantidade: 1 }],
      { modoCreme: "CREME_COMPLETO" },
    ),
    ["Creme completo: Cupuaçu e Ninho"],
  );
});

test("mantém Açaí com creme ao lado do Açaí, antes do Melhorado", () => {
  const produtos = [
    { tipo: "MELHORADO", tamanhos: [{}] },
    { tipo: "ACAI_TIGELA", tamanhos: [{}] },
    { tipo: "ACAI_COM_CREME", tamanhos: [{}] },
  ];
  assert.deepEqual(produtosPorSecao(produtos).map((s) => s.tipo), ["ACAI_TIGELA", "ACAI_COM_CREME", "MELHORADO"]);
});

test("organiza Brownies e Bebidas depois dos produtos montáveis", () => {
  const produtos = ["BEBIDA", "BROWNIE", "MELHORADO", "ACAI_COM_CREME", "ACAI_TIGELA"]
    .map((tipo) => ({ tipo, tamanhos: [{}] }));
  assert.deepEqual(produtosPorSecao(produtos).map((s) => s.tipo), [
    "ACAI_TIGELA", "ACAI_COM_CREME", "MELHORADO", "BROWNIE", "BEBIDA",
  ]);
});

test("vitrine apresenta um card por tamanho e preserva a descrição dos produtos simples", () => {
  const tamanhoP = { nome: "P", regras: { max_frutas: 1, max_caldas: 1, max_acompanhamentos: 4 } };
  assert.equal(nomeItemVitrine({ tipo: "ACAI_TIGELA", nome: "Açaí" }, tamanhoP), "Traja na tigela P");
  assert.match(descricaoItemVitrine({ tipo: "ACAI_TIGELA" }, tamanhoP), /1 fruta, 1 calda e 4 acompanhamentos/);
  assert.equal(nomeItemVitrine({ tipo: "BROWNIE", nome: "Ninho" }, { nome: "Unidade" }), "Ninho");
  assert.equal(descricaoItemVitrine({ tipo: "BROWNIE", descricao: "Fly Brownie sabor Ninho." }, {}), "Fly Brownie sabor Ninho.");
});

test("oculta o tamanho técnico Unidade nos resumos do pedido", () => {
  assert.equal(nomeItemPedido({ produto_nome: "Ninho", tamanho_nome: "Unidade" }), "Ninho");
  assert.equal(nomeItemPedido({ produto_nome: "Açaí", produto_tipo: "ACAI_TIGELA", tamanho_nome: "M" }), "Traja na tigela M");
  assert.equal(nomeItemPedido({ produto_nome: "Açaí na tigela", produto_tipo: "ACAI_TIGELA", tamanho_nome: "GG" }), "Traja na tigela GG");
});

test("apresenta Cremes do Traja como destino claro e explica a opção meio a meio", () => {
  assert.equal(nomeProduto({ tipo: "ACAI_COM_CREME", nome: "Açaí com creme" }), "Cremes do Traja");
  assert.equal(acaoProduto("ACAI_COM_CREME"), "Escolher meus cremes");
  assert.match(descricaoProduto("ACAI_COM_CREME"), /creme completo ou meio a meio com açaí/i);
});

test("agrupa a montagem por leitura e destaca somente os adicionais pagos", () => {
  const grupos = agruparMontagem([
    { tipo: "CREME", nome: "Cupuaçu", preco: 0, quantidade: 1 },
    { tipo: "FRUTA", nome: "Banana", preco: 0, quantidade: 2 },
    { tipo: "CALDA", nome: "Chocolate", preco: 0, quantidade: 1 },
    { tipo: "ACOMPANHAMENTO", nome: "Granola", preco: 0, quantidade: 1 },
    { tipo: "ADICIONAL", nome: "Nutella", preco: 5, quantidade: 1 },
  ], { modoCreme: "MEIO_A_MEIO" });

  assert.deepEqual(grupos.map((grupo) => grupo.rotulo), [
    "Montagem",
    "Frutas",
    "Caldas",
    "Acompanhamentos",
    "Adicionais pagos",
  ]);
  assert.equal(grupos.at(-1).pago, true);
  assert.match(grupos.at(-1).itens[0], /^Nutella \(\+R\$\s5,00\)$/);
});

test("resume a montagem longa sem perder as quantidades", () => {
  const resumo = resumoCurtoMontagem([
    { tipo: "CREME", nome: "Cupuaçu", quantidade: 1 },
    { tipo: "FRUTA", nome: "Banana", quantidade: 2 },
    { tipo: "CALDA", nome: "Chocolate", quantidade: 1 },
    { tipo: "ACOMPANHAMENTO", nome: "Granola", quantidade: 2 },
    { tipo: "ADICIONAL", nome: "Nutella", quantidade: 1 },
  ], "MEIO_A_MEIO");

  assert.equal(resumo, "Meio a meio · 1 sabor · 2 frutas · 1 calda · 2 acompanhamentos · 1 adicional pago");
});

test("creme repetido continua sendo apresentado como um único sabor", () => {
  assert.equal(
    resumoCurtoMontagem([{ tipo: "CREME", nome: "Chocomenta", quantidade: 2 }], "CREME_COMPLETO"),
    "Creme completo · 1 sabor",
  );
});

test("brownie vira \"Brownie de <sabor>\" e vale para sabores novos", () => {
  assert.equal(nomeItemPedido({ produto_nome: "Nesquik", produto_tipo: "BROWNIE", tamanho_nome: "Unidade" }), "Brownie de Nesquik");
  assert.equal(nomeItemPedido({ produto_nome: "Ninho", tipo: "BROWNIE", tamanho_nome: "Unidade" }), "Brownie de Ninho");
  assert.equal(nomeItemPedido({ produto_nome: "Morango com Nutella", produto_tipo: "BROWNIE", tamanho_nome: "Unidade" }), "Brownie de Morango com Nutella");
  assert.equal(nomeItemPedido({ produto_nome: "Brownie de Ninho", produto_tipo: "BROWNIE", tamanho_nome: "Unidade" }), "Brownie de Ninho");
  assert.equal(nomeItemPedido({ produto_nome: "Coquinha 250ml", produto_tipo: "BEBIDA", tamanho_nome: "Unidade" }), "Coquinha 250ml");
});

test("pedidos antigos de creme também aparecem como Cremes do Traja", () => {
  assert.equal(nomeItemPedido({ produto_nome: "Cremes", produto_tipo: "ACAI_COM_CREME", tamanho_nome: "300ml" }), "Cremes do Traja 300ml");
});

test("respeita a ordem definida no painel antes do nome", () => {
  const catalogo = { opcoes: [
    { id: 1, tipo: "ACOMPANHAMENTO", nome: "Granola", preco: 0, ordem: 20 },
    { id: 2, tipo: "ACOMPANHAMENTO", nome: "Bis", preco: 0, ordem: 10 },
  ] };
  assert.deepEqual(opcoesDoGrupo(catalogo, acai, "ACOMPANHAMENTO").map((o) => o.nome), ["Bis", "Granola"]);
});

test("detalhe e impressão respeitam a ordem configurada dos acompanhamentos", () => {
  const opcoes = [
    { tipo: "ACOMPANHAMENTO", nome: "Bis", ordem: 30, quantidade: 1 },
    { tipo: "ACOMPANHAMENTO", nome: "Granola", ordem: 10, quantidade: 1 },
    { tipo: "ACOMPANHAMENTO", nome: "Canudo", ordem: 20, quantidade: 1 },
  ];
  assert.deepEqual(ordenarOpcoes(opcoes).map((opcao) => opcao.nome), ["Granola", "Canudo", "Bis"]);
  assert.deepEqual(agruparMontagem(opcoes)[0].itens, ["Granola", "Canudo", "Bis"]);
});

test("usa o limite individual da opção e mantém 2 para catálogos antigos", () => {
  assert.equal(limiteRepeticaoOpcao({ nome: "Bis", max_por_item: 1 }), 1);
  assert.equal(limiteRepeticaoOpcao({ nome: "Granola", max_por_item: 3 }), 3);
  assert.equal(limiteRepeticaoOpcao({ nome: "Legado" }), 2);
});

test("categorias da vitrine juntam brownies e bebidas em um bloco só", () => {
  const unidade = (id, preco) => ({ id, nome: "Unidade", preco, regras: null });
  const categorias = categoriasDaVitrine([
    { id: 1, nome: "Açaí", tipo: "ACAI_TIGELA", tamanhos: [{ id: 10, nome: "P", preco: 12, regras: null }, { id: 11, nome: "M", preco: 18, regras: null }] },
    { id: 2, nome: "Ninho", tipo: "BROWNIE", tamanhos: [unidade(20, 8)] },
    { id: 3, nome: "Nesquik", tipo: "BROWNIE", tamanhos: [unidade(21, 8)] },
    { id: 4, nome: "Água", tipo: "BEBIDA", tamanhos: [unidade(30, 2)] },
    { id: 5, nome: "Coquinha 250ml", tipo: "BEBIDA", tamanhos: [unidade(31, 3.5)] },
  ]);
  assert.deepEqual(categorias.map((c) => c.tipo), ["ACAI_TIGELA", "BROWNIE", "BEBIDA"]);
  assert.equal(categorias[0].aPartirDe, 12);
  assert.equal(categorias[0].detalhe, null);
  assert.equal(categorias[1].detalhe, "Ninho e Nesquik");
  assert.equal(categorias[2].aPartirDe, 2);
  assert.equal(categorias[2].detalhe, "Água e Coquinha 250ml");
});

test("categoria usa a primeira foto de tamanho quando o produto não tem foto geral", () => {
  const [categoria] = categoriasDaVitrine([{
    id: 1,
    nome: "Traja na tigela",
    tipo: "ACAI_TIGELA",
    imagem_url: null,
    tamanhos: [{ id: 10, nome: "PP", preco: 14, imagem_url: "https://cdn.exemplo/pp.webp" }],
  }]);
  assert.equal(categoria.imagem, "https://cdn.exemplo/pp.webp");
});

test("adicionais comuns são pagos e separados dos acompanhamentos incluídos", () => {
  const grupos = agruparMontagem([
    { tipo: "ACOMPANHAMENTO", nome: "Leite em pó", preco: 0 },
    { tipo: "ADICIONAL_COMUM", nome: "Leite em pó", preco: 2, quantidade: 2 },
  ]);
  assert.equal(grupos.length, 2);
  assert.equal(grupos[1].rotulo, "Adicionais comuns");
  assert.equal(grupos[1].pago, true);
  assert.match(grupos[1].itens[0], /4,00/);
});
