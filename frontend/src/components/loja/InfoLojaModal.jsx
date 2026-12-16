import { useState } from "react";
import { Clock, CreditCard, MapPin, MessageCircle, Wallet } from "lucide-react";
import { DIAS_SEMANA, LOJA, diaDaSemanaNaLoja, linkMapa, linkWhatsapp } from "../../config/loja.js";
import StatusLoja from "../ui/StatusLoja.jsx";
import Modal from "../ui/Modal.jsx";

const ABAS = [
  { id: "sobre", nome: "Sobre" },
  { id: "horario", nome: "Horários" },
  { id: "pagamento", nome: "Pagamento" },
];

function Bloco({ icone: Icone, titulo, children }) {
  return (
    <section className="rounded-2xl border border-acai-800/10 bg-white p-4">
      <h3 className="mb-2 flex items-center gap-2 text-base font-extrabold text-acai-900">
        {Icone && <Icone size={18} className="text-pitanga-600" aria-hidden="true" />}
        {titulo}
      </h3>
      {children}
    </section>
  );
}

function Etiquetas({ itens }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {itens.map((item) => (
        <li key={item} className="rounded-full bg-acai-50 px-3 py-1.5 text-sm font-semibold text-acai-900">
          {item}
        </li>
      ))}
    </ul>
  );
}

export default function InfoLojaModal({ onFechar }) {
  const [aba, setAba] = useState("sobre");
  const hoje = diaDaSemanaNaLoja();

  return (
    <Modal titulo="Informações da loja" subtitulo={LOJA.nome} onFechar={onFechar}>
      <div role="tablist" aria-label="Seções" className="mb-4 flex rounded-xl bg-acai-100 p-1">
        {ABAS.map(({ id, nome }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={aba === id}
            onClick={() => setAba(id)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-extrabold transition-colors ${
              aba === id ? "bg-white text-acai-900 shadow-sm" : "text-acai-800/70 hover:text-acai-900"
            }`}
          >
            {nome}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="grid gap-3">
        {aba === "sobre" && (
          <>
            <Bloco icone={MapPin} titulo="Onde fica">
              <p className="text-sm leading-relaxed text-acai-950/75">
                {LOJA.endereco[0]}
                <br />
                {LOJA.endereco[1]}
              </p>
              <a
                href={linkMapa()}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-sm font-extrabold text-pitanga-600 underline underline-offset-2"
              >
                Ver no mapa
              </a>
            </Bloco>
            <Bloco titulo="Entrega">
              <div className="flex justify-between gap-3 border-b border-acai-800/10 py-2 text-sm">
                <span className="font-bold">Delivery</span>
                <span className="text-acai-950/70">Levamos até você</span>
              </div>
              <div className="flex justify-between gap-3 py-2 text-sm">
                <span className="font-bold">Retirada</span>
                <span className="text-acai-950/70">Busque no balcão</span>
              </div>
            </Bloco>
            <a
              href={linkWhatsapp()}
              target="_blank"
              rel="noreferrer"
              className="btn bg-[#1f9e4d] text-white hover:bg-[#188040]"
            >
              <MessageCircle size={20} aria-hidden="true" /> Chamar no WhatsApp
            </a>
          </>
        )}

        {aba === "horario" && (
          <Bloco icone={Clock} titulo="Horários">
            <div className="mb-2">
              <StatusLoja />
            </div>
            <ul>
              {DIAS_SEMANA.map((dia, indice) => (
                <li
                  key={dia}
                  className={`flex items-center justify-between border-b border-acai-800/10 px-2 py-2.5 text-sm last:border-0 ${
                    indice === hoje ? "rounded-lg bg-acai-50 font-extrabold" : ""
                  }`}
                >
                  <span>
                    {dia}
                    {indice === hoje && (
                      <span className="ml-2 rounded bg-pitanga-100 px-1.5 py-0.5 text-[0.65rem] font-extrabold text-pitanga-700">
                        HOJE
                      </span>
                    )}
                  </span>
                  <b className={LOJA.diasFechados.includes(indice) ? "text-acai-950/50" : ""}>
                    {LOJA.diasFechados.includes(indice) ? "Fechado" : LOJA.horarioDia}
                  </b>
                </li>
              ))}
            </ul>
          </Bloco>
        )}

        {aba === "pagamento" && (
          <Bloco icone={Wallet} titulo="Formas de pagamento aceitas">
            <p className="mb-3 text-sm text-acai-950/70">Você escolhe a forma no site, mas o pagamento é feito na entrega ou na retirada. Nenhum valor é cobrado pelo site.</p>
            <h4 className="mt-1 mb-2 flex items-center gap-1.5 text-sm font-extrabold text-acai-950/60">
              <CreditCard size={15} aria-hidden="true" /> Na maquininha
            </h4>
            <Etiquetas itens={["Cartão de crédito", "Cartão de débito"]} />
            <h4 className="mt-4 mb-2 text-sm font-extrabold text-acai-950/60">PIX ou dinheiro</h4>
            <Etiquetas itens={["PIX", "Dinheiro (informe se precisa de troco)"]} />
          </Bloco>
        )}
      </div>
    </Modal>
  );
}
