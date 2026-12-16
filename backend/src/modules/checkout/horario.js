const INICIO_OPERACAO = new Date("2026-10-05T00:00:00-03:00");
const ABERTURA_MINUTOS = 17 * 60 + 30;
const FECHAMENTO_MINUTOS = 23 * 60 + 15;

function statusLoja(data, env = process.env) {
  const momento = data ?? new Date();
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Fortaleza",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(momento);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo)?.value;
  const hora = Number(valor("hour"));
  const minuto = Number(valor("minute"));
  const minutosDoDia = hora * 60 + minuto;
  const abertoReal = minutosDoDia >= ABERTURA_MINUTOS && minutosDoDia < FECHAMENTO_MINUTOS;
  const homologacaoAberta = momento < INICIO_OPERACAO;
  // A sobreposição existe apenas para desenvolvimento local. Produção sempre
  // respeita o calendário comercial depois do corte de homologação.
  const aberturaLocalForcada = env.NODE_ENV !== "production" && env.FORCAR_LOJA_ABERTA_TESTES === "true";
  const aberto = homologacaoAberta || aberturaLocalForcada || abertoReal;
  return {
    aberto,
    mensagem: aberto ? "Aberto agora" : "Que pena, no momento não estamos atendendo.",
    horario: "17:30 às 23:15, todos os dias",
  };
}
module.exports = { statusLoja };
