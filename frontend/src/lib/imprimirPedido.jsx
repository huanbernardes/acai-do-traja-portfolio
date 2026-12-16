import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import ComandaImpressao from "../components/painel/ComandaImpressao.jsx";

let fila = Promise.resolve();

/** Serializa também as impressões manuais; cada documento contém só uma comanda. */
export function imprimirPedido(detalhe) {
  const trabalho = fila.catch(() => {}).then(() => imprimirIsolado(detalhe));
  fila = trabalho;
  return trabalho;
}

async function imprimirIsolado(detalhe) {
  const frame = document.createElement("iframe");
  frame.title = "Impressão da comanda";
  frame.style.cssText = "position:fixed;width:1px;height:1px;left:-10000px;border:0";
  document.body.append(frame);
  let root;
  try {
    const doc = frame.contentDocument;
    const base = doc.createElement("base");
    base.href = document.baseURI;
    doc.head.append(base);
    const estilos = [...document.querySelectorAll('link[rel="stylesheet"], style')].map((estilo) => {
      const copia = estilo.cloneNode(true);
      const carregou = copia.tagName === "LINK" ? new Promise((resolve, reject) => {
        copia.onload = resolve;
        copia.onerror = () => reject(new Error("Não foi possível carregar o formato da comanda."));
      }) : Promise.resolve();
      doc.head.append(copia);
      return carregou;
    });
    const host = doc.createElement("div");
    doc.body.append(host);
    root = createRoot(host);
    flushSync(() => root.render(<ComandaImpressao detalhe={detalhe} status={detalhe.pedido.status} destino={doc.body} />));
    await Promise.race([
      Promise.all([...estilos, ...[...doc.images].map((img) => img.decode().catch(() => {}))]),
      new Promise((_, reject) => setTimeout(() => reject(new Error("O formato da comanda demorou para carregar. Tente novamente.")), 15000)),
    ]);
    await new Promise((resolve, reject) => {
      const janela = frame.contentWindow;
      const limite = setTimeout(() => reject(new Error("Impressão sem resposta. Confira a impressora antes de tentar novamente.")), 60000);
      janela.addEventListener("afterprint", () => { clearTimeout(limite); resolve(); }, { once: true });
      try { janela.focus(); janela.print(); }
      catch (erro) { clearTimeout(limite); reject(erro); }
    });
  } finally {
    root?.unmount();
    frame.remove();
  }
}
