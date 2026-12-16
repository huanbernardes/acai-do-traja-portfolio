import { useState } from "react";
import { Pencil, ShoppingBag, Trash2 } from "lucide-react";
import { LOJA } from "../../config/loja.js";
import { reais } from "../../lib/format.js";
import { nomeItemPedido } from "../../lib/montagem.js";
import { precoUnitario, totalItem } from "../../lib/precos.js";
import { useCarrinho } from "../../state/Carrinho.jsx";
import { useLojaStatus } from "../../state/LojaStatus.jsx";
import Aviso from "../ui/Aviso.jsx";
import Quantidade from "../ui/Quantidade.jsx";
import ResumoMontagem from "../ui/ResumoMontagem.jsx";

const nomeDoItem = nomeItemPedido;

/**
 * O pedido em formato de comanda. Editável no cardápio; somente leitura no checkout.
 * `aoFinalizar` e `onEditar` só existem na versão editável.
 */
export default function Comanda({ editavel = true, aoFinalizar, onEditar, vazio, titulo = "Seu pedido", mostrarTotal = true }) {
  const { itens, total, definirQuantidade, remover } = useCarrinho();
  const { status } = useLojaStatus();
  const [remocaoPendente, setRemocaoPendente] = useState(null);
  const fechada = status && !status.aberto;

  const confirmarRemocao = (uid) => {
    remover(uid);
    setRemocaoPendente(null);
  };

  if (!itens.length) {
    return (
      <div className="comanda px-5 py-8 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-creme-200 text-acai-800">
          <ShoppingBag size={22} aria-hidden="true" />
        </span>
        <h2 className="mt-3 text-lg font-extrabold text-acai-900">Seu pedido está vazio</h2>
        <p className="mt-1 text-sm text-acai-950/70">Escolha um item no cardápio para começar.</p>
        {vazio}
      </div>
    );
  }

  return (
    <div className="comanda">
      {titulo && <h2 className="px-5 pt-5 text-lg font-extrabold text-acai-900">{titulo}</h2>}
      <ul>
        {itens.map((item, indice) => (
          <li key={item.uid} className={`px-5 pt-4 ${titulo || indice > 0 ? "tracejado mt-4" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <p className="font-extrabold text-acai-900">{nomeDoItem(item)}</p>
              <p className="font-extrabold tabular-nums">{reais(totalItem(item))}</p>
            </div>
            <ResumoMontagem
              opcoes={item.opcoes}
              modoCreme={item.modo_creme}
              abertoInicialmente
            />
            {item.observacao && <p className="mt-1 text-sm text-acai-950/70 italic">Obs.: {item.observacao}</p>}
            {editavel ? (
              <div className="mt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Quantidade valor={item.quantidade} rotulo={nomeDoItem(item)} onMudar={(q) => definirQuantidade(item.uid, q)} />
                  <div className="flex gap-1">
                    {onEditar && (
                      <button type="button" onClick={() => { setRemocaoPendente(null); onEditar(item); }} className="btn btn-sm gap-1.5 px-2 text-acai-800 hover:bg-acai-100" aria-label={`Editar ${nomeDoItem(item)}`}>
                        <Pencil size={15} aria-hidden="true" /> Editar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRemocaoPendente(item.uid)}
                      className="btn btn-sm px-2 text-acai-950/45 hover:bg-pitanga-50 hover:text-pitanga-700"
                      aria-label={`Remover ${nomeDoItem(item)}`}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {remocaoPendente === item.uid && (
                  <div role="alert" className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-pitanga-50 px-3 py-2 text-sm">
                    <span className="font-bold text-pitanga-800">Remover este item?</span>
                    <span className="flex gap-2">
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRemocaoPendente(null)}>Manter</button>
                      <button type="button" className="btn btn-sm bg-red-700 text-white hover:bg-red-800" onClick={() => confirmarRemocao(item.uid)}>Remover item</button>
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-1 text-sm text-acai-950/70">
                {item.quantidade} × {reais(precoUnitario(item))}
              </p>
            )}
          </li>
        ))}
      </ul>

      {mostrarTotal && (
        <dl className="tracejado mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 px-5 pt-4 text-sm">
          <dt className="text-base font-extrabold text-acai-900">Total</dt>
          <dd className="text-xl font-extrabold tabular-nums text-acai-900">{reais(total)}</dd>
        </dl>
      )}

      {editavel && (
        <div className="space-y-3 px-5 pt-4 pb-5">
          {fechada && <Aviso tipo="info">Estamos fechados agora. Atendemos {LOJA.horarioResumo.toLowerCase()}.</Aviso>}
          <button type="button" onClick={aoFinalizar} disabled={fechada} className="btn btn-cta btn-lg w-full">
            Finalize seu pedido
          </button>
        </div>
      )}
      {!editavel && <div className="pb-5" />}
    </div>
  );
}
