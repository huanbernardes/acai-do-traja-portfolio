export const PRECISAO_ALVO_METROS = 35;
export const PRECISAO_MAXIMA_METROS = 120;
export const TEMPO_CAPTURA_MS = 15000;

function leituraValida(posicao) {
  const { latitude, longitude, accuracy } = posicao?.coords || {};
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
    && Number.isFinite(accuracy) && accuracy >= 0;
}

export function escolherMelhorLeitura(atual, candidata) {
  if (!leituraValida(candidata)) return atual;
  if (!leituraValida(atual)) return candidata;
  return candidata.coords.accuracy < atual.coords.accuracy ? candidata : atual;
}

/**
 * Observa várias leituras porque a primeira costuma vir de Wi-Fi/antena e pode
 * estar muito distante. Encerra ao atingir o alvo ou usa a melhor leitura ao fim.
 */
export function capturarLocalizacaoPrecisa(geolocation, {
  timeoutMs = TEMPO_CAPTURA_MS,
  precisaoAlvo = PRECISAO_ALVO_METROS,
  precisaoMaxima = PRECISAO_MAXIMA_METROS,
} = {}) {
  return new Promise((resolve, reject) => {
    let melhor = null;
    let watcherId = null;
    let encerrado = false;

    const limpar = () => {
      if (watcherId != null) geolocation.clearWatch(watcherId);
      clearTimeout(temporizador);
    };
    const concluir = (erro, posicao) => {
      if (encerrado) return;
      encerrado = true;
      limpar();
      if (erro) reject(erro);
      else resolve({
        latitude: posicao.coords.latitude,
        longitude: posicao.coords.longitude,
        precisao: Math.round(posicao.coords.accuracy),
      });
    };

    const temporizador = setTimeout(() => {
      if (melhor?.coords.accuracy <= precisaoMaxima) concluir(null, melhor);
      else concluir(new Error("Não conseguimos uma localização com precisão suficiente. Ative o GPS, vá para perto de uma janela ou preencha o endereço manualmente."));
    }, timeoutMs);

    watcherId = geolocation.watchPosition(
      (posicao) => {
        melhor = escolherMelhorLeitura(melhor, posicao);
        if (melhor?.coords.accuracy <= precisaoAlvo) concluir(null, melhor);
      },
      (erro) => {
        if (erro?.code === 1) {
          concluir(new Error("A localização foi bloqueada. Autorize o acesso no navegador ou preencha o endereço manualmente."));
        }
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}
