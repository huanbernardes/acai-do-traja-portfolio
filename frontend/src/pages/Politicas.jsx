import { ArrowLeft, MessageCircle, ShieldCheck } from "lucide-react";
import { LOJA, linkWhatsapp } from "../config/loja.js";
import { ATUALIZACAO_POLITICAS, DOCUMENTOS_LEGAIS } from "../config/politicas.js";
import { useTitulo } from "../lib/useTitulo.js";
import { Link } from "../router/Router.jsx";
import Logo from "../components/ui/Logo.jsx";

export default function Politicas({ caminho }) {
  const documento = DOCUMENTOS_LEGAIS[caminho];
  useTitulo(documento.titulo);
  return (
    <div>
      <header className="border-b border-acai-800/10 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <Link para="/" className="flex items-center gap-3 font-display font-extrabold text-acai-900" aria-label={`${LOJA.nome}, página inicial`}>
            <Logo tamanho={40} /> {LOJA.nome}
          </Link>
          <Link para="/pedir" className="btn btn-ghost btn-sm"><ArrowLeft size={16} aria-hidden="true" /> Ir ao cardápio</Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <div className="max-w-3xl">
          <p className="flex items-center gap-2 text-sm font-extrabold text-pitanga-700"><ShieldCheck size={18} aria-hidden="true" /> Transparência com você</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-acai-900 sm:text-4xl">{documento.titulo}</h1>
          <p className="mt-3 text-base leading-relaxed text-acai-950/75">{documento.resumo}</p>
          <p className="mt-3 text-xs text-acai-950/60">Última atualização: <time dateTime="2026-12-02">{ATUALIZACAO_POLITICAS}</time></p>
        </div>
        <nav aria-label="Documentos e políticas" className="my-7 flex flex-wrap gap-2">
          {Object.entries(DOCUMENTOS_LEGAIS).map(([url, item]) => (
            <Link key={url} para={url} aria-current={caminho === url ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-bold ${caminho === url ? "border-acai-800 bg-acai-800 text-white" : "border-acai-800/20 bg-white text-acai-900 hover:bg-acai-100"}`}>{item.link}</Link>
          ))}
        </nav>
        <article className="max-w-3xl rounded-3xl border border-acai-800/10 bg-white px-5 py-6 sm:p-8" aria-label={documento.titulo}>
          {documento.secoes.map((secao, indice) => (
            <section key={secao.titulo} aria-labelledby={`politica-secao-${indice}`} className="border-t border-acai-800/10 pt-6 first:border-0 first:pt-0 [&+section]:mt-6">
              <h2 id={`politica-secao-${indice}`} className="text-lg font-extrabold text-acai-900">{secao.titulo}</h2>
              {secao.paragrafos?.map((paragrafo) => <p key={paragrafo} className="mt-3 text-sm leading-7 text-acai-950/80">{paragrafo}</p>)}
              {secao.itens && <ul className="mt-3 list-disc space-y-3 pl-5 text-sm leading-7 text-acai-950/80">{secao.itens.map((item) => <li key={item}>{item}</li>)}</ul>}
            </section>
          ))}
        </article>
        <aside className="mt-6 max-w-3xl rounded-2xl bg-creme-100 p-5" aria-label="Canal de atendimento">
          <h2 className="font-extrabold text-acai-900">Precisa falar com a loja?</h2>
          <p className="mt-2 text-sm leading-relaxed text-acai-950/75">Atendimento, pedidos e solicitações sobre seus dados: {LOJA.telefoneExibicao}. {LOJA.endereco.join(", ")}.</p>
          <p className="mt-2 text-sm text-acai-900">E-mail: <a href={`mailto:${LOJA.email}`} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">{LOJA.email}</a></p>
          <a href={linkWhatsapp("Olá! Quero falar sobre atendimento ou privacidade no site do Açaí do Traja.")} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mt-4"><MessageCircle size={16} aria-hidden="true" /> Falar pelo WhatsApp</a>
        </aside>
      </main>
    </div>
  );
}
