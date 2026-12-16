import { useCallback, useMemo, useRef, useState } from "react";
import { Inbox, Printer, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { buscarResumoHoje, listarPedidos, mudarStatusPedido } from "../../api/painel.js";
import { ehHoje, horaCurta, reais } from "../../lib/format.js";
import { nomeItemPedido } from "../../lib/montagem.js";
import { useTitulo } from "../../lib/useTitulo.js";
import { useImpressaoAutomatica } from "../../lib/useImpressaoAutomatica.js";
import { usePolling } from "../../lib/usePolling.js";
import { useToast } from "../../state/Toast.jsx";
import { desabilitarSomPedidos, habilitarSomPedidos, somPedidosHabilitado, tocarAvisoPedido } from "../../lib/somPedidos.js";
import Aviso from "../../components/ui/Aviso.jsx";
import Carregando from "../../components/ui/Carregando.jsx";
import PedidoCard from "./PedidoCard.jsx";
import PedidoDrawer from "./PedidoDrawer.jsx";
import HistoricoPedidos from "./HistoricoPedidos.jsx";
import { useSessao } from "./Sessao.jsx";
import { COLUNAS_ABERTAS, STATUS, numeroDoPedido } from "./status.js";

const INTERVALO = 20_000;

function Indicador({ rotulo, valor, className = "" }) {
  return (
    <div className={`rounded-2xl border border-acai-800/10 bg-white px-4 py-3 ${className}`}>
      <p className="text-xs font-bold text-acai-950/60">{rotulo}</p>
      <p className="mt-0.5 font-display text-2xl font-extrabold text-acai-900 tabular-nums">{valor}</p>
    </div>
  );
}

export default function PedidosTab() {
  const { token } = useSessao();
  const avisar = useToast();
  const { impressaoAtiva, erroImpressao, alternarImpressao, processarImpressao } = useImpressaoAutomatica(token, avisar);

  const [pedidos, setPedidos] = useState([]);
  const [resumo, setResumo] = useState({ total: 0, faturamento: 0 });
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [atualizadoEm, setAtualizadoEm] = useState(null);
  const [novos, setNovos] = useState(() => new Set());
  const [aberto, setAberto] = useState(null);
  const [filtroEscolhido, setFiltroEscolhido] = useState(null);
  const conhecidos = useRef(null);
  const [somAtivo, setSomAtivo] = useState(() => somPedidosHabilitado());

  const carregar = useCallback(async () => {
    try {
      // Resumo indisponível não pode interromper o recebimento nem a impressão.
      void buscarResumoHoje(token).then(({ resumo: resumoHoje }) => setResumo(resumoHoje)).catch(() => {});
      const { pedidos: lista } = await listarPedidos(token);
      const recebidos = lista || [];
      // Depois da primeira carga, pedido que aparece como RECEBIDO é pedido novo.
      if (conhecidos.current) {
        const chegou = recebidos.filter((p) => !conhecidos.current.has(p.id) && p.status === "RECEBIDO");
        if (chegou.length) {
          setNovos((atual) => new Set([...atual, ...chegou.map((p) => p.id)]));
          tocarAvisoPedido();
        }
      }
      conhecidos.current = new Set(recebidos.map((p) => p.id));
      setPedidos(recebidos);
      setErro("");
      setAtualizadoEm(new Date());
      void processarImpressao(recebidos);
    } catch (falha) {
      if (falha.status !== 401) setErro(falha.message);
    } finally {
      setCarregando(false);
    }
  }, [token, processarImpressao]);

  usePolling(carregar, impressaoAtiva ? 5_000 : INTERVALO, true, impressaoAtiva);

  const { colunas, finalizados } = useMemo(() => {
    const abertos = pedidos.filter((p) => COLUNAS_ABERTAS.includes(p.status));
    const doDia = pedidos.filter((p) => ehHoje(p.criado_em));
    return {
      // Fila da cozinha: o mais antigo primeiro.
      colunas: COLUNAS_ABERTAS.map((status) => ({
        status,
        itens: abertos.filter((p) => p.status === status).sort((a, b) => new Date(a.criado_em) - new Date(b.criado_em)),
      })),
      finalizados: doDia.filter((p) => !COLUNAS_ABERTAS.includes(p.status)),
    };
  }, [pedidos]);

  const totalNovos = colunas[0].itens.length;
  useTitulo(totalNovos > 0 ? `(${totalNovos}) Novos pedidos` : "Pedidos");

  async function alternarSom() {
    if (somAtivo) {
      desabilitarSomPedidos();
      setSomAtivo(false);
      return;
    }
    try {
      await habilitarSomPedidos();
      setSomAtivo(true);
    } catch (falha) {
      avisar(falha.message, "erro");
    }
  }

  const aplicarStatus = useCallback((id, status) => {
    setPedidos((lista) => lista.map((p) => (p.id === id ? { ...p, status } : p)));
    setNovos((atual) => {
      if (!atual.has(id)) return atual;
      const proximo = new Set(atual);
      proximo.delete(id);
      return proximo;
    });
  }, []);

  async function avancar(pedido, proximoStatus) {
    try {
      const resposta = await mudarStatusPedido(token, pedido.id, proximoStatus);
      aplicarStatus(pedido.id, resposta.pedido.status);
      carregar();
    } catch (falha) {
      avisar(falha.message, "erro");
      carregar();
    }
  }

  function abrir(pedido) {
    setAberto(pedido);
    setNovos((atual) => {
      if (!atual.has(pedido.id)) return atual;
      const proximo = new Set(atual);
      proximo.delete(pedido.id);
      return proximo;
    });
  }

  if (carregando) return <Carregando texto="Carregando pedidos" />;

  // No celular, abre na primeira fila que tem pedido, em vez de numa coluna vazia.
  const filtro = filtroEscolhido ?? (colunas.find((c) => c.itens.length > 0)?.status || "RECEBIDO");

  const abas = [
    ...colunas.map((c) => ({ id: c.status, rotulo: STATUS[c.status].coluna, total: c.itens.length })),
    { id: "FINALIZADOS", rotulo: "Finalizados", total: finalizados.length },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Indicador rotulo="Pedidos hoje" valor={resumo.total} />
        <Indicador rotulo="Em aberto" valor={colunas.reduce((soma, c) => soma + c.itens.length, 0)} />
        <Indicador rotulo="Faturamento entregue hoje" valor={reais(resumo.faturamento)} className="col-span-2 sm:col-span-1" />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-acai-950/60">
          {atualizadoEm ? `Atualizado às ${horaCurta(atualizadoEm)}. Atualiza sozinho a cada ${impressaoAtiva ? 5 : 20} segundos.` : ""}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={alternarSom} aria-pressed={somAtivo} className="btn btn-ghost btn-sm">
            {somAtivo ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
            {somAtivo ? "Som ligado" : "Ativar som"}
          </button>
          <button type="button" onClick={carregar} className="btn btn-ghost btn-sm">
            <RefreshCw size={15} aria-hidden="true" /> Atualizar agora
          </button>
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-acai-800/10 bg-white p-4">
        <button type="button" onClick={() => alternarImpressao(pedidos)} disabled={!impressaoAtiva && (carregando || !atualizadoEm || Boolean(erro))} aria-pressed={impressaoAtiva} className="btn btn-ghost btn-sm">
          <Printer size={16} aria-hidden="true" /> {impressaoAtiva ? "Impressão automática ligada" : "Ativar impressão automática"}
        </button>
        <p className="mt-2 text-sm text-acai-950/65">Ative no computador conectado à impressora. Mantenha o painel aberto. O painel procura pedidos novos a cada 5 segundos e envia à impressão, inclusive com Pix pendente.</p>
        <p className="mt-1 text-xs text-acai-950/60">Para imprimir sem confirmação, abra o Chrome pelo atalho de impressão da loja. O navegador não confirma a saída no papel; confira a impressora. Use apenas um computador para impressão automática.</p>
        {erroImpressao && <Aviso tipo="erro" className="mt-2">Impressão automática pausada. {erroImpressao}</Aviso>}
      </div>

      {erro && (
        <Aviso tipo="erro" className="mt-4">
          Não foi possível atualizar os pedidos. {erro}
        </Aviso>
      )}

      <div role="group" aria-label="Filtrar pedidos" className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {abas.map((aba) => (
          <button
            key={aba.id}
            type="button"
            aria-pressed={filtro === aba.id}
            onClick={() => setFiltroEscolhido(aba.id)}
            className="chip shrink-0"
          >
            {aba.rotulo}
            <span className="tabular-nums opacity-70">{aba.total}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-5 lg:grid-cols-4">
        {colunas.map((coluna) => (
          <section
            key={coluna.status}
            aria-label={STATUS[coluna.status].coluna}
            className={filtro === coluna.status ? "block" : "hidden lg:block"}
          >
            <h2 className="mb-3 hidden items-center justify-between text-lg font-extrabold text-acai-900 lg:flex">
              {STATUS[coluna.status].coluna}
              <span className={`selo ${STATUS[coluna.status].classe} tabular-nums`}>{coluna.itens.length}</span>
            </h2>
            <div className="grid gap-4">
              {coluna.itens.map((pedido) => (
                <PedidoCard key={pedido.id} pedido={pedido} novo={novos.has(pedido.id)} onAbrir={abrir} onAvancar={avancar} />
              ))}
              {coluna.itens.length === 0 && (
                <p className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-acai-800/20 px-4 py-8 text-sm text-acai-950/55">
                  <Inbox size={18} aria-hidden="true" /> Nenhum pedido aqui
                </p>
              )}
            </div>
          </section>
        ))}
      </div>

      <section
        aria-label="Finalizados hoje"
        className={`mt-8 ${filtro === "FINALIZADOS" ? "block" : "hidden lg:block"}`}
      >
        <h2 className="mb-3 hidden text-lg font-extrabold text-acai-900 lg:block">Finalizados hoje</h2>
        {finalizados.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-acai-800/20 px-4 py-8 text-center text-sm text-acai-950/55">
            Nenhum pedido finalizado hoje.
          </p>
        ) : (
          <ul className="divide-y divide-acai-800/10 overflow-hidden rounded-2xl border border-acai-800/10 bg-white">
            {finalizados.map((pedido) => (
              <li key={pedido.id}>
                <button type="button" onClick={() => abrir(pedido)} className="w-full px-4 py-3 text-left hover:bg-acai-50">
                  <span className="flex items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-extrabold text-acai-900">{numeroDoPedido(pedido)}</span>
                      <span className="block truncate text-sm font-bold text-acai-950/65">{pedido.cliente_nome || "Cliente não informado"}</span>
                    </span>
                    <span className={`selo ${STATUS[pedido.status].classe}`}>{STATUS[pedido.status].rotulo}</span>
                    <b className="shrink-0 tabular-nums text-acai-900">{reais(pedido.valor_total)}</b>
                  </span>
                  {pedido.itens_resumo?.length > 0 && (
                    <span className="mt-2 grid gap-1 border-t border-dashed border-acai-800/15 pt-2 text-sm">
                      {pedido.itens_resumo.map((item, indice) => (
                        <span key={`${item.produto_nome}-${item.tamanho_nome}-${indice}`} className="flex justify-between gap-3 text-acai-950/70">
                          <span className="truncate">{item.quantidade} × {nomeItemPedido(item)}</span>
                          <span className="shrink-0 font-bold tabular-nums">{reais(item.valor)}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <HistoricoPedidos onAbrir={abrir} />

      {aberto && (
        <PedidoDrawer
          pedido={aberto}
          onFechar={() => setAberto(null)}
          onMudou={(atualizado) => {
            aplicarStatus(atualizado.id, atualizado.status);
            carregar();
          }}
        />
      )}
    </div>
  );
}
