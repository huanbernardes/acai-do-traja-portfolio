import { useCallback, useState } from "react";
import { buscarPedido } from "../api/painel.js";
import { imprimirPedido } from "./imprimirPedido.jsx";
import { ativarImpressao, CHAVE_IMPRESSAO, lerImpressao, pedidosParaImprimir, registrarEnvio } from "./impressaoAutomatica.js";

export function useImpressaoAutomatica(token, avisar) {
  const [ativo, setAtivo] = useState(() => {
    try { return lerImpressao(localStorage).ativo; } catch { return false; }
  });
  const [erroImpressao, setErro] = useState("");

  const alternarImpressao = useCallback((pedidos) => {
    try {
      if (!navigator.locks) throw new Error("Use o Chrome atualizado em HTTPS para ativar a impressão automática.");
      const atual = lerImpressao(localStorage);
      const novo = atual.ativo ? { ...atual, ativo: false } : ativarImpressao(pedidos, atual);
      localStorage.setItem(CHAVE_IMPRESSAO, JSON.stringify(novo));
      setAtivo(novo.ativo);
      setErro("");
      avisar(novo.ativo ? "Impressão automática ativada neste computador para os próximos pedidos." : "Impressão automática desativada.");
    } catch (erro) { setErro(erro.message); }
  }, [avisar]);

  const processarImpressao = useCallback(async (pedidos) => {
    try {
      const estado = lerImpressao(localStorage);
      setAtivo(estado.ativo);
      if (!estado.ativo) return;
      if (!navigator.locks) throw new Error("Impressão automática precisa de Chrome atualizado em HTTPS.");
      await navigator.locks.request("traja-imprimir-pedidos", { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        for (const pedido of pedidosParaImprimir(pedidos, lerImpressao(localStorage))) {
          if (!lerImpressao(localStorage).ativo) break;
          const detalhe = await buscarPedido(token, pedido.id);
          if (detalhe.pedido.status === "CANCELADO") continue;
          // Registra a tentativa antes do envio: timeout/reload nunca deve imprimir duas vezes sozinho.
          localStorage.setItem(CHAVE_IMPRESSAO, JSON.stringify(registrarEnvio(lerImpressao(localStorage), pedido.id)));
          try { await imprimirPedido(detalhe); }
          catch (erro) { throw new Error(`Pedido ${pedido.numero || pedido.id}: ${erro.message} Use “Imprimir pedido” nos detalhes para reenviar.`); }
        }
      });
    } catch (erro) {
      try { localStorage.setItem(CHAVE_IMPRESSAO, JSON.stringify({ ...lerImpressao(localStorage), ativo: false })); } catch { /* Armazenamento indisponível. */ }
      setAtivo(false);
      setErro(erro.message);
    }
  }, [token]);

  return { impressaoAtiva: ativo, erroImpressao, alternarImpressao, processarImpressao };
}
