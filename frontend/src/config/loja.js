// Contatos fictícios da edição para portfólio; configure os seus na implantação.
export const LOJA = {
  nome: "Açaí do Traja",
  cidade: "Ambiente de demonstração",
  endereco: ["Rua Exemplo, 100", "Cidade Exemplo · CEP 00000-000"],
  email: "contato@example.com",
  whatsapp: "0000000000000",
  telefoneExibicao: "(00) 00000-0000",
  instagram: "https://example.com",
  fusoHorario: "America/Fortaleza",
  // Mesmo critério do backend (checkout/horario.js): abre todos os dias.
  diasFechados: [],
  horarioResumo: "Todos os dias, das 17h30 às 23h15",
  horarioDia: "17:30 às 23:15",
  // Estimativa do dono, em minutos, contada a partir da hora do pedido. Se mudar, é só aqui.
  previsaoMinutos: { min: 35, max: 45 },
};

export const DIAS_SEMANA = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const SIGLAS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Dia da semana (0 = domingo) no fuso da loja, não no do aparelho. */
export function diaDaSemanaNaLoja(data = new Date()) {
  const sigla = new Intl.DateTimeFormat("en-US", {
    timeZone: LOJA.fusoHorario,
    weekday: "short",
  }).format(data);
  return SIGLAS[sigla] ?? data.getDay();
}

export function linkWhatsapp(mensagem) {
  const texto = mensagem ? `?text=${encodeURIComponent(mensagem)}` : "";
  return `https://wa.me/${LOJA.whatsapp}${texto}`;
}

export function linkMapa() {
  const consulta = encodeURIComponent(`${LOJA.endereco[0]}, ${LOJA.endereco[1]}`);
  return `https://www.google.com/maps/search/?api=1&query=${consulta}`;
}

/** Link do WhatsApp de um cliente a partir do telefone salvo no pedido. */
export function linkWhatsappCliente(telefone) {
  const digitos = String(telefone || "").replace(/\D/g, "");
  if (digitos.length < 10) return null;
  const completo = digitos.length <= 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${completo}`;
}
