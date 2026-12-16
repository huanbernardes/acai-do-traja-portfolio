import { DOCUMENTOS_LEGAIS } from "../../config/politicas.js";
import { LOJA, linkWhatsapp } from "../../config/loja.js";
import { Link, useCaminho } from "../../router/Router.jsx";

export function LinksLegais({ novaAba = false }) {
  const caminho = useCaminho();
  const classe = "inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-bold underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-creme-200";
  return (
    <nav aria-label="Informações legais" className="flex flex-wrap justify-center gap-x-3 gap-y-1">
      {Object.entries(DOCUMENTOS_LEGAIS).map(([url, documento]) => novaAba ? (
        <a key={url} href={url} target="_blank" rel="noopener noreferrer" className={classe}>{documento.link}<span className="sr-only"> (abre em nova aba)</span></a>
      ) : (
        <Link key={url} para={url} aria-current={caminho === url ? "page" : undefined} className={classe}>{documento.link}</Link>
      ))}
    </nav>
  );
}

export default function RodapeLegal() {
  const caminho = useCaminho();
  // A página inicial já possui um rodapé com estas mesmas informações.
  if (caminho === "/" || caminho === "/painel") return null;
  return (
    <footer className="border-t border-white/10 bg-acai-950 px-4 pt-5 pb-28 text-acai-100 lg:pb-6">
      <div className="mx-auto max-w-6xl">
        <LinksLegais novaAba={caminho === "/pedir/finalizar"} />
        <p className="mt-3 text-center text-xs leading-relaxed text-acai-300">
          {LOJA.nome} · {LOJA.endereco.join(", ")}<br />
          Atendimento e privacidade: <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={linkWhatsapp()} target="_blank" rel="noopener noreferrer">{LOJA.telefoneExibicao}</a><br />
          <a href={`mailto:${LOJA.email}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{LOJA.email}</a>
        </p>
      </div>
    </footer>
  );
}
