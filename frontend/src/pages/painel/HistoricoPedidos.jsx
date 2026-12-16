import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { buscarHistoricoPedidos } from "../../api/painel.js";
import { reais } from "../../lib/format.js";
import Aviso from "../../components/ui/Aviso.jsx";
import { useSessao } from "./Sessao.jsx";
import { STATUS, numeroDoPedido } from "./status.js";

function dataLocal(data) {
  const deslocada = new Date(data.getTime() - data.getTimezoneOffset() * 60_000);
  return deslocada.toISOString().slice(0, 10);
}

function filtrosIniciais() {
  const fim = new Date();
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - 29);
  return { busca: "", status: "", inicio: dataLocal(inicio), fim: dataLocal(fim) };
}

export default function HistoricoPedidos({ onAbrir }) {
  const { token } = useSessao();
  const [formulario, setFormulario] = useState(filtrosIniciais);
  const [filtros, setFiltros] = useState(filtrosIniciais);
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState({ pedidos: [], paginacao: { total: 0, limite: 20 } });
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const controle = new AbortController();
    buscarHistoricoPedidos(token, { ...filtros, pagina, limite: 20 }, controle.signal)
      .then((dados) => {
        setResultado(dados);
        setErro("");
      })
      .catch((falha) => {
        if (falha.name !== "AbortError" && falha.status !== 401) setErro(falha.message);
      })
      .finally(() => {
        if (!controle.signal.aborted) setCarregando(false);
      });
    return () => controle.abort();
  }, [token, filtros, pagina]);

  function pesquisar(evento) {
    evento.preventDefault();
    setCarregando(true);
    setPagina(1);
    setFiltros({ ...formulario, busca: formulario.busca.trim() });
  }

  const total = resultado.paginacao?.total || 0;
  const limite = resultado.paginacao?.limite || 20;
  const paginas = Math.max(1, Math.ceil(total / limite));

  return (
    <section className="mt-8" aria-labelledby="titulo-historico">
      <div>
        <h2 id="titulo-historico" className="text-lg font-extrabold text-acai-900">Histórico de pedidos</h2>
        <p className="mt-1 text-sm text-acai-950/60">Pesquise por pedido, cliente, telefone ou operador.</p>
      </div>

      <form onSubmit={pesquisar} className="mt-3 grid gap-3 rounded-2xl border border-acai-800/10 bg-white p-4 md:grid-cols-[minmax(12rem,1fr)_auto_auto_auto_auto] md:items-end">
        <label className="grid gap-1 text-sm font-bold text-acai-900">
          Buscar
          <input
            className="campo"
            value={formulario.busca}
            maxLength={80}
            placeholder="PED-0001, nome, telefone…"
            onChange={(e) => setFormulario((atual) => ({ ...atual, busca: e.target.value }))}
          />
        </label>
        <label className="grid gap-1 text-sm font-bold text-acai-900">
          Status
          <select className="campo" value={formulario.status} onChange={(e) => setFormulario((atual) => ({ ...atual, status: e.target.value }))}>
            <option value="">Todos</option>
            {Object.entries(STATUS).map(([valor, dados]) => <option key={valor} value={valor}>{dados.rotulo}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold text-acai-900">
          De
          <input type="date" className="campo" value={formulario.inicio} onChange={(e) => setFormulario((atual) => ({ ...atual, inicio: e.target.value }))} />
        </label>
        <label className="grid gap-1 text-sm font-bold text-acai-900">
          Até
          <input type="date" className="campo" value={formulario.fim} onChange={(e) => setFormulario((atual) => ({ ...atual, fim: e.target.value }))} />
        </label>
        <button type="submit" className="btn btn-primary"><Search size={17} aria-hidden="true" /> Pesquisar</button>
      </form>

      {erro && <Aviso tipo="erro" className="mt-3">Não foi possível consultar o histórico. {erro}</Aviso>}
      <div className="mt-3 overflow-hidden rounded-2xl border border-acai-800/10 bg-white" aria-busy={carregando}>
        {carregando ? (
          <p className="px-4 py-8 text-center text-sm text-acai-950/60">Consultando histórico…</p>
        ) : resultado.pedidos.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-acai-950/60">Nenhum pedido encontrado neste período.</p>
        ) : (
          <ul className="divide-y divide-acai-800/10">
            {resultado.pedidos.map((pedido) => (
              <li key={pedido.id}>
                <button type="button" onClick={() => onAbrir(pedido)} className="grid w-full gap-1 px-4 py-3 text-left hover:bg-acai-50 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4">
                  <b className="text-acai-900">{numeroDoPedido(pedido)}</b>
                  <span className="min-w-0 truncate text-sm text-acai-950/70">{pedido.cliente_nome}</span>
                  <span className={`selo w-fit ${STATUS[pedido.status]?.classe || "bg-acai-100 text-acai-800"}`}>{STATUS[pedido.status]?.rotulo || pedido.status}</span>
                  <span className="font-bold tabular-nums text-acai-900">{reais(pedido.valor_total)}</span>
                  <span className="text-xs text-acai-950/55 sm:col-start-2">{new Date(pedido.criado_em).toLocaleString("pt-BR")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 text-sm text-acai-950/65">
        <span>{total} pedido(s) encontrado(s)</span>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-ghost btn-sm" disabled={pagina <= 1 || carregando} onClick={() => { setCarregando(true); setPagina((atual) => atual - 1); }}>Anterior</button>
          <span className="tabular-nums">{pagina} de {paginas}</span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={pagina >= paginas || carregando} onClick={() => { setCarregando(true); setPagina((atual) => atual + 1); }}>Próxima</button>
        </div>
      </div>
    </section>
  );
}
