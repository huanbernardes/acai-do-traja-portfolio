import { reais } from "../../lib/format.js";

/** Linha de cardápio com pontilhado entre o nome e o preço. */
export default function PrecoLinha({ nome, detalhe, preco }) {
  return (
    <li className="py-2">
      <div className="flex items-baseline gap-2">
        <span className="font-extrabold text-acai-900">{nome}</span>
        <span aria-hidden="true" className="min-w-4 flex-1 translate-y-[-3px] border-b-2 border-dotted border-acai-800/25" />
        <span className="font-extrabold tabular-nums text-pitanga-600">{reais(preco)}</span>
      </div>
      {detalhe && <p className="mt-0.5 text-sm text-acai-950/65">{detalhe}</p>}
    </li>
  );
}
