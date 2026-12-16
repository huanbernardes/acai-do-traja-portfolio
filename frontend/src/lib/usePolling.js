import { useEffect, useRef } from "react";

/**
 * Chama `funcao` agora e a cada `intervalo` ms, só com a aba visível.
 * Ao voltar para a aba, atualiza na hora.
 */
export function usePolling(funcao, intervalo, ativo = true, emSegundoPlano = false) {
  const ultima = useRef(funcao);
  useEffect(() => {
    ultima.current = funcao;
  });

  useEffect(() => {
    if (!ativo) return undefined;
    const rodar = () => {
      if (emSegundoPlano || document.visibilityState === "visible") ultima.current();
    };
    rodar();
    const relogio = window.setInterval(rodar, intervalo);
    document.addEventListener("visibilitychange", rodar);
    return () => {
      window.clearInterval(relogio);
      document.removeEventListener("visibilitychange", rodar);
    };
  }, [intervalo, ativo, emSegundoPlano]);
}
