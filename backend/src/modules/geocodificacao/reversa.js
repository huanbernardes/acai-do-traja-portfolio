const ESTADOS = {
  Acre: "AC", Alagoas: "AL", Amapá: "AP", Amazonas: "AM", Bahia: "BA", Ceará: "CE",
  "Distrito Federal": "DF", "Espírito Santo": "ES", Goiás: "GO", Maranhão: "MA",
  "Mato Grosso": "MT", "Mato Grosso do Sul": "MS", "Minas Gerais": "MG", Pará: "PA",
  Paraíba: "PB", Paraná: "PR", Pernambuco: "PE", Piauí: "PI", "Rio de Janeiro": "RJ",
  "Rio Grande do Norte": "RN", "Rio Grande do Sul": "RS", Rondônia: "RO", Roraima: "RR",
  "Santa Catarina": "SC", "São Paulo": "SP", Sergipe: "SE", Tocantins: "TO",
};

function validarCoordenadas(latitudeEntrada, longitudeEntrada) {
  const latitude = Number(latitudeEntrada);
  const longitude = Number(longitudeEntrada);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

function formatarEndereco(endereco = {}) {
  const logradouro = [endereco.road || endereco.pedestrian || endereco.residential, endereco.house_number]
    .filter(Boolean).join(", ");
  const bairro = endereco.neighbourhood || endereco.suburb || endereco.quarter || endereco.city_district;
  const cidade = endereco.city || endereco.town || endereco.village || endereco.municipality;
  const estado = ESTADOS[endereco.state] || endereco["ISO3166-2-lvl4"]?.replace(/^BR-/, "") || endereco.state;
  return [logradouro, bairro, [cidade, estado].filter(Boolean).join(" - "), endereco.postcode]
    .filter(Boolean).join(", ");
}

async function consultarEndereco(coordenadas, fetchImpl = fetch) {
  const base = process.env.GEOCODING_URL || "https://nominatim.openstreetmap.org/reverse";
  const url = new URL(base);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(coordenadas.latitude));
  url.searchParams.set("lon", String(coordenadas.longitude));
  url.searchParams.set("zoom", "18");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("layer", "address");
  url.searchParams.set("accept-language", "pt-BR");

  const frontend = process.env.FRONTEND_URL || "https://example.com";
  const resposta = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": `AcaiDoTraja/1.0 (${frontend})`,
      Referer: frontend,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!resposta.ok) throw new Error(`Geocodificação indisponível (${resposta.status}).`);
  const dados = await resposta.json();
  const endereco = formatarEndereco(dados.address);
  if (!endereco) throw new Error("O provedor não encontrou um endereço para essa coordenada.");
  return { endereco, fonte: "OpenStreetMap" };
}

module.exports = { validarCoordenadas, formatarEndereco, consultarEndereco };
