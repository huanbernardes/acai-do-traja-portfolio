let contextoAudio = null;
let habilitado = false;

export function somPedidosHabilitado() {
  return habilitado;
}

export async function habilitarSomPedidos() {
  const AudioContextDisponivel = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextDisponivel) throw new Error("Este navegador não oferece suporte a avisos sonoros.");
  contextoAudio ||= new AudioContextDisponivel();
  await contextoAudio.resume();
  if (contextoAudio.state !== "running") throw new Error("Não foi possível ativar o som neste navegador.");
  habilitado = true;
  tocarAvisoPedido();
}

export function desabilitarSomPedidos() {
  habilitado = false;
}

export function tocarAvisoPedido() {
  if (!habilitado || contextoAudio?.state !== "running") return;
  const agora = contextoAudio.currentTime;
  // Dois tons suaves e curtos, sem áudio externo nem volume alto.
  [660, 784].forEach((frequencia, indice) => {
    const inicio = agora + indice * 0.13;
    const oscilador = contextoAudio.createOscillator();
    const volume = contextoAudio.createGain();
    oscilador.type = "sine";
    oscilador.frequency.value = frequencia;
    volume.gain.setValueAtTime(0.0001, inicio);
    volume.gain.exponentialRampToValueAtTime(0.09, inicio + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.16);
    oscilador.connect(volume);
    volume.connect(contextoAudio.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + 0.17);
  });
}
