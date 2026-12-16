import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { atualizarNoCatalogo, criarNoCatalogo, listarCatalogoAdmin } from "../../api/painel.js";
import { reais } from "../../lib/format.js";
import { GRUPOS, NOMES_SECAO } from "../../lib/montagem.js";
import { useToast } from "../../state/Toast.jsx";
import Aviso from "../../components/ui/Aviso.jsx";
import Carregando, { Girando } from "../../components/ui/Carregando.jsx";
import Interruptor from "../../components/ui/Interruptor.jsx";
import { useSessao } from "./Sessao.jsx";

const CHAVE_DA_RESPOSTA = { produtos: "produto", tamanhos: "tamanho", opcoes: "opcao" };
const TIPOS_PAGOS = new Set(["CREME", "ADICIONAL", "ADICIONAL_COMUM"]);
const TIPOS_SIMPLES = new Set(["BROWNIE", "BEBIDA"]);

const paraTexto = (valor) => Number(valor).toFixed(2).replace(".", ",");
const LIMITES = [["max_frutas", "Frutas"], ["max_caldas", "Caldas"], ["max_acompanhamentos", "Acompanhamentos"]];
const regrasDoForm = (campos) => Object.fromEntries(LIMITES.map(([campo]) => [campo, campos[campo] === "" ? null : Number(campos[campo])]));

async function buscarCatalogoAdmin(token) {
  const [produtos, tamanhos, opcoes, categorias] = await Promise.all(
    ["produtos", "tamanhos", "opcoes", "categorias"].map((recurso) => listarCatalogoAdmin(token, recurso)),
  );
  return {
    produtos: produtos.produtos || [],
    tamanhos: tamanhos.tamanhos || [],
    opcoes: opcoes.opcoes || [],
    categorias: categorias.categorias || [],
  };
}

function CamposRegras({ tipo, regras }) {
  const melhorado = tipo === "MELHORADO";
  const simples = tipo === "BROWNIE" || tipo === "BEBIDA";
  return (
    <fieldset className="grid gap-3 rounded-xl bg-acai-50 p-3 sm:col-span-2 sm:grid-cols-3">
      <legend className="text-sm font-bold">Limites incluídos por unidade</legend>
      {LIMITES.map(([campo, titulo]) => (
        <Entrada key={campo} rotulo={titulo}>
          <input required name={campo} type="number" min="0" step="1" readOnly={melhorado || simples}
            defaultValue={simples ? 0 : melhorado ? (campo === "max_caldas" ? 1 : 0) : (regras?.[campo] ?? "")} className="campo" />
        </Entrada>
      ))}
      <p className="text-xs sm:col-span-3">Sem excedente pago. Cada acompanhamento também respeita o limite individual configurado no painel.</p>
    </fieldset>
  );
}

function RegrasEditaveis({ tamanho, tipo, aoSalvar }) {
  const [salvando, setSalvando] = useState(false);
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-bold text-acai-800">
        {tamanho.regras ? "Editar limites de montagem" : "Configuração pendente — definir limites para vender"}
      </summary>
      <form className="mt-3 grid gap-3" onSubmit={async (evento) => {
        evento.preventDefault();
        const regras = regrasDoForm(Object.fromEntries(new FormData(evento.currentTarget)));
        setSalvando(true);
        try { await aoSalvar(regras); } finally { setSalvando(false); }
      }}>
        <CamposRegras key={JSON.stringify(tamanho.regras)} tipo={tipo} regras={tamanho.regras} />
        <button disabled={salvando} className="btn btn-primary btn-sm justify-self-start">Salvar limites</button>
      </form>
    </details>
  );
}

function PrecoEditavel({ valor, aoSalvar, rotulo }) {
  const [texto, setTexto] = useState(paraTexto(valor));
  const [salvando, setSalvando] = useState(false);
  const numero = Number(texto.replace(",", "."));
  const mudou = Number.isFinite(numero) && numero > 0 && numero !== Number(valor);

  async function salvar(evento) {
    evento.preventDefault();
    setSalvando(true);
    try {
      await aoSalvar(numero);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="flex items-center gap-1.5">
      <span className="text-sm font-bold text-acai-950/60" aria-hidden="true">R$</span>
      <input
        aria-label={rotulo}
        inputMode="decimal"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        className="campo w-24 px-2.5 py-1.5 text-sm tabular-nums"
      />
      {mudou && (
        <button type="submit" disabled={salvando} className="btn btn-primary btn-sm">
          {salvando ? <Girando tamanho={14} /> : "Salvar"}
        </button>
      )}
    </form>
  );
}

function ControlePrecoCreme({ opcao, aoSalvar }) {
  const [salvando, setSalvando] = useState(false);
  const gratis = Number(opcao.preco_adicional) === 0;
  async function alternar() {
    setSalvando(true);
    try {
      await aoSalvar(gratis ? 2 : 0);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`rounded-full px-3 py-2 text-xs font-extrabold ${gratis ? "bg-green-100 text-green-900" : "bg-acai-100 text-acai-900"}`}>
        {gratis ? "Promoção ativa · Grátis" : `Cobrança ativa · ${reais(opcao.preco_adicional)}`}
      </span>
      <button type="button" disabled={salvando} onClick={alternar} className="btn btn-ghost btn-sm">
        {salvando && <Girando tamanho={14} />}
        {gratis ? `Voltar a cobrar ${reais(2)}` : "Oferecer grátis"}
      </button>
    </div>
  );
}

function FotoTamanhoEditavel({ tamanho, aoSalvar }) {
  const [salvando, setSalvando] = useState(false);
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-bold text-acai-800">Editar foto deste tamanho</summary>
      <form className="mt-3 grid gap-3" onSubmit={async (evento) => {
        evento.preventDefault();
        const imagem_url = new FormData(evento.currentTarget).get("imagem_url");
        setSalvando(true);
        try { await aoSalvar({ imagem_url }); } finally { setSalvando(false); }
      }}>
        <Entrada rotulo="URL pública da foto (opcional)">
          <input
            name="imagem_url"
            defaultValue={tamanho.imagem_url || ""}
            maxLength={500}
            type="url"
            placeholder="https://..."
            className="campo"
          />
          <span className="mt-1 block text-xs text-acai-800/65">
            Em produtos com vários tamanhos, vazio exibe “Foto em breve”.
          </span>
        </Entrada>
        <button type="submit" disabled={salvando} className="btn btn-primary btn-sm justify-self-start">
          {salvando ? <Girando tamanho={14} /> : "Salvar foto"}
        </button>
      </form>
    </details>
  );
}

function OrdemEditavel({ valor = 0, aoSalvar, rotulo }) {
  const [texto, setTexto] = useState(String(valor));
  const [salvando, setSalvando] = useState(false);
  const numero = Number(texto);
  const mudou = Number.isSafeInteger(numero) && numero >= 0 && numero !== Number(valor || 0);

  return (
    <form onSubmit={async (evento) => {
      evento.preventDefault();
      if (!mudou) return;
      setSalvando(true);
      try { await aoSalvar(numero); } finally { setSalvando(false); }
    }} className="flex items-center gap-1.5">
      <label className="text-xs font-bold text-acai-950/60">
        Ordem
        <input
          aria-label={rotulo}
          type="number"
          min="0"
          step="1"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          className="campo ml-1.5 w-20 px-2.5 py-1.5 text-sm tabular-nums"
        />
      </label>
      {mudou && <button type="submit" disabled={salvando} className="btn btn-primary btn-sm">{salvando ? <Girando tamanho={14} /> : "Salvar"}</button>}
    </form>
  );
}

function LimiteRepeticaoEditavel({ valor = 2, aoSalvar, rotulo }) {
  const [texto, setTexto] = useState(String(valor));
  const [salvando, setSalvando] = useState(false);
  const numero = Number(texto);
  const mudou = Number.isSafeInteger(numero) && numero >= 1 && numero <= 20 && numero !== Number(valor || 2);

  return (
    <form onSubmit={async (evento) => {
      evento.preventDefault();
      if (!mudou) return;
      setSalvando(true);
      try { await aoSalvar(numero); } finally { setSalvando(false); }
    }} className="flex items-center gap-1.5">
      <label className="text-xs font-bold text-acai-950/60">
        Máximo por item
        <input
          aria-label={rotulo}
          type="number"
          min="1"
          max="20"
          step="1"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          className="campo ml-1.5 w-20 px-2.5 py-1.5 text-sm tabular-nums"
        />
      </label>
      {mudou && <button type="submit" disabled={salvando} className="btn btn-primary btn-sm">{salvando ? <Girando tamanho={14} /> : "Salvar"}</button>}
    </form>
  );
}

function ApresentacaoEditavel({ produto, aoSalvar }) {
  const [salvando, setSalvando] = useState(false);
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm font-bold text-acai-800">Editar nome, descrição e foto</summary>
      <form className="mt-3 grid gap-3" onSubmit={async (evento) => {
        evento.preventDefault();
        const campos = Object.fromEntries(new FormData(evento.currentTarget));
        setSalvando(true);
        try { await aoSalvar(campos); } finally { setSalvando(false); }
      }}>
        <Entrada rotulo="Nome"><input required name="nome" defaultValue={produto.nome} className="campo" /></Entrada>
        <Entrada rotulo="Descrição"><textarea name="descricao" defaultValue={produto.descricao || ""} maxLength={300} rows={2} className="campo resize-none" /></Entrada>
        <Entrada rotulo="Foto geral do produto (opcional)">
          <input name="imagem_url" defaultValue={produto.imagem_url || ""} maxLength={500} type="url" placeholder="https://..." className="campo" />
          <span className="mt-1 block text-xs text-acai-800/65">Usada na categoria e em produtos com apenas um tamanho.</span>
        </Entrada>
        <button type="submit" disabled={salvando} className="btn btn-primary btn-sm justify-self-start">
          {salvando ? <Girando tamanho={14} /> : "Salvar apresentação"}
        </button>
      </form>
    </details>
  );
}

function Linha({ ativo, children, interruptor }) {
  return (
    <li className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${ativo ? "" : "bg-acai-50/70"}`}>
      <div className={`min-w-0 flex-1 ${ativo ? "" : "opacity-55"}`}>{children}</div>
      <div className="flex items-center gap-3">
        {!ativo && <span className="selo bg-acai-100 text-acai-800">Inativo</span>}
        {interruptor}
      </div>
    </li>
  );
}

function Entrada({ rotulo, children }) {
  return (
    <label className="block">
      <span className="rotulo">{rotulo}</span>
      {children}
    </label>
  );
}

function ProdutoSimplesEditavel({ produto, tamanho, aoAlternar, aoSalvarProduto, aoSalvarPreco }) {
  const disponivel = produto.ativo && tamanho?.ativo;
  return (
    <Linha
      ativo={disponivel}
      interruptor={(
        <Interruptor
          ativo={disponivel}
          desabilitado={!tamanho}
          rotulo={`${disponivel ? "Esgotar" : "Disponibilizar"} ${produto.nome}`}
          aoMudar={aoAlternar}
        />
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-extrabold text-acai-900">{produto.nome}</p>
          {produto.descricao && <p className="mt-1 text-sm text-acai-950/70">{produto.descricao}</p>}
        </div>
        {tamanho ? (
          <PrecoEditavel
            key={tamanho.preco}
            valor={tamanho.preco}
            rotulo={`Preço de ${produto.nome}`}
            aoSalvar={aoSalvarPreco}
          />
        ) : (
          <span className="selo bg-pitanga-100 text-pitanga-700">Preço não configurado</span>
        )}
      </div>
      <ApresentacaoEditavel produto={produto} aoSalvar={aoSalvarProduto} />
    </Linha>
  );
}

const ABAS_FORM = [
  { id: "produtos", nome: "Novo produto" },
  { id: "tamanhos", nome: "Novo tamanho" },
  { id: "opcoes", nome: "Nova opção" },
];

export default function CatalogoTab() {
  const { token } = useSessao();
  const avisar = useToast();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [formulario, setFormulario] = useState("produtos");
  const [tipoOpcao, setTipoOpcao] = useState("FRUTA");
  const [tipoProduto, setTipoProduto] = useState("ACAI_TIGELA");
  const [busca, setBusca] = useState("");
  const [visao, setVisao] = useState("produtos");
  const [enviando, setEnviando] = useState(false);
  const [produtoTamanho, setProdutoTamanho] = useState("");

  const carregar = useCallback(async () => {
    try {
      setDados(await buscarCatalogoAdmin(token));
      setErro("");
    } catch (falha) {
      if (falha.status !== 401) setErro(falha.message);
    }
  }, [token]);

  useEffect(() => {
    let ativo = true;
    buscarCatalogoAdmin(token)
      .then((novosDados) => {
        if (!ativo) return;
        setDados(novosDados);
        setErro("");
      })
      .catch((falha) => {
        if (ativo && falha.status !== 401) setErro(falha.message);
      });
    return () => { ativo = false; };
  }, [token]);

  const termo = busca.trim().toLowerCase();
  const filtrar = (item) => !termo || item.nome.toLowerCase().includes(termo);

  async function atualizar(recurso, item, campos) {
    try {
      const resposta = await atualizarNoCatalogo(token, recurso, item.id, campos);
      const novo = resposta[CHAVE_DA_RESPOSTA[recurso]];
      setDados((atual) => ({ ...atual, [recurso]: atual[recurso].map((x) => (x.id === item.id ? { ...x, ...novo } : x)) }));
      return true;
    } catch (falha) {
      avisar(falha.message, "erro");
      return false;
    }
  }

  async function alternar(recurso, item) {
    const ok = await atualizar(recurso, item, { ativo: !item.ativo });
    if (ok) avisar(`${item.nome} ${item.ativo ? "desativado" : "ativado"}.`);
  }

  async function criar(evento) {
    evento.preventDefault();
    const formulario_ = evento.currentTarget;
    const campos = Object.fromEntries(new FormData(formulario_));
    const recurso = formulario;
    const corpo = { ...campos };

    if (recurso === "produtos" && (campos.tipo === "BROWNIE" || campos.tipo === "BEBIDA")) {
      corpo.preco = Number(String(campos.preco).replace(",", "."));
    }

    if (recurso === "tamanhos") {
      corpo.produto_id = Number(campos.produto_id);
      corpo.preco = Number(String(campos.preco).replace(",", "."));
      corpo.volume_ml = campos.volume_ml ? Number(campos.volume_ml) : null;
      corpo.regras = regrasDoForm(campos);
      for (const [campo] of LIMITES) delete corpo[campo];
    }
    if (recurso === "opcoes") {
      corpo.categoria_id = Number(campos.categoria_id);
      // O backend recusa preço em fruta, calda e acompanhamento, e exige em creme e adicional.
      corpo.preco_adicional = TIPOS_PAGOS.has(campos.tipo) ? Number(String(campos.preco_adicional).replace(",", ".")) : null;
      corpo.max_por_item = ["ACOMPANHAMENTO", "ADICIONAL_COMUM"].includes(campos.tipo) ? Number(campos.max_por_item) : 2;
    }

    setEnviando(true);
    try {
      await criarNoCatalogo(token, recurso, corpo);
      formulario_.reset();
      setTipoOpcao("FRUTA");
      setTipoProduto("ACAI_TIGELA");
      setProdutoTamanho("");
      avisar("Cadastrado com sucesso.");
      await carregar();
    } catch (falha) {
      avisar(falha.message, "erro");
    } finally {
      setEnviando(false);
    }
  }

  if (!dados && !erro) return <Carregando texto="Carregando catálogo" />;
  if (!dados) {
    return (
      <Aviso
        tipo="erro"
        acao={
          <button type="button" className="btn btn-perigo btn-sm" onClick={carregar}>
            Tentar de novo
          </button>
        }
      >
        Não foi possível carregar o catálogo. {erro}
      </Aviso>
    );
  }

  const tamanhosPorProduto = dados.produtos
    .filter((produto) => !TIPOS_SIMPLES.has(produto.tipo))
    .map((produto) => ({
      produto,
      itens: dados.tamanhos.filter((t) => t.produto_id === produto.id && (filtrar(produto) || filtrar(t))),
    }))
    .filter((g) => g.itens.length);

  const opcoesPorTipo = GRUPOS.map((g) => ({ ...g, itens: dados.opcoes.filter((o) => o.tipo === g.tipo && (visao === "todas" || visao === g.tipo) && filtrar(o)) })).filter(
    (g) => g.itens.length,
  );

  const produtosFiltrados = dados.produtos.filter(filtrar);
  const produtosMontaveis = produtosFiltrados.filter((produto) => !TIPOS_SIMPLES.has(produto.tipo));
  const gruposSimples = [
    { tipo: "BROWNIE", titulo: "Brownies" },
    { tipo: "BEBIDA", titulo: "Bebidas" },
  ].map((grupo) => ({
    ...grupo,
    itens: produtosFiltrados.filter((produto) => produto.tipo === grupo.tipo),
  })).filter((grupo) => grupo.itens.length);

  const tamanhoUnidade = (produto) => dados.tamanhos.find((tamanho) => tamanho.produto_id === produto.id);

  async function alternarProdutoSimples(produto, tamanho) {
    if (!tamanho) {
      avisar(`${produto.nome} está sem preço configurado.`, "erro");
      return;
    }
    const disponivel = produto.ativo && tamanho.ativo;
    if (disponivel) {
      if (await atualizar("produtos", produto, { ativo: false })) avisar(`${produto.nome} marcado como esgotado.`);
      return;
    }
    if (!tamanho.ativo && !(await atualizar("tamanhos", tamanho, { ativo: true }))) return;
    if (!produto.ativo && !(await atualizar("produtos", produto, { ativo: true }))) return;
    avisar(`${produto.nome} disponível novamente.`);
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <details className="rounded-2xl border border-acai-800/10 bg-white p-5">
        <summary className="cursor-pointer text-lg font-extrabold text-acai-900">+ Adicionar produto, tamanho ou opção</summary>
        <p className="mt-2 text-sm text-acai-950/60">Para alterar preços e disponibilidade, use os itens abaixo.</p>
        <div role="tablist" aria-label="Tipo de cadastro" className="mt-3 flex rounded-xl bg-acai-100 p-1">
          {ABAS_FORM.map((aba) => (
            <button
              key={aba.id}
              type="button"
              role="tab"
              aria-selected={formulario === aba.id}
              onClick={() => { setFormulario(aba.id); setProdutoTamanho(""); }}
              className={`flex-1 rounded-lg px-2 py-2 text-sm font-extrabold ${
                formulario === aba.id ? "bg-white text-acai-900 shadow-sm" : "text-acai-800/70"
              }`}
            >
              {aba.nome}
            </button>
          ))}
        </div>

        <form key={formulario} onSubmit={criar} className="mt-4 grid gap-3 sm:grid-cols-2">
          {formulario === "produtos" && (
            <>
              <Entrada rotulo="Nome">
                <input required name="nome" className="campo" />
              </Entrada>
              <Entrada rotulo="Tipo">
                <select name="tipo" className="campo" value={tipoProduto} onChange={(e) => setTipoProduto(e.target.value)}>
                  {Object.entries(NOMES_SECAO).map(([valor, nome]) => (
                    <option key={valor} value={valor}>
                      {nome}
                    </option>
                  ))}
                </select>
              </Entrada>
              <Entrada rotulo="Descrição">
                <textarea name="descricao" maxLength={300} rows={2} placeholder="Sabor, composição ou detalhes" className="campo resize-none" />
              </Entrada>
              <Entrada rotulo="URL pública da foto (opcional)">
                <input name="imagem_url" maxLength={500} type="url" placeholder="https://..." className="campo" />
                <span className="mt-1 block text-xs text-acai-800/65">Use um link que abra a imagem diretamente, sem login.</span>
              </Entrada>
              {(tipoProduto === "BROWNIE" || tipoProduto === "BEBIDA") && (
                <>
                  <Entrada rotulo="Preço da unidade (R$)">
                    <input required name="preco" type="number" step="0.01" min="0.01" className="campo" />
                  </Entrada>
                  {tipoProduto === "BROWNIE" && (
                    <p className="self-end text-sm text-acai-800/70 sm:pb-3">
                      Cadastre cada sabor separadamente para que ele tenha foto, preço e disponibilidade próprios.
                    </p>
                  )}
                </>
              )}
            </>
          )}

          {formulario === "tamanhos" && (
            <>
              <Entrada rotulo="Produto">
                <select required name="produto_id" className="campo" value={produtoTamanho} onChange={(e) => setProdutoTamanho(e.target.value)}>
                  <option value="" disabled>
                    Escolha
                  </option>
                  {dados.produtos
                    .filter((p) => p.ativo && !TIPOS_SIMPLES.has(p.tipo))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                </select>
              </Entrada>
              <Entrada rotulo="Nome (ex.: 300ml)">
                <input required name="nome" className="campo" />
              </Entrada>
              <Entrada rotulo="Volume em ml (opcional)">
                <input name="volume_ml" type="number" min="1" className="campo" />
              </Entrada>
              <Entrada rotulo="Preço (R$)">
                <input required name="preco" type="number" step="0.01" min="0.01" className="campo" />
              </Entrada>
              <Entrada rotulo="URL pública da foto (opcional)">
                <input name="imagem_url" maxLength={500} type="url" placeholder="https://..." className="campo" />
                <span className="mt-1 block text-xs text-acai-800/65">Foto exclusiva deste tamanho.</span>
              </Entrada>
              <CamposRegras key={produtoTamanho} tipo={dados.produtos.find((p) => p.id === Number(produtoTamanho))?.tipo} />
            </>
          )}

          {formulario === "opcoes" && (
            <>
              <Entrada rotulo="Categoria">
                <select required name="categoria_id" className="campo" defaultValue="">
                  <option value="" disabled>
                    Escolha
                  </option>
                  {dados.categorias
                    .filter((c) => c.ativo)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                </select>
              </Entrada>
              <Entrada rotulo="Tipo">
                <select name="tipo" className="campo" value={tipoOpcao} onChange={(e) => setTipoOpcao(e.target.value)}>
                  {GRUPOS.map((g) => (
                    <option key={g.tipo} value={g.tipo}>
                      {g.titulo}
                    </option>
                  ))}
                </select>
              </Entrada>
              <Entrada rotulo="Nome">
                <input required name="nome" className="campo" />
              </Entrada>
              {TIPOS_PAGOS.has(tipoOpcao) && (
                <Entrada rotulo="Preço adicional (R$)">
                  <input required name="preco_adicional" type="number" step="0.01" min="0.01" className="campo" />
                </Entrada>
              )}
              {["ACOMPANHAMENTO", "ADICIONAL_COMUM"].includes(tipoOpcao) && (
                <Entrada rotulo="Máximo do mesmo acompanhamento por item">
                  <input required name="max_por_item" type="number" min="1" max="20" step="1" defaultValue="2" className="campo" />
                  <span className="mt-1 block text-xs text-acai-800/65">Ex.: Bis = 1; opções que podem repetir = 2.</span>
                </Entrada>
              )}
            </>
          )}

          <div className="sm:col-span-2">
            <button type="submit" disabled={enviando} className="btn btn-primary">
              {enviando && <Girando tamanho={16} />} Cadastrar
            </button>
          </div>
        </form>
      </details>

      <section>
        <h1 className="font-display text-2xl font-extrabold text-acai-900">Seu catálogo</h1>
        <p className="mt-1 text-sm text-acai-950/65">Escolha uma categoria para alterar preço ou disponibilidade.</p>
        <div role="group" aria-label="Categorias do catálogo" className="my-4 flex flex-wrap gap-2">
          {[{ tipo: "produtos", titulo: "Produtos e tamanhos" }, ...GRUPOS, { tipo: "todas", titulo: "Todas as opções" }].map((grupo) => (
            <button key={grupo.tipo} type="button" className="chip" aria-pressed={visao === grupo.tipo} onClick={() => setVisao(grupo.tipo)}>{grupo.titulo}</button>
          ))}
        </div>
        {visao === "ADICIONAL_COMUM" && <Aviso className="mb-4">Porções extras pagas de frutas e acompanhamentos. O preço abaixo é cobrado por porção, além do que já vem incluído no produto.</Aviso>}
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-acai-800/60" aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar no catálogo"
            placeholder="Buscar por nome"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="campo pl-10"
          />
        </div>
        <p className="mt-2 text-sm text-acai-950/60">
          Produtos e tamanhos desativados aparecem como “Esgotado” e não podem ser escolhidos. Opções desativadas ficam ocultas.
        </p>

        {visao === "produtos" && <>
        <h2 className="mt-6 mb-2 text-xl font-extrabold text-acai-900">Produtos montáveis</h2>
        <ul className="divide-y divide-acai-800/10 overflow-hidden rounded-2xl border border-acai-800/10 bg-white">
          {produtosMontaveis.map((produto) => (
            <Linha
              key={produto.id}
              ativo={produto.ativo}
              interruptor={<Interruptor ativo={produto.ativo} rotulo={`Ativar ${produto.nome}`} aoMudar={() => alternar("produtos", produto)} />}
            >
              <p className="font-extrabold text-acai-900">{produto.nome}</p>
              <p className="text-sm text-acai-950/60">{NOMES_SECAO[produto.tipo] || produto.tipo}</p>
              {produto.descricao && <p className="mt-1 text-sm text-acai-950/70">{produto.descricao}</p>}
              <ApresentacaoEditavel produto={produto} aoSalvar={async (campos) => {
                if (await atualizar("produtos", produto, campos)) avisar(`${produto.nome} atualizado.`);
              }} />
            </Linha>
          ))}
          {produtosMontaveis.length === 0 && <li className="px-4 py-6 text-center text-sm text-acai-950/55">Nada encontrado.</li>}
        </ul>

        {gruposSimples.map((grupo) => (
          <div key={grupo.tipo} className="mt-8">
            <h2 className="mb-2 text-xl font-extrabold text-acai-900">{grupo.titulo}</h2>
            <p className="mb-2 text-sm text-acai-950/60">
              Edite preço, apresentação e disponibilidade sem acessar o tamanho técnico “Unidade”.
            </p>
            <ul className="divide-y divide-acai-800/10 overflow-hidden rounded-2xl border border-acai-800/10 bg-white">
              {grupo.itens.map((produto) => {
                const tamanho = tamanhoUnidade(produto);
                return (
                  <ProdutoSimplesEditavel
                    key={produto.id}
                    produto={produto}
                    tamanho={tamanho}
                    aoAlternar={() => alternarProdutoSimples(produto, tamanho)}
                    aoSalvarProduto={async (campos) => {
                      if (await atualizar("produtos", produto, campos)) avisar(`${produto.nome} atualizado.`);
                    }}
                    aoSalvarPreco={async (preco) => {
                      if (await atualizar("tamanhos", tamanho, { preco })) avisar(`Preço de ${produto.nome}: ${reais(preco)}.`);
                    }}
                  />
                );
              })}
            </ul>
          </div>
        ))}

        <h2 className="mt-8 mb-2 text-xl font-extrabold text-acai-900">Tamanhos</h2>
        {tamanhosPorProduto.map(({ produto, itens }) => (
          <div key={produto.id} className="mb-4">
            <h3 className="mb-1.5 text-sm font-extrabold text-acai-950/60">{produto.nome}</h3>
            <ul className="divide-y divide-acai-800/10 overflow-hidden rounded-2xl border border-acai-800/10 bg-white">
              {itens.map((tamanho) => (
                <Linha
                  key={tamanho.id}
                  ativo={tamanho.ativo}
                  interruptor={<Interruptor ativo={tamanho.ativo} rotulo={`Ativar ${tamanho.nome}`} aoMudar={() => alternar("tamanhos", tamanho)} />}
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <p className="font-extrabold text-acai-900">
                      {tamanho.nome}
                      {tamanho.volume_ml ? <span className="ml-2 text-sm font-semibold text-acai-950/55">{tamanho.volume_ml} ml</span> : null}
                    </p>
                    <PrecoEditavel
                      key={tamanho.preco}
                      valor={tamanho.preco}
                      rotulo={`Preço de ${tamanho.nome}`}
                      aoSalvar={async (preco) => {
                        if (await atualizar("tamanhos", tamanho, { preco })) avisar(`Preço de ${tamanho.nome}: ${reais(preco)}.`);
                      }}
                    />
                  </div>
                  <RegrasEditaveis tamanho={tamanho} tipo={produto.tipo} aoSalvar={async (regras) => {
                    if (await atualizar("tamanhos", tamanho, { regras })) avisar(`Limites de ${tamanho.nome} atualizados.`);
                  }} />
                  <FotoTamanhoEditavel tamanho={tamanho} aoSalvar={async (campos) => {
                    if (await atualizar("tamanhos", tamanho, campos)) avisar(`Foto de ${tamanho.nome} atualizada.`);
                  }} />
                </Linha>
              ))}
            </ul>
          </div>
        ))}

        </>}
        {visao !== "produtos" && <h2 className="mt-6 mb-3 text-xl font-extrabold text-acai-900">Opções de montagem</h2>}
        {visao !== "produtos" && opcoesPorTipo.length === 0 && <p className="rounded-2xl border border-dashed border-acai-800/20 p-6 text-center text-sm">Nenhuma opção encontrada nesta categoria.</p>}
        {opcoesPorTipo.map((grupo) => (
          <div key={grupo.tipo} className="mb-4">
            <h3 className="mb-1.5 text-sm font-extrabold text-acai-950/60">{grupo.titulo}</h3>
            <ul className="divide-y divide-acai-800/10 overflow-hidden rounded-2xl border border-acai-800/10 bg-white">
              {grupo.itens.map((opcao) => (
                <Linha
                  key={opcao.id}
                  ativo={opcao.ativo}
                  interruptor={<Interruptor ativo={opcao.ativo} rotulo={`Ativar ${opcao.nome}`} aoMudar={() => alternar("opcoes", opcao)} />}
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <p className="font-extrabold text-acai-900">{opcao.nome}</p>
                    {opcao.tipo === "ADICIONAL_COMUM" && opcao.preco_adicional == null && <span className="text-sm text-pitanga-700">Defina o preço antes de ativar.</span>}
                    {opcao.tipo === "CREME" && opcao.ativo && (
                      <ControlePrecoCreme
                        key={`preco-creme-${opcao.preco_adicional}`}
                        opcao={opcao}
                        aoSalvar={async (preco) => {
                          if (await atualizar("opcoes", opcao, { preco_adicional: preco })) avisar(preco === 0 ? `${opcao.nome} marcado como grátis (promoção limitada).` : `${opcao.nome}: cobrança de ${reais(preco)} reativada.`);
                        }}
                      />
                    )}
                    {["ADICIONAL", "ADICIONAL_COMUM"].includes(opcao.tipo) && (
                      <PrecoEditavel
                        key={opcao.preco_adicional}
                        valor={opcao.preco_adicional}
                        rotulo={`Preço de ${opcao.nome}`}
                        aoSalvar={async (preco) => {
                          if (await atualizar("opcoes", opcao, { preco_adicional: preco })) avisar(`Preço de ${opcao.nome}: ${reais(preco)}.`);
                        }}
                      />
                    )}
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-bold text-acai-800/70">Ordem e limite de repetição</summary>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                    <OrdemEditavel
                      key={`ordem-${opcao.ordem}`}
                      valor={opcao.ordem}
                      rotulo={`Ordem de ${opcao.nome}`}
                      aoSalvar={async (ordem) => {
                        if (await atualizar("opcoes", opcao, { ordem })) avisar(`Ordem de ${opcao.nome} atualizada.`);
                      }}
                    />
                    {["ACOMPANHAMENTO", "ADICIONAL_COMUM"].includes(opcao.tipo) && (
                      <LimiteRepeticaoEditavel
                        key={`limite-${opcao.max_por_item}`}
                        valor={opcao.max_por_item}
                        rotulo={`Máximo de ${opcao.nome} por item`}
                        aoSalvar={async (max_por_item) => {
                          if (await atualizar("opcoes", opcao, { max_por_item })) avisar(`Limite de ${opcao.nome} atualizado para ${max_por_item}.`);
                        }}
                      />
                    )}
                    </div>
                  </details>
                </Linha>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
