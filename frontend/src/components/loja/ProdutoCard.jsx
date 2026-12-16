import { Image, Plus } from "lucide-react";
import { descricaoItemVitrine, nomeItemVitrine } from "../../lib/montagem.js";
import { reais } from "../../lib/format.js";

/** Um cartão por tamanho/sabor: o cliente vê exatamente o que escolhe e quanto custa. */
export default function ProdutoCard({ produto, tamanho, onMontar, id, indice = 0 }) {
  const nome = nomeItemVitrine(produto, tamanho);
  const imagem = tamanho.imagem_url || (produto.tamanhos.length === 1 ? produto.imagem_url : null);
  const esgotado = !produto.ativo || !tamanho.ativo;
  return (
    <article id={id} className={`produto-card group scroll-mt-24 overflow-hidden rounded-2xl border border-acai-800/10 bg-white shadow-sm ${esgotado ? "" : "produto-card--disponivel"}`} style={{ "--produto-index": indice }}>
      <button
        type="button"
        onClick={() => onMontar(produto, tamanho)}
        disabled={esgotado}
        className="flex h-full w-full gap-4 p-4 text-left enabled:cursor-pointer disabled:cursor-not-allowed focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pitanga-500"
      >
        <span className={`flex min-w-0 flex-1 flex-col ${esgotado ? "opacity-45" : ""}`}>
          <span className="font-display text-lg font-extrabold text-acai-900">{nome}</span>
          <span className="mt-1 line-clamp-3 text-sm leading-relaxed text-acai-950/65">{descricaoItemVitrine(produto, tamanho)}</span>
          <span className="mt-auto flex items-center justify-between gap-3 pt-4">
            <b className="text-lg tabular-nums text-pitanga-600">{reais(tamanho.preco)}</b>
            {!esgotado && (
              <span className="produto-card__adicionar grid size-8 place-items-center rounded-full bg-acai-800 text-white transition group-hover:bg-pitanga-600" aria-hidden="true">
                <Plus size={17} />
              </span>
            )}
          </span>
        </span>
        <span className="relative grid aspect-square w-28 shrink-0 place-items-center overflow-hidden rounded-xl bg-acai-50 text-acai-700 sm:w-32">
          {imagem ? (
            <img src={imagem} alt="" className={`produto-card__imagem h-full w-full object-cover ${esgotado ? "opacity-40 grayscale-[.35]" : ""}`} loading="lazy" />
          ) : (
            <span className={`grid justify-items-center gap-1 text-center text-xs font-bold text-acai-700 ${esgotado ? "opacity-40" : ""}`}>
              <Image size={25} aria-hidden="true" />
              Foto em breve
            </span>
          )}
          {esgotado && (
            <span className="absolute top-3 -right-9 z-10 w-32 rotate-45 bg-acai-900 py-1 text-center text-xs font-black tracking-wide text-white shadow-sm">
              Esgotado
            </span>
          )}
        </span>
      </button>
    </article>
  );
}
