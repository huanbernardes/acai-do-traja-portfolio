import { useEffect, useState } from "react";
import { BarChart3, CalendarDays, CheckCircle2, CircleDollarSign, PackageSearch, RefreshCw, TicketCheck, XCircle } from "lucide-react";
import { buscarDashboard } from "../../api/painel.js";
import { dataCurta, reais } from "../../lib/format.js";
import Aviso from "../../components/ui/Aviso.jsx";
import Carregando from "../../components/ui/Carregando.jsx";
import { useSessao } from "./Sessao.jsx";
import { PAGAMENTOS } from "./status.js";

function hojeLocal() {
  const agora = new Date();
  const deslocamento = agora.getTimezoneOffset() * 60_000;
  return new Date(agora.getTime() - deslocamento).toISOString().slice(0, 10);
}

function inicioDoMes(data) {
  return `${data.slice(0, 8)}01`;
}

function Indicador({ icone: Icone, rotulo, valor, ajuda }) {
  return (
    <article className="rounded-2xl border border-acai-800/10 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-acai-950/60">{rotulo}</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-acai-900 tabular-nums">{valor}</p>
        </div>
        <span className="rounded-xl bg-acai-50 p-2 text-acai-700"><Icone size={20} aria-hidden="true" /></span>
      </div>
      {ajuda && <p className="mt-2 text-xs text-acai-950/55">{ajuda}</p>}
    </article>
  );
}

export default function DashboardTab() {
  const { token } = useSessao();
  const [hoje] = useState(hojeLocal);
  const [filtros, setFiltros] = useState({ inicio: inicioDoMes(hoje), fim: hoje });
  const [periodo, setPeriodo] = useState(filtros);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [atualizacao, setAtualizacao] = useState(0);
  const [produtoSelecionado, setProdutoSelecionado] = useState("");

  useEffect(() => {
    const controle = new AbortController();
    buscarDashboard(token, periodo.inicio, periodo.fim, controle.signal)
      .then((resposta) => {
        setDados(resposta);
        setErro("");
      })
      .catch((falha) => {
        if (falha?.name !== "AbortError") setErro(falha.message);
      })
      .finally(() => {
        if (!controle.signal.aborted) setCarregando(false);
      });
    return () => controle.abort();
  }, [token, periodo, atualizacao]);

  function aplicarPeriodo(evento) {
    evento.preventDefault();
    setCarregando(true);
    if (filtros.inicio === periodo.inicio && filtros.fim === periodo.fim) setAtualizacao((valor) => valor + 1);
    else setPeriodo(filtros);
  }

  const maiorFaturamento = Math.max(0, ...(dados?.por_dia || []).map((dia) => dia.faturamento));
  const produtosVendidos = Array.from(new Map((dados?.itens_vendidos || []).map((item) => {
    const chave = `${item.produto_tipo}::${item.produto_nome}`;
    return [chave, { chave, nome: item.produto_nome }];
  })).values());
  const filtroProdutoAtivo = produtosVendidos.some((produto) => produto.chave === produtoSelecionado) ? produtoSelecionado : "";
  const itensVendidosFiltrados = (dados?.itens_vendidos || []).filter((item) => (
    !filtroProdutoAtivo || `${item.produto_tipo}::${item.produto_nome}` === filtroProdutoAtivo
  ));
  const totalItensVendidos = itensVendidosFiltrados.reduce((total, item) => total + item.quantidade, 0);
  const maiorQuantidade = Math.max(0, ...itensVendidosFiltrados.map((item) => item.quantidade));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-acai-900">Visão de vendas</h1>
          <p className="mt-1 text-sm text-acai-950/60">Acompanhe pedidos e valores realmente entregues.</p>
        </div>
        <form onSubmit={aplicarPeriodo} className="flex flex-wrap items-end gap-2 rounded-2xl border border-acai-800/10 bg-white p-3">
          <label className="grid gap-1 text-xs font-bold text-acai-950/65">
            De
            <input type="date" value={filtros.inicio} max={filtros.fim} onChange={(e) => setFiltros((atual) => ({ ...atual, inicio: e.target.value }))} className="campo py-2" required />
          </label>
          <label className="grid gap-1 text-xs font-bold text-acai-950/65">
            Até
            <input type="date" value={filtros.fim} min={filtros.inicio} max={hoje} onChange={(e) => setFiltros((atual) => ({ ...atual, fim: e.target.value }))} className="campo py-2" required />
          </label>
          <button type="submit" className="btn btn-primary btn-sm"><BarChart3 size={16} aria-hidden="true" /> Aplicar</button>
        </form>
      </div>

      <Aviso tipo="info">
        O faturamento considera pedidos marcados como <strong>Entregue</strong>. Se um pedido for cancelado depois, seu valor deixa de compor as vendas do período.
      </Aviso>

      {erro && <Aviso tipo="erro">Não foi possível carregar o dashboard. {erro}</Aviso>}
      {carregando && !dados && <Carregando texto="Carregando indicadores" />}

      {dados && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Indicador icone={CircleDollarSign} rotulo="Faturamento entregue" valor={reais(dados.resumo.faturamento)} ajuda="Não inclui pedidos abertos ou cancelados." />
            <Indicador icone={CheckCircle2} rotulo="Vendas entregues" valor={dados.resumo.vendas_entregues} />
            <Indicador icone={TicketCheck} rotulo="Ticket médio" valor={reais(dados.resumo.ticket_medio)} />
            <Indicador icone={CalendarDays} rotulo="Pedidos recebidos" valor={dados.resumo.pedidos_criados} ajuda="Pedidos criados dentro do período." />
            <Indicador icone={XCircle} rotulo="Cancelados" valor={dados.resumo.cancelados} />
            <Indicador icone={RefreshCw} rotulo="Ainda em aberto" valor={dados.resumo.em_aberto} ajuda="Recebidos, em preparo, prontos ou em entrega." />
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,0.7fr)]">
            <section className="overflow-hidden rounded-2xl border border-acai-800/10 bg-white shadow-sm">
              <div className="border-b border-acai-800/10 px-4 py-3">
                <h2 className="font-display text-lg font-extrabold text-acai-900">Movimento por dia</h2>
                <p className="text-xs text-acai-950/55">De {dataCurta(dados.periodo.inicio)} a {dataCurta(dados.periodo.fim)}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-acai-50 text-xs text-acai-950/65">
                    <tr><th className="px-4 py-2">Dia</th><th className="px-4 py-2">Pedidos</th><th className="px-4 py-2">Entregues</th><th className="px-4 py-2">Cancelados</th><th className="px-4 py-2 text-right">Faturamento</th></tr>
                  </thead>
                  <tbody className="divide-y divide-acai-800/10">
                    {dados.por_dia.map((dia) => (
                      <tr key={dia.data}>
                        <td className="px-4 py-3 font-bold text-acai-900">{dataCurta(dia.data)}</td>
                        <td className="px-4 py-3 tabular-nums">{dia.pedidos_criados}</td>
                        <td className="px-4 py-3 tabular-nums">{dia.vendas_entregues}</td>
                        <td className="px-4 py-3 tabular-nums">{dia.cancelados}</td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-extrabold tabular-nums text-acai-900">{reais(dia.faturamento)}</span>
                          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-acai-50" aria-hidden="true">
                            <span className="block h-full rounded-full bg-acai-600" style={{ width: `${maiorFaturamento ? (dia.faturamento / maiorFaturamento) * 100 : 0}%` }} />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-acai-800/10 bg-white p-4 shadow-sm">
              <h2 className="font-display text-lg font-extrabold text-acai-900">Por pagamento</h2>
              {dados.formas_pagamento.length ? (
                <ul className="mt-3 divide-y divide-acai-800/10">
                  {dados.formas_pagamento.map((forma) => (
                    <li key={forma.forma_pagamento} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                      <span><b className="block text-acai-900">{PAGAMENTOS[forma.forma_pagamento] || forma.forma_pagamento}</b><small className="text-acai-950/55">{forma.vendas} entrega(s)</small></span>
                      <b className="tabular-nums text-acai-900">{reais(forma.faturamento)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3 text-sm text-acai-950/55">Nenhuma venda entregue no período.</p>}
            </section>
          </div>

          <section className="overflow-hidden rounded-2xl border border-acai-800/10 bg-white shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-acai-800/10 px-4 py-4">
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-acai-50 p-2 text-acai-700"><PackageSearch size={20} aria-hidden="true" /></span>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-acai-900">Produtos vendidos por tamanho</h2>
                  <p className="text-xs text-acai-950/55">Somente itens de pedidos entregues no período selecionado.</p>
                </div>
              </div>
              <label className="grid min-w-[220px] gap-1 text-xs font-bold text-acai-950/65">
                Produto
                <select value={filtroProdutoAtivo} onChange={(evento) => setProdutoSelecionado(evento.target.value)} className="campo py-2">
                  <option value="">Todos os produtos</option>
                  {produtosVendidos.map((produto) => <option key={produto.chave} value={produto.chave}>{produto.nome}</option>)}
                </select>
              </label>
            </div>

            {itensVendidosFiltrados.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-acai-50 text-xs text-acai-950/65">
                    <tr><th className="px-4 py-2">Produto</th><th className="px-4 py-2">Tamanho</th><th className="px-4 py-2 text-right">Unidades vendidas</th></tr>
                  </thead>
                  <tbody className="divide-y divide-acai-800/10">
                    {itensVendidosFiltrados.map((item) => (
                      <tr key={`${item.produto_tipo}-${item.produto_nome}-${item.tamanho_nome}`}>
                        <td className="px-4 py-3 font-bold text-acai-900">{item.produto_nome}</td>
                        <td className="px-4 py-3">{item.tamanho_nome}</td>
                        <td className="px-4 py-3 text-right">
                          <b className="tabular-nums text-acai-900">{item.quantidade}</b>
                          <span className="ml-auto mt-1 block h-1.5 max-w-40 overflow-hidden rounded-full bg-acai-50" aria-hidden="true">
                            <span className="block h-full rounded-full bg-acai-600" style={{ width: `${maiorQuantidade ? (item.quantidade / maiorQuantidade) * 100 : 0}%` }} />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-acai-800/10 bg-creme-50 font-extrabold text-acai-900">
                    <tr><td colSpan="2" className="px-4 py-3">Total exibido</td><td className="px-4 py-3 text-right tabular-nums">{totalItensVendidos}</td></tr>
                  </tfoot>
                </table>
              </div>
            ) : <p className="px-4 py-6 text-sm text-acai-950/55">Nenhum produto entregue no período.</p>}
          </section>
        </>
      )}
    </div>
  );
}
