import { ArrowLeft, Clock3, Receipt } from "lucide-react";
import { dataCurta, reais, tempoRelativo } from "../lib/format.js";
import { listarPedidosRecentes } from "../lib/ultimoPedido.js";
import { useTitulo } from "../lib/useTitulo.js";
import { Link } from "../router/Router.jsx";
import EstadoVazio from "../components/ui/EstadoVazio.jsx";

export default function MeusPedidos() {
  useTitulo("Meus pedidos");
  const pedidos = listarPedidosRecentes();

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 pb-16">
      <Link para="/pedir" className="inline-flex items-center gap-1.5 text-sm font-extrabold text-acai-800 hover:underline">
        <ArrowLeft size={16} aria-hidden="true" /> Voltar ao cardápio
      </Link>
      <h1 className="mt-4 text-4xl font-extrabold text-acai-900">Meus pedidos</h1>
      <p className="mt-2 text-acai-950/65">Pedidos feitos neste navegador. Eles não acompanham você em outro aparelho.</p>

      {!pedidos.length ? (
        <EstadoVazio icone={Receipt} titulo="Nenhum pedido salvo" texto="Seus pedidos recentes aparecerão aqui.">
          <Link para="/pedir" className="btn btn-primary">Ver cardápio</Link>
        </EstadoVazio>
      ) : (
        <ul className="mt-6 grid gap-3">
          {pedidos.map((pedido) => (
            <li key={pedido.codigo || pedido.numero} className="rounded-2xl border border-acai-800/12 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-display text-xl font-extrabold text-acai-900">{pedido.numero}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-acai-950/60">
                    <Clock3 size={14} aria-hidden="true" />
                    {pedido.criadoEm ? `${tempoRelativo(pedido.criadoEm)} · ${dataCurta(pedido.criadoEm)}` : "Pedido recente"}
                  </p>
                </div>
                <strong className="text-lg tabular-nums text-acai-900">{reais(pedido.total)}</strong>
              </div>
              <p className="mt-3 text-sm text-acai-950/70">{pedido.itens.length} {pedido.itens.length === 1 ? "item" : "itens"}</p>
              {pedido.codigo && <Link para={`/pedido/${pedido.codigo}`} className="btn btn-ghost btn-sm mt-3 w-full"><Receipt size={16} aria-hidden="true" /> Acompanhar pedido</Link>}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
