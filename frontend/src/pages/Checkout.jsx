import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Banknote, Check, ChevronDown, CreditCard, Loader2, LocateFixed, MapPin, QrCode, ShoppingBag, Store, Tag, Truck, X } from "lucide-react";
import { buscarEnderecoPorCoordenadas, enviarPedido, cotarCarrinho } from "../api/loja.js";
import { cotacaoMudou } from "../lib/cotacao.js";
import { lerTentativa, salvarTentativa, removerTentativa, lerConclusao, salvarConclusao } from "../lib/tentativaPedido.js";
import { LOJA } from "../config/loja.js";
import { novoId } from "../lib/id.js";
import { reais, soDigitos, telefoneComDDI, telefoneNacionalBR } from "../lib/format.js";
import { nomeItemPedido } from "../lib/montagem.js";
import { capturarLocalizacaoPrecisa } from "../lib/localizacao.js";
import { quantidadeOpcao } from "../lib/precos.js";
import { useTitulo } from "../lib/useTitulo.js";
import { erroEncerraTentativa, LIMITES_PEDIDO, validarLimitesPedido } from "../lib/validacaoPedido.js";
import { lerUltimoPedido, salvarUltimoPedido } from "../lib/ultimoPedido.js";
import { Link, useNavegar } from "../router/Router.jsx";
import { useCarrinho } from "../state/Carrinho.jsx";
import { useLojaStatus } from "../state/LojaStatus.jsx";
import Comanda from "../components/loja/Comanda.jsx";
import Aviso from "../components/ui/Aviso.jsx";
import Campo from "../components/ui/Campo.jsx";
import EstadoVazio from "../components/ui/EstadoVazio.jsx";
import ResumoMontagem from "../components/ui/ResumoMontagem.jsx";

const PAGAMENTOS = [
  { valor: "PIX", nome: "PIX", icone: QrCode },
  { valor: "DINHEIRO", nome: "Dinheiro", icone: Banknote },
  { valor: "CARTAO_CREDITO", nome: "Crédito", icone: CreditCard },
  { valor: "CARTAO_DEBITO", nome: "Débito", icone: CreditCard },
];

const ENTREGAS = [
  { valor: "DELIVERY", nome: "Delivery", detalhe: "Levamos até você", icone: Truck },
  { valor: "RETIRADA", nome: "Retirada", detalhe: "Busque no balcão", icone: Store },
];
const FORMAS_CARTAO = new Set(["CARTAO_CREDITO", "CARTAO_DEBITO"]);
const TAXA_CARTAO = 1;

const itensParaCotacao = (itens) => itens.map((item) => ({
  tamanho_id: item.tamanho_id,
  quantidade: item.quantidade,
  ...(item.modo_creme ? { modo_creme: item.modo_creme } : {}),
  observacao: item.observacao || undefined,
  opcoes: item.opcoes.map((opcao) => ({ id: opcao.id, quantidade: quantidadeOpcao(opcao) })),
}));

function OpcaoRadio({ nome, valor, marcado, onMudar, icone: Icone, titulo, detalhe }) {
  return (
    <label className={`relative flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3.5 transition-[border-color,background-color,box-shadow,transform] duration-200 ease-out has-focus-visible:outline-3 has-focus-visible:outline-pitanga-500 hover:-translate-y-0.5 hover:border-pitanga-600 ${marcado ? "border-acai-800 bg-acai-50 shadow-[0_5px_16px_rgb(66_16_90_/_0.08)]" : "border-acai-800/15 bg-white"}`}>
      <input type="radio" name={nome} value={valor} checked={marcado} onChange={() => onMudar(valor)} className="sr-only" />
      <Icone size={20} className="shrink-0 text-acai-800" aria-hidden="true" />
      <span>
        <span className="block text-sm font-extrabold text-acai-900">{titulo}</span>
        {detalhe && <span className="block text-xs text-acai-950/65">{detalhe}</span>}
      </span>
      {marcado && (
        <span className="ml-auto grid size-6 shrink-0 place-items-center rounded-full bg-acai-800 text-white" aria-hidden="true">
          <Check size={15} strokeWidth={3} />
        </span>
      )}
    </label>
  );
}

function validar(dados, total, itens) {
  const erros = validarLimitesPedido({
    tipo_entrega: dados.tipo_entrega,
    endereco: dados.endereco,
    itens,
  });
  if (!dados.nome.trim()) erros.nome = "Informe seu nome.";
  if (![10, 11].includes(soDigitos(dados.telefone).length)) erros.telefone = "Informe o telefone com DDD.";
  if (dados.tipo_entrega === "DELIVERY" && !dados.endereco.trim()) {
    erros.endereco = "Informe o endereço de entrega.";
  }
  if (dados.forma_pagamento === "DINHEIRO" && dados.troco_para.trim()) {
    const valor = Number(dados.troco_para.replace(",", "."));
    if (!Number.isFinite(valor) || valor <= total) {
      erros.troco_para = `Informe um valor maior que o total do pedido (${reais(total)}).`;
    }
  }
  return erros;
}

export default function Checkout() {
  useTitulo("Finalizar pedido");
  const navegar = useNavegar();
  const { itens, total, limpar, substituir } = useCarrinho();
  const { status } = useLojaStatus();
  const [recuperacao] = useState(() => {
    try { return { tentativa: lerTentativa() }; }
    catch { return { erro: "Não foi possível recuperar a tentativa anterior. Confira com a loja antes de iniciar outro pedido." }; }
  });
  const [pendente, setPendente] = useState(recuperacao.tentativa || null);

  const [dados, setDados] = useState(() => {
    const anterior = recuperacao.tentativa?.payload || lerUltimoPedido()?.dados;
    return {
      nome: anterior?.nome || "",
      telefone: telefoneNacionalBR(anterior?.telefone || ""),
      endereco: anterior?.endereco || "",
      tipo_entrega: anterior?.tipo_entrega || "DELIVERY",
      forma_pagamento: anterior?.forma_pagamento || "PIX",
      troco_para: anterior?.troco_para != null ? String(anterior.troco_para) : "",
    };
  });
  const [erros, setErros] = useState({});
  const [localizacao, setLocalizacao] = useState(() => {
    const payload = recuperacao.tentativa?.payload;
    return typeof payload?.latitude === "number" && typeof payload?.longitude === "number"
      ? { latitude: payload.latitude, longitude: payload.longitude, precisao: null }
      : null;
  });
  const [capturandoLocalizacao, setCapturandoLocalizacao] = useState(false);
  const [erroLocalizacao, setErroLocalizacao] = useState("");
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [avisoRevisao, setAvisoRevisao] = useState("");
  const [cupomDigitado, setCupomDigitado] = useState("");
  const [cupomAplicado, setCupomAplicado] = useState(() => recuperacao.tentativa?.payload?.cupom || "");
  const [cotacaoPreview, setCotacaoPreview] = useState(() => recuperacao.tentativa?.cotacao || null);
  const [mensagemCupom, setMensagemCupom] = useState("");
  const [cupomAberto, setCupomAberto] = useState(() => Boolean(recuperacao.tentativa?.payload?.cupom));
  const [cotando, setCotando] = useState(false);
  const trava = useRef(false);
  const taxaPagamento = FORMAS_CARTAO.has(dados.forma_pagamento) ? TAXA_CARTAO : 0;
  const totalComPagamento = total + taxaPagamento;
  const totalExibido = Number(cotacaoPreview?.valor_total ?? totalComPagamento);

  useEffect(() => {
    if (!itens.length || pendente) return;
    let ativo = true;
    cotarCarrinho(itensParaCotacao(itens), dados.forma_pagamento, cupomAplicado || null)
      .then((cotacao) => { if (ativo) setCotacaoPreview(cotacao); })
      .catch(() => { if (ativo) setCotacaoPreview(null); });
    return () => { ativo = false; };
  }, [itens, dados.forma_pagamento, cupomAplicado, pendente]);

  const fechada = status && !status.aberto;
  const atualizar = (campo, valor) => {
    setDados((atual) => ({ ...atual, [campo]: valor }));
    setErros((atual) => ({ ...atual, [campo]: undefined }));
  };
  const mudarPagamento = (valor) => {
    setDados((atual) => ({ ...atual, forma_pagamento: valor, troco_para: valor === "DINHEIRO" ? atual.troco_para : "" }));
    setErros((atual) => ({ ...atual, forma_pagamento: undefined, troco_para: undefined }));
  };

  async function aplicarCupom() {
    const codigo = cupomDigitado.trim().toUpperCase();
    setMensagemCupom("");
    if (!codigo) {
      setCupomAplicado("");
      return;
    }
    setCotando(true);
    try {
      const cotacao = await cotarCarrinho(itensParaCotacao(itens), dados.forma_pagamento, codigo);
      setCupomAplicado(codigo);
      setCotacaoPreview(cotacao);
      setMensagemCupom(cotacao.beneficio?.codigo === codigo
        ? `Cupom ${codigo} aplicado.`
        : "Cupom válido, mas outra promoção oferece um desconto maior.");
    } catch (erro) {
      setCupomAplicado("");
      setMensagemCupom(erro.message);
    } finally { setCotando(false); }
  }

  async function capturarLocalizacao() {
    setErroLocalizacao("");
    if (!navigator.geolocation) {
      setErroLocalizacao("Seu navegador não oferece localização. Preencha o endereço normalmente.");
      return;
    }
    setCapturandoLocalizacao(true);
    let leitura = null;
    try {
      leitura = await capturarLocalizacaoPrecisa(navigator.geolocation);
      const resultado = await buscarEnderecoPorCoordenadas(leitura.latitude, leitura.longitude);
      setLocalizacao({ ...leitura, fonte: resultado.fonte });
      atualizar("endereco", resultado.endereco);
    } catch (erro) {
      if (leitura) setLocalizacao(leitura);
      setErroLocalizacao(erro.message || "Não foi possível obter sua localização. Preencha o endereço manualmente.");
    } finally {
      setCapturandoLocalizacao(false);
    }
  }

  if (itens.length === 0 && !enviando && !pendente && !recuperacao.erro) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <EstadoVazio icone={ShoppingBag} titulo="Seu pedido está vazio" texto="Adicione um item no cardápio para finalizar.">
          <Link para="/pedir" className="btn btn-primary">
            Ver cardápio
          </Link>
        </EstadoVazio>
      </div>
    );
  }

  async function enviar(evento) {
    evento.preventDefault();
    if (trava.current) return;
    const formulario = evento.currentTarget;
    trava.current = true;
    try {
      if (!navigator.locks) throw new Error("Seu navegador não permite proteger envios simultâneos. Abra o site em um navegador atualizado para finalizar com segurança.");
      await navigator.locks.request("acai-do-traja.checkout", () => processar(formulario));
    } catch (erro) {
      setErroGeral(erro.message);
    } finally { trava.current = false; }
  }

  async function processar(formulario) {
    let tentativa = lerTentativa();
    const carrinhoId = JSON.stringify(itens.map((item) => item.uid));
    if (!tentativa && lerConclusao()?.carrinhoId === carrinhoId) {
      limpar();
      navegar("/pedir/confirmado", { substituir: true });
      return;
    }
    if (tentativa && tentativa.chave !== pendente?.chave) {
      setPendente(tentativa);
      setDados({ ...tentativa.payload, telefone: telefoneNacionalBR(tentativa.payload.telefone), endereco: tentativa.payload.endereco || "" });
      setLocalizacao(typeof tentativa.payload.latitude === "number" ? {
        latitude: tentativa.payload.latitude,
        longitude: tentativa.payload.longitude,
        precisao: null,
      } : null);
      setErroGeral("Há uma tentativa anterior pendente. Use Retomar confirmação antes de iniciar outro pedido.");
      return;
    }
    const encontrados = tentativa ? {} : validar(dados, totalExibido, itens);
    const { itens: erroItens, ...errosCampos } = encontrados;
    setErros(errosCampos);
    setErroGeral(erroItens || "");
    if (Object.keys(encontrados).length) {
      formulario.querySelector("[aria-invalid=true]")?.focus();
      return;
    }

    const payload = tentativa?.payload || {
      nome: dados.nome.trim(),
      telefone: telefoneComDDI(dados.telefone),
      tipo_entrega: dados.tipo_entrega,
      forma_pagamento: dados.forma_pagamento,
      ...(dados.tipo_entrega === "DELIVERY" ? {
        endereco: dados.endereco.trim(),
        ...(localizacao ? { latitude: localizacao.latitude, longitude: localizacao.longitude } : {}),
      } : {}),
      ...(dados.forma_pagamento === "DINHEIRO" && dados.troco_para.trim()
        ? { troco_para: Number(dados.troco_para.replace(",", ".")) }
        : {}),
      itens: itensParaCotacao(itens),
      ...(cupomAplicado ? { cupom: cupomAplicado } : {}),
    };

    setEnviando(true);
    try {
      // Uma tentativa com resposta perdida reutiliza a cotação enviada: o servidor
      // pode já ter registrado esse pedido e deve devolver o mesmo resultado.
      const cotacao = tentativa?.cotacao || await cotarCarrinho(payload.itens, payload.forma_pagamento, payload.cupom);
      if (!tentativa && cotacaoMudou(itens, cotacao)) {
        substituir(cotacao.itens);
        setAvisoRevisao(`O catálogo foi atualizado. Total anterior: ${reais(total)}. Total atualizado: ${reais(cotacao.valor_total)}. Confira os itens no resumo e confirme novamente. Nenhum pedido foi enviado.`);
        setEnviando(false);
        return;
      }
      if (!tentativa) {
        tentativa = { chave: novoId(), payload: { ...payload, cotacao_hash: cotacao.hash }, cotacao, carrinhoId };
        salvarTentativa(tentativa);
      }
      const resposta = await enviarPedido(tentativa.payload, tentativa.chave);
      salvarUltimoPedido({
        numero: resposta.pedido.numero,
        codigo: resposta.pedido.codigo_acompanhamento || null,
        criadoEm: resposta.pedido.criado_em || new Date().toISOString(),
        statusPagamento: resposta.pedido.status_pagamento || (payload.forma_pagamento === "PIX" ? "PENDENTE" : "NAO_APLICAVEL"),
        total: Number(resposta.pedido.valor_total),
        taxaPagamento: Number(resposta.pedido.taxa_pagamento || 0),
        subtotal: Number(resposta.pedido.subtotal || cotacao.subtotal),
        desconto: Number(resposta.pedido.desconto || cotacao.desconto || 0),
        beneficio: cotacao.beneficio || null,
        dados: { nome: payload.nome, telefone: payload.telefone, endereco: payload.endereco || "", tipo_entrega: payload.tipo_entrega, forma_pagamento: payload.forma_pagamento },
        itens: resposta.itens || cotacao.itens,
      });
      salvarConclusao(tentativa);
      removerTentativa(tentativa.chave);
      setPendente(null);
      // Não apaga um carrinho diferente que o usuário tenha montado em outra tela.
      const atuais = itens.map((item) => ({ tamanho_id: item.tamanho_id, quantidade: item.quantidade, ...(item.modo_creme ? { modo_creme: item.modo_creme } : {}), observacao: item.observacao || undefined, opcoes: item.opcoes.map((o) => ({ id: o.id, quantidade: quantidadeOpcao(o) })) }));
      if (JSON.stringify(atuais) === JSON.stringify(payload.itens)) limpar();
      navegar("/pedir/confirmado", { substituir: true });
    } catch (erro) {
      const tentativaEncerrada = tentativa && erroEncerraTentativa(erro);
      if (tentativaEncerrada) {
        removerTentativa(tentativa.chave);
        setPendente(null);
        setErroGeral(`${erro.message} Seu carrinho foi mantido para correção.`);
      } else if (tentativa) {
        // Se a resposta se perdeu, o servidor pode já ter criado o pedido. A mesma
        // chave será reutilizada para consultar/retomar sem gerar uma duplicata.
        setPendente(tentativa);
        setErroGeral(`${erro.message} Não foi possível confirmar a resposta do servidor. Retome a confirmação para verificar o mesmo pedido sem criar outro.`);
      } else {
        setErroGeral(`${erro.message} Seu carrinho foi mantido.`);
      }
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-16">
      <Link para="/pedir" className="inline-flex items-center gap-1.5 text-sm font-extrabold text-acai-800 hover:underline">
        <ArrowLeft size={16} aria-hidden="true" /> Voltar ao cardápio
      </Link>
      <h1 className="mt-3 text-4xl font-extrabold text-acai-900">Finalizar pedido</h1>

      <form onSubmit={enviar} noValidate className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-6">
          {fechada && (
            <Aviso tipo="info">
              Estamos fechados agora. Atendemos {LOJA.horarioResumo.toLowerCase()}, e o pedido só pode ser enviado nesse horário.
            </Aviso>
          )}
          {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}
          {recuperacao.erro && <Aviso tipo="erro">{recuperacao.erro}</Aviso>}
          {pendente && <Aviso tipo="info">Existe uma confirmação pendente de {reais(pendente.cotacao.valor_total)}. Retomaremos exatamente o pedido anterior, sem criar outro. Os dados ficam bloqueados até resolver essa tentativa.</Aviso>}
          {avisoRevisao && <div role="status"><Aviso tipo="info">{avisoRevisao}</Aviso></div>}

          <fieldset disabled={enviando || !!pendente} className="grid gap-4">
            <legend className="mb-1 font-display text-xl font-extrabold text-acai-900">Seus dados</legend>
            <Campo rotulo="Nome" erro={erros.nome}>
              {(props) => (
                <input {...props} className="campo" autoComplete="name" value={dados.nome} onChange={(e) => atualizar("nome", e.target.value)} />
              )}
            </Campo>
            <Campo rotulo="Telefone (WhatsApp)" erro={erros.telefone}>
              {(props) => (
                <div className="flex overflow-hidden rounded-xl border border-acai-800/20 bg-white focus-within:border-acai-800 focus-within:ring-2 focus-within:ring-acai-800/15">
                  <span className="grid place-items-center border-r border-acai-800/15 bg-acai-50 px-3 font-extrabold text-acai-900">+55</span>
                  <input
                    {...props}
                    className="min-w-0 flex-1 px-3 py-3 outline-none"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="(81) 99999-9999"
                    value={dados.telefone}
                    onChange={(e) => atualizar("telefone", telefoneNacionalBR(e.target.value))}
                  />
                </div>
              )}
            </Campo>
          </fieldset>

          <fieldset disabled={enviando || !!pendente}>
            <legend className="mb-3 font-display text-xl font-extrabold text-acai-900">Como quer receber?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ENTREGAS.map((e) => (
                <OpcaoRadio
                  key={e.valor}
                  nome="tipo_entrega"
                  valor={e.valor}
                  titulo={e.nome}
                  detalhe={e.detalhe}
                  icone={e.icone}
                  marcado={dados.tipo_entrega === e.valor}
                  onMudar={(v) => atualizar("tipo_entrega", v)}
                />
              ))}
            </div>
            <div className="mt-4">
              {dados.tipo_entrega === "DELIVERY" ? (
                <div className="grid gap-3">
                  <Campo rotulo="Endereço de entrega" erro={erros.endereco} dica="Rua, número, bairro e um ponto de referência.">
                    {(props) => (
                      <textarea
                        {...props}
                        className="campo resize-none"
                        rows={2}
                        maxLength={LIMITES_PEDIDO.endereco}
                        autoComplete="street-address"
                        value={dados.endereco}
                        onChange={(e) => atualizar("endereco", e.target.value)}
                      />
                    )}
                  </Campo>
                  {localizacao && (
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-700/20 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
                      <MapPin size={18} className="shrink-0" aria-hidden="true" />
                      <span className="flex-1"><b>Localização anexada.</b>{localizacao.precisao ? ` Precisão aproximada de ${localizacao.precisao} m.` : ""}</span>
                      <button type="button" onClick={() => setLocalizacao(null)} className="grid size-8 place-items-center rounded-full hover:bg-emerald-100" aria-label="Remover localização">
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <button type="button" onClick={capturarLocalizacao} disabled={capturandoLocalizacao} className="btn btn-ghost justify-self-start">
                    {capturandoLocalizacao ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <LocateFixed size={17} aria-hidden="true" />}
                    {capturandoLocalizacao ? "Buscando GPS e endereço" : localizacao ? "Atualizar localização" : "Usar minha localização"}
                  </button>
                  {erroLocalizacao && <p role="status" className="text-sm text-red-700">{erroLocalizacao}</p>}
                  <p className="text-xs text-acai-950/55">
                    Confira número, complemento e referência antes de confirmar.
                    {localizacao?.fonte && <> Dados de endereço por <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap</a>.</>}
                  </p>
                </div>
              ) : (
                <p className="rounded-xl bg-acai-50 px-4 py-3 text-sm text-acai-950/75">
                  Retire em <b className="text-acai-900">{LOJA.endereco[0]}, {LOJA.endereco[1]}</b>.
                </p>
              )}
            </div>
          </fieldset>

          <fieldset disabled={enviando || !!pendente}>
            <legend className="mb-3 font-display text-xl font-extrabold text-acai-900">Formas de pagamento aceitas</legend>
            <div className="grid grid-cols-2 gap-2">
              {PAGAMENTOS.map((p) => (
                <OpcaoRadio
                  key={p.valor}
                  nome="forma_pagamento"
                  valor={p.valor}
                  titulo={p.nome}
                  icone={p.icone}
                  marcado={dados.forma_pagamento === p.valor}
                  onMudar={mudarPagamento}
                />
              ))}
            </div>
            {dados.forma_pagamento === "DINHEIRO" && (
              <div className="mt-4">
                <Campo rotulo="Precisa de troco? Para quanto?" erro={erros.troco_para} dica="Deixe em branco se for pagar com o valor exato.">
                  {(props) => (
                    <input
                      {...props}
                      className="campo"
                      type="text"
                      inputMode="decimal"
                      placeholder="Ex.: 50"
                      value={dados.troco_para}
                      onChange={(e) => atualizar("troco_para", e.target.value.replace(/[^0-9,.]/g, ""))}
                    />
                  )}
                </Campo>
              </div>
            )}
            {FORMAS_CARTAO.has(dados.forma_pagamento) && (
              <p role="status" className="mt-3 rounded-xl border border-pitanga-600/20 bg-creme-100 px-4 py-3 text-sm text-acai-900">
                Pagamentos no cartão têm acréscimo de <b>{reais(TAXA_CARTAO)}</b>. Total com a taxa: <b>{reais(totalExibido)}</b>.
              </p>
            )}
          </fieldset>

          <button type="submit" disabled={enviando || !!recuperacao.erro || (fechada && !pendente)} className="btn btn-cta btn-lg w-full lg:hidden">
            {enviando ? (
              <>
                <Loader2 size={20} className="animate-spin" aria-hidden="true" /> Conferindo e enviando
              </>
            ) : (
              <>{pendente ? "Retomar confirmação" : `Confirmar pedido · ${reais(totalExibido)}`}</>
            )}
          </button>
          <p className="text-sm text-acai-950/65 lg:hidden">Antes de enviar, conferimos preços e disponibilidade.</p>
        </div>

        <aside aria-label="Resumo do pedido" className="order-first lg:order-none lg:sticky lg:top-6 lg:self-start">
          <div className="checkout-resumo overflow-hidden rounded-2xl border border-creme-200 bg-creme-50 shadow-[0_14px_35px_rgb(44_15_66_/_0.08)]">
            {pendente ? (
              <section className="p-4">
              <h2 className="font-extrabold">Pedido com confirmação pendente</h2>
              <ul className="mt-3 grid gap-3">
                {pendente.cotacao.itens.map((item, indice) => (
                  <li key={indice}>
                    <p>{item.quantidade} × {nomeItemPedido(item)}</p>
                    <ResumoMontagem opcoes={item.opcoes} modoCreme={item.modo_creme} abertoInicialmente />
                    {item.observacao && <p className="text-sm">Observação: {item.observacao}</p>}
                  </li>
                ))}
              </ul>
              <p className="mt-4 font-bold">Total: {reais(pendente.cotacao.valor_total)}</p>
              </section>
            ) : (
              <>
              <Comanda editavel={false} mostrarTotal={false} />
              <section className="border-t border-creme-200 px-4 py-4">
                <button
                  type="button"
                  onClick={() => setCupomAberto((aberto) => !aberto)}
                  aria-expanded={cupomAberto}
                  aria-controls="checkout-cupom"
                  className="flex w-full items-center gap-2 rounded-xl border border-acai-800/15 bg-white px-3 py-3 text-left text-sm font-extrabold text-acai-900 transition-[border-color,background-color] duration-200 hover:border-pitanga-600 hover:bg-acai-50"
                >
                  <Tag size={17} className="text-acai-800" aria-hidden="true" />
                  <span className="flex-1">{cupomAplicado ? `Cupom ${cupomAplicado}` : "Possui um cupom?"}</span>
                  <ChevronDown size={17} className={`transition-transform duration-200 ${cupomAberto ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {cupomAberto && (
                  <div id="checkout-cupom" className="mt-3">
                    <div className="flex gap-2">
                      <div className="relative min-w-0 flex-1">
                        <Tag size={17} className="absolute top-1/2 left-3 -translate-y-1/2 text-acai-800" aria-hidden="true" />
                        <input
                          className="campo pl-10 uppercase"
                          maxLength={30}
                          placeholder="Digite o código"
                          value={cupomDigitado}
                          disabled={enviando || !!pendente}
                          onChange={(e) => setCupomDigitado(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                        />
                      </div>
                      <button type="button" onClick={aplicarCupom} disabled={cotando || enviando || !!pendente} className="btn btn-ghost">{cotando ? "Validando…" : "Aplicar"}</button>
                    </div>
                    {mensagemCupom && <p role="status" className={`mt-2 text-sm font-bold ${cupomAplicado ? "text-kiwi-700" : "text-red-700"}`}>{mensagemCupom}</p>}
                  </div>
                )}
              </section>
              <section className="border-t border-creme-200 bg-creme-100/70 px-4 py-4 text-sm text-acai-900">
                  <div className="flex items-center justify-between gap-4"><span>Subtotal</span><b>{reais(cotacaoPreview?.subtotal ?? total)}</b></div>
                  {Number(cotacaoPreview?.desconto) > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-4 text-kiwi-700"><span>{cotacaoPreview.beneficio?.titulo || "Desconto"}</span><b>-{reais(cotacaoPreview.desconto)}</b></div>
                  )}
                  {taxaPagamento > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-4"><span>Acréscimo do cartão</span><b>{reais(taxaPagamento)}</b></div>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-4 border-t border-acai-800/10 pt-2 text-base">
                    <b>Total a pagar</b>
                    <b>{reais(totalExibido)}</b>
                  </div>
              </section>
              </>
            )}
            <div className="hidden border-t border-creme-200 px-4 py-4 lg:block">
              <button type="submit" disabled={enviando || !!recuperacao.erro || (fechada && !pendente)} className="btn btn-cta btn-lg w-full">
                {enviando ? (
                  <>
                    <Loader2 size={20} className="animate-spin" aria-hidden="true" /> Conferindo e enviando
                  </>
                ) : (
                  <>{pendente ? "Retomar confirmação" : `Confirmar pedido · ${reais(totalExibido)}`}</>
                )}
              </button>
              <p className="mt-3 text-xs text-acai-950/60">Antes de enviar, conferimos preços e disponibilidade.</p>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
