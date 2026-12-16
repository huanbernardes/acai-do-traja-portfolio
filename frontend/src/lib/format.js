const formatadorMoeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Aceita número ou string numérica (o Postgres devolve DECIMAL como string). */
export function reais(valor) {
  return formatadorMoeda.format(Number(valor) || 0);
}

export function soDigitos(valor = "") {
  return String(valor).replace(/\D/g, "");
}

export function mascararTelefone(valor) {
  const d = soDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Mantém no campo apenas DDD + número; o +55 é apresentado separadamente. */
export function telefoneNacionalBR(valor) {
  const digitos = soDigitos(valor);
  return mascararTelefone(digitos.startsWith("55") && digitos.length > 11 ? digitos.slice(2) : digitos);
}

export function telefoneComDDI(valor) {
  const nacional = soDigitos(valor).slice(0, 11);
  return nacional ? `+55${nacional}` : "";
}

export function tempoRelativo(iso, agora = Date.now()) {
  const segundos = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 1000));
  if (segundos < 60) return "agora";
  const minutos = Math.floor(segundos / 60);
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  return new Date(iso).toLocaleDateString("pt-BR");
}

export function horaCurta(iso) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function dataCurta(valor) {
  if (!valor) return "";
  const data = /^\d{4}-\d{2}-\d{2}$/.test(valor)
    ? new Date(`${valor}T12:00:00`)
    : new Date(valor);
  return data.toLocaleDateString("pt-BR");
}

export function ehHoje(iso) {
  return new Date(iso).toDateString() === new Date().toDateString();
}

export function pluralizar(quantidade, singular, plural) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}
