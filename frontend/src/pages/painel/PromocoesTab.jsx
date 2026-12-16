import { useCallback, useEffect, useState } from "react";
import { Gift, Pencil, Plus, X } from "lucide-react";
import { atualizarPromocao, criarPromocao, listarCatalogoAdmin, listarPromocoes } from "../../api/painel.js";
import { reais } from "../../lib/format.js";
import { useToast } from "../../state/Toast.jsx";
import Aviso from "../../components/ui/Aviso.jsx";
import Carregando from "../../components/ui/Carregando.jsx";
import Interruptor from "../../components/ui/Interruptor.jsx";
import { useSessao } from "./Sessao.jsx";

const INICIAL = {
  tipo: "COMBO", titulo: "", descricao: "", imagem_url: "", codigo: "", tamanho_id: "",
  quantidade_combo: 1, preco_promocional: "", desconto_tipo: "PERCENTUAL",
  desconto_valor: "", desconto_maximo: "", pedido_minimo: 0,
  limite_usos: "", max_aplicacoes_pedido: 1, exibir_inicio: true,
  inicio_em: "", fim_em: "", ativo: true,
};

const dinheiro = (valor) => valor === "" || valor == null ? null : Number(String(valor).replace(",", "."));
const dataLocal = (valor) => valor ? new Date(valor).toISOString().slice(0, 16) : "";

async function buscarDados(token) {
  const [resposta, catalogo, produtos] = await Promise.all([
    listarPromocoes(token), listarCatalogoAdmin(token, "tamanhos"), listarCatalogoAdmin(token, "produtos"),
  ]);
  const porId = new Map((produtos.produtos || []).map((produto) => [Number(produto.id), produto]));
  return {
    promocoes: resposta.promocoes || [],
    tamanhos: (catalogo.tamanhos || []).filter((item) => item.ativo && porId.get(Number(item.produto_id))?.ativo).map((item) => ({ ...item, produto_nome: porId.get(Number(item.produto_id))?.nome })),
  };
}

function montarPayload(campos) {
  const comum = {
    tipo: campos.tipo, titulo: campos.titulo, descricao: campos.descricao, imagem_url: campos.imagem_url,
    pedido_minimo: dinheiro(campos.pedido_minimo) || 0,
    limite_usos: campos.limite_usos === "" ? null : Number(campos.limite_usos),
    max_aplicacoes_pedido: Number(campos.max_aplicacoes_pedido),
    exibir_inicio: campos.exibir_inicio, inicio_em: campos.inicio_em || null,
    fim_em: campos.fim_em || null, ativo: campos.ativo,
  };
  return campos.tipo === "COMBO" ? {
    ...comum, tamanho_id: Number(campos.tamanho_id),
    quantidade_combo: Number(campos.quantidade_combo),
    preco_promocional: dinheiro(campos.preco_promocional),
  } : {
    ...comum, codigo: campos.codigo.trim().toUpperCase(), tamanho_id: Number(campos.tamanho_id),
    desconto_tipo: campos.desconto_tipo,
    desconto_valor: dinheiro(campos.desconto_valor),
    desconto_maximo: campos.desconto_tipo === "PERCENTUAL" ? dinheiro(campos.desconto_maximo) : null,
  };
}

function Campo({ rotulo, children }) {
  return <label className="grid gap-1 text-sm font-bold text-acai-900"><span>{rotulo}</span>{children}</label>;
}

export default function PromocoesTab() {
  const { token } = useSessao();
  const avisar = useToast();
  const [promocoes, setPromocoes] = useState([]);
  const [tamanhos, setTamanhos] = useState([]);
  const [campos, setCampos] = useState(INICIAL);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    setErro("");
    try {
      const dados = await buscarDados(token);
      setPromocoes(dados.promocoes);
      setTamanhos(dados.tamanhos);
    } catch (falha) { setErro(falha.message); }
    finally { setCarregando(false); }
  }, [token]);

  useEffect(() => {
    let ativo = true;
    buscarDados(token).then((dados) => {
      if (!ativo) return;
      setPromocoes(dados.promocoes); setTamanhos(dados.tamanhos); setCarregando(false);
    }).catch((falha) => { if (ativo) { setErro(falha.message); setCarregando(false); } });
    return () => { ativo = false; };
  }, [token]);
  const alterar = (nome, valor) => setCampos((atual) => ({ ...atual, [nome]: valor }));

  async function criar(evento) {
    evento.preventDefault();
    setSalvando(true); setErro("");
    try {
      if (editandoId) await atualizarPromocao(token, editandoId, montarPayload(campos));
      else await criarPromocao(token, montarPayload(campos));
      setCampos(INICIAL);
      setEditandoId(null);
      await carregar();
      avisar(editandoId ? "Promoção atualizada." : "Promoção criada.");
    } catch (falha) { setErro(falha.message); }
    finally { setSalvando(false); }
  }

  function editar(promocao) {
    setEditandoId(promocao.id);
    setCampos({
      ...INICIAL, ...promocao,
      tamanho_id: promocao.tamanho_id ?? "", codigo: promocao.codigo || "",
      imagem_url: promocao.imagem_url || "", descricao: promocao.descricao || "",
      desconto_maximo: promocao.desconto_maximo ?? "", limite_usos: promocao.limite_usos ?? "",
      inicio_em: dataLocal(promocao.inicio_em), fim_em: dataLocal(promocao.fim_em),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function alternar(promocao, campo) {
    try {
      await atualizarPromocao(token, promocao.id, { [campo]: !promocao[campo] });
      await carregar();
      avisar("Promoção atualizada.");
    } catch (falha) { avisar(falha.message, "erro"); }
  }

  if (carregando) return <Carregando texto="Carregando promoções" />;
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold text-acai-900">Promoções</h1>
        <p className="mt-1 text-sm text-acai-950/65">Combos e cupons não acumulam. O sistema aplica automaticamente o maior desconto válido.</p>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <section className="rounded-2xl border border-acai-800/10 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-acai-900"><Plus size={20} /> {editandoId ? "Editar promoção" : "Nova promoção"}</h2>
          {editandoId && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEditandoId(null); setCampos(INICIAL); }}><X size={16} /> Cancelar</button>}
        </div>
        <form onSubmit={criar} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Campo rotulo="Tipo"><select disabled={!!editandoId} className="campo" value={campos.tipo} onChange={(e) => alterar("tipo", e.target.value)}><option value="COMBO">Combo automático</option><option value="CUPOM">Cupom</option></select></Campo>
          <Campo rotulo="Título"><input required maxLength={100} className="campo" value={campos.titulo} onChange={(e) => alterar("titulo", e.target.value)} /></Campo>
          <Campo rotulo="Descrição"><input maxLength={250} className="campo" value={campos.descricao} onChange={(e) => alterar("descricao", e.target.value)} /></Campo>
          <Campo rotulo="URL da imagem (opcional)"><input type="url" maxLength={500} className="campo" value={campos.imagem_url} onChange={(e) => alterar("imagem_url", e.target.value)} /></Campo>
          <Campo rotulo="Tamanho participante"><select required className="campo" value={campos.tamanho_id} onChange={(e) => alterar("tamanho_id", e.target.value)}><option value="">Selecione</option>{tamanhos.map((t) => <option key={t.id} value={t.id}>{t.produto_nome} · {t.nome} · {reais(t.preco)}</option>)}</select></Campo>
          {campos.tipo === "COMBO" ? <>
            <Campo rotulo="Quantidade"><input required min="1" max="20" type="number" className="campo" value={campos.quantidade_combo} onChange={(e) => alterar("quantidade_combo", e.target.value)} /></Campo>
            <Campo rotulo="Preço do combo"><input required min="0.01" step="0.01" inputMode="decimal" className="campo" value={campos.preco_promocional} onChange={(e) => alterar("preco_promocional", e.target.value)} placeholder="30,00" /></Campo>
          </> : <>
            <Campo rotulo="Código"><input required minLength={3} maxLength={30} className="campo uppercase" value={campos.codigo} onChange={(e) => alterar("codigo", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} /></Campo>
            <Campo rotulo="Tipo do desconto"><select className="campo" value={campos.desconto_tipo} onChange={(e) => alterar("desconto_tipo", e.target.value)}><option value="PERCENTUAL">Percentual</option><option value="VALOR_FIXO">Valor fixo</option></select></Campo>
            <Campo rotulo={campos.desconto_tipo === "PERCENTUAL" ? "Desconto (%)" : "Desconto (R$)"}><input required min="0.01" max={campos.desconto_tipo === "PERCENTUAL" ? 100 : undefined} step="0.01" type="number" className="campo" value={campos.desconto_valor} onChange={(e) => alterar("desconto_valor", e.target.value)} /></Campo>
            {campos.desconto_tipo === "PERCENTUAL" && <Campo rotulo="Teto do desconto (R$, opcional)"><input min="0.01" step="0.01" type="number" className="campo" value={campos.desconto_maximo} onChange={(e) => alterar("desconto_maximo", e.target.value)} /></Campo>}
          </>}
          <Campo rotulo="Pedido mínimo (R$)"><input min="0" step="0.01" type="number" className="campo" value={campos.pedido_minimo} onChange={(e) => alterar("pedido_minimo", e.target.value)} /></Campo>
          <Campo rotulo="Limite total de usos (opcional)"><input min="1" step="1" type="number" className="campo" value={campos.limite_usos} onChange={(e) => alterar("limite_usos", e.target.value)} /></Campo>
          <Campo rotulo="Máximo por pedido"><input min="1" max="20" step="1" type="number" className="campo" value={campos.max_aplicacoes_pedido} onChange={(e) => alterar("max_aplicacoes_pedido", e.target.value)} /></Campo>
          <Campo rotulo="Início (opcional)"><input type="datetime-local" className="campo" value={campos.inicio_em} onChange={(e) => alterar("inicio_em", e.target.value)} /></Campo>
          <Campo rotulo="Fim (opcional)"><input type="datetime-local" className="campo" value={campos.fim_em} onChange={(e) => alterar("fim_em", e.target.value)} /></Campo>
          <label className="flex items-center gap-3 text-sm font-bold"><input type="checkbox" checked={campos.exibir_inicio} onChange={(e) => alterar("exibir_inicio", e.target.checked)} /> Destacar na página inicial</label>
          <button disabled={salvando} className="btn btn-primary sm:col-span-2 lg:col-span-3">{salvando ? "Salvando…" : editandoId ? "Salvar alterações" : "Criar promoção"}</button>
        </form>
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl font-extrabold text-acai-900">Cadastradas</h2>
        {!promocoes.length && <Aviso tipo="info">Nenhuma promoção cadastrada.</Aviso>}
        {promocoes.map((promocao) => (
          <article key={promocao.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-acai-800/10 bg-white p-4 shadow-sm">
            <span className="grid size-10 place-items-center rounded-full bg-acai-50 text-acai-800"><Gift size={19} /></span>
            <div className="min-w-52 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-extrabold text-acai-900">{promocao.titulo}</h3><span className="selo bg-acai-100 text-acai-900">{promocao.tipo === "COMBO" ? "Combo" : `Cupom ${promocao.codigo}`}</span></div>
              <p className="mt-1 text-sm text-acai-950/65">{promocao.tipo === "COMBO" ? `${promocao.quantidade_combo} unidade(s) por ${reais(promocao.preco_promocional)}` : promocao.desconto_tipo === "PERCENTUAL" ? `${Number(promocao.desconto_valor)}% de desconto` : `${reais(promocao.desconto_valor)} de desconto`} · {promocao.usos} uso(s){promocao.limite_usos ? ` de ${promocao.limite_usos}` : ""}</p>
              <p className="mt-1 text-xs font-bold text-acai-800">{promocao.tamanho_id ? (() => { const tamanho = tamanhos.find((item) => Number(item.id) === Number(promocao.tamanho_id)); return tamanho ? `${tamanho.produto_nome} · ${tamanho.nome}` : "Tamanho participante configurado"; })() : "Todos os tamanhos (cupom antigo)"}</p>
              {(promocao.inicio_em || promocao.fim_em) && <p className="mt-1 text-xs text-acai-950/55">{promocao.inicio_em ? `De ${dataLocal(promocao.inicio_em).replace("T", " ")}` : "Sem início"} · {promocao.fim_em ? `até ${dataLocal(promocao.fim_em).replace("T", " ")}` : "sem término"}</p>}
            </div>
            <button type="button" onClick={() => editar(promocao)} className="btn btn-ghost btn-sm"><Pencil size={15} /> Editar</button>
            <div className="flex items-center gap-2 text-sm font-bold">Na home <Interruptor ativo={promocao.exibir_inicio} aoMudar={() => alternar(promocao, "exibir_inicio")} rotulo={`${promocao.titulo}: exibir na página inicial`} /></div>
            <div className="flex items-center gap-2 text-sm font-bold">Ativa <Interruptor ativo={promocao.ativo} aoMudar={() => alternar(promocao, "ativo")} rotulo={`${promocao.titulo}: promoção ativa`} /></div>
          </article>
        ))}
      </section>
    </div>
  );
}
