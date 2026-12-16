import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { LIMITES_PEDIDO } from "../../lib/validacaoPedido.js";
import { reais } from "../../lib/format.js";
import { GRUPOS, MODOS_ACAI, MODOS_CREME, limiteDoTipo, limiteRepeticaoOpcao, nomeProduto, opcoesDoGrupo, resumoRegras } from "../../lib/montagem.js";
import { precoUnitario, quantidadeOpcao, valorCobradoOpcao } from "../../lib/precos.js";
import { useCarrinho } from "../../state/Carrinho.jsx";
import { useCatalogo } from "../../state/Catalogo.jsx";
import { useToast } from "../../state/Toast.jsx";
import Modal from "../ui/Modal.jsx";
import Quantidade from "../ui/Quantidade.jsx";

const somaDoTipo = (lista, tipo) =>
  lista.filter((o) => o.tipo === tipo).reduce((soma, o) => soma + quantidadeOpcao(o), 0);

/** Ao trocar de tamanho, mantém as escolhas que ainda cabem nos novos limites. */
function aparar(escolhidas, tamanho, produto) {
  const resultado = [];
  for (const opcao of escolhidas) {
    const disponivel = limiteDoTipo(opcao.tipo, tamanho, produto, resultado) - somaDoTipo(resultado, opcao.tipo);
    const quantidade = Math.min(quantidadeOpcao(opcao), disponivel, limiteRepeticaoOpcao(opcao));
    if (quantidade > 0) resultado.push({ ...opcao, quantidade });
  }
  return resultado;
}

function OpcaoChip({ opcao, quantidade, podeAdicionar, podeRepetir, mostrarPreco, onMudar }) {
  if (!quantidade) {
    return (
      <button type="button" className="chip" disabled={!podeAdicionar} onClick={() => onMudar(opcao, 1)}>
        {opcao.nome}
        {mostrarPreco && opcao.preco > 0 && <span className="text-pitanga-600">+{reais(opcao.preco)}</span>}
        {mostrarPreco && opcao.tipo === "CREME" && Number(opcao.preco) === 0 && <span className="text-pitanga-600">grátis</span>}
      </button>
    );
  }
  const valorExibido = valorCobradoOpcao({ ...opcao, quantidade });
  const botao = "grid size-7 place-items-center rounded-full hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent";
  return (
    <div role="group" aria-label={opcao.nome} className="inline-flex items-center gap-0.5 rounded-full bg-acai-800 p-1 text-sm font-bold text-white">
      <button type="button" className={botao} aria-label={`Remover ${opcao.nome}`} onClick={() => onMudar(opcao, -1)}>
        <Minus size={14} aria-hidden="true" />
      </button>
      <span className="px-1.5">
        {quantidade > 1 && `${quantidade}× `}
        {opcao.nome}
        {mostrarPreco && opcao.preco > 0
          ? <span className="ml-1 text-creme-100">+{reais(valorExibido)}</span>
          : mostrarPreco && opcao.tipo === "CREME" && <span className="ml-1 text-creme-100">grátis</span>}
      </span>
      <button type="button" className={botao} disabled={!podeRepetir} aria-label={`Adicionar mais um ${opcao.nome}`} onClick={() => onMudar(opcao, 1)}>
        <Plus size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Monta um item novo ou, com `item`, edita um que já está no pedido. */
export default function MontagemModal({ produto, tamanhoInicial, tamanhoPromocional, item, onFechar }) {
  const { dados } = useCatalogo();
  const { adicionar, atualizar } = useCarrinho();
  const avisar = useToast();

  const [tamanho, setTamanho] = useState(() =>
    item ? produto.tamanhos.find((t) => t.id === item.tamanho_id) || null : tamanhoInicial || (produto.tamanhos.length === 1 ? produto.tamanhos[0] : null),
  );
  const [escolhidas, setEscolhidas] = useState(() => (item ? item.opcoes.map((o) => ({ ...o, quantidade: quantidadeOpcao(o) })) : []));
  const [modoCreme, setModoCreme] = useState(() => item?.modo_creme || (produto.tipo === "ACAI_TIGELA" ? "ACAI_TRADICIONAL" : "MEIO_A_MEIO"));
  const [nota, setNota] = useState(item?.observacao || "");
  const [quantidade, setQuantidade] = useState(item?.quantidade || 1);
  const nomeExibido = nomeProduto(produto);

  const modosMontagem = produto.tipo === "ACAI_TIGELA" ? MODOS_ACAI : MODOS_CREME;
  const modoAtual = modosMontagem.find((modo) => modo.id === modoCreme) || modosMontagem[0];
  const produtoComMontagem = ["ACAI_TIGELA", "ACAI_COM_CREME"].includes(produto.tipo);
  const limite = (tipo) => (tipo === "CREME" && produtoComMontagem ? modoAtual.maxCremes : limiteDoTipo(tipo, tamanho, produto));
  const aceitaCremes = Boolean(tamanho) && limiteDoTipo("CREME", tamanho, produto) > 0 && opcoesDoGrupo(dados, produto, "CREME").length > 0;
  const exigeCremes = produto.tipo === "ACAI_COM_CREME" || (produto.tipo === "ACAI_TIGELA" && modoCreme === "MEIO_A_MEIO");
  const faltamCremes = exigeCremes && somaDoTipo(escolhidas, "CREME") === 0;

  const grupos = useMemo(
    () => {
      const ordem = exigeCremes
        ? [...GRUPOS].sort((a, b) => Number(b.tipo === "CREME") - Number(a.tipo === "CREME"))
        : GRUPOS;
      return ordem.map((grupo) => ({
        ...grupo,
        lista: opcoesDoGrupo(dados, produto, grupo.tipo),
        limite: grupo.tipo === "CREME" && produtoComMontagem ? modoAtual.maxCremes : limiteDoTipo(grupo.tipo, tamanho, produto),
      })).filter((grupo) => grupo.lista.length > 0 && grupo.limite > 0);
    },
    [dados, produto, tamanho, modoAtual.maxCremes, produtoComMontagem, exigeCremes],
  );

  const precoDoItem = tamanho ? precoUnitario({ tipo: produto.tipo, preco: tamanho.preco, opcoes: escolhidas }) : 0;

  function escolherTamanho(novo) {
    setTamanho(novo);
    setEscolhidas((atuais) => aparar(atuais, novo, produto));
  }

  function escolherModo(novo) {
    setModoCreme(novo.id);
    if (novo.maxCremes === 0) {
      setEscolhidas((atuais) => atuais.filter((opcao) => opcao.tipo !== "CREME"));
    } else if (novo.maxCremes === 1) {
      setEscolhidas((atuais) => {
        let manteveCreme = false;
        return atuais.filter((opcao) => {
          if (opcao.tipo !== "CREME") return true;
          if (manteveCreme) return false;
          manteveCreme = true;
          return true;
        });
      });
    }
  }

  function mudar(opcao, delta) {
    setEscolhidas((atuais) => {
      const teto = limite(opcao.tipo);
      const atual = atuais.find((o) => o.id === opcao.id);
      // Em Cremes, um sabor já representa o pote inteiro; dois sabores dividem o pote.
      if (opcao.tipo === "CREME" && atual && delta > 0) return atuais;
      if (opcao.tipo === "CREME" && teto === 1 && delta > 0 && !atual) {
        return [...atuais.filter((o) => o.tipo !== "CREME"), { ...opcao, quantidade: 1 }];
      }
      const proxima = (atual ? quantidadeOpcao(atual) : 0) + delta;
      if (proxima < 0 || proxima > limiteRepeticaoOpcao(opcao)) return atuais;
      if (delta > 0 && somaDoTipo(atuais, opcao.tipo) >= teto) return atuais;
      if (proxima === 0) return atuais.filter((o) => o.id !== opcao.id);
      if (atual) return atuais.map((o) => (o.id === opcao.id ? { ...o, quantidade: proxima } : o));
      return [...atuais, { ...opcao, quantidade: 1 }];
    });
  }

  function confirmar() {
    if (!tamanho || faltamCremes > 0) return;
    const novo = {
      tamanho_id: tamanho.id,
      produto_nome: nomeExibido,
      tamanho_nome: tamanho.nome,
      tipo: produto.tipo,
      modo_creme: exigeCremes ? modoCreme : null,
      preco: tamanho.preco,
      quantidade,
      opcoes: escolhidas.map(({ id, tipo, nome, preco, ordem, quantidade: q }) => ({ id, tipo, nome, preco, ordem, quantidade: q || 1 })),
      observacao: nota.trim() || null,
    };
    if (item) {
      atualizar(item.uid, novo);
      avisar("Item atualizado.");
    } else {
      adicionar(novo);
      avisar(`${nomeExibido} ${tamanho.nome} adicionado ao pedido.`);
    }
    onFechar();
  }

  return (
    <Modal
      titulo={nomeExibido}
      subtitulo={item ? "Editar item" : ["BROWNIE", "BEBIDA"].includes(produto.tipo) ? "Adicionar ao pedido" : "Monte do seu jeito"}
      onFechar={onFechar}
      fecharAoClicarFora={false}
      rodape={
        <div className="flex items-center justify-between gap-3">
          <Quantidade valor={quantidade} onMudar={setQuantidade} rotulo={nomeExibido} />
          <button type="button" onClick={confirmar} disabled={!tamanho || faltamCremes > 0} className="btn btn-cta btn-lg flex-1">
            {!tamanho
              ? "Escolha um tamanho"
              : faltamCremes
                ? "Escolha ao menos 1 creme"
                : `${item ? "Salvar" : "Adicionar"} · ${reais(precoDoItem * quantidade)}`}
          </button>
        </div>
      }
    >
      <section aria-labelledby="grupo-tamanho">
        <h3 id="grupo-tamanho" className="text-base font-extrabold text-acai-900">
          Tamanho <span className="ml-1 text-sm font-bold text-pitanga-600">obrigatório</span>
        </h3>
        <div role="radiogroup" aria-labelledby="grupo-tamanho" className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(4.6rem,1fr))] gap-2">
          {(tamanhoPromocional ? produto.tamanhos.filter((opcao) => opcao.id === tamanhoPromocional.id) : produto.tamanhos).map((opcao) => {
            const marcado = tamanho?.id === opcao.id;
            return (
              <button
                key={opcao.id}
                type="button"
                role="radio"
                aria-checked={marcado}
                onClick={() => escolherTamanho(opcao)}
                className={`rounded-xl border-2 px-2 py-2.5 text-center transition-colors ${
                  marcado ? "border-acai-800 bg-acai-800 text-white" : "border-acai-800/15 bg-white hover:border-pitanga-600"
                }`}
              >
                <span className="block font-extrabold">{opcao.nome}</span>
                <span className={`block text-xs font-bold tabular-nums ${marcado ? "text-creme-100" : "text-pitanga-600"}`}>{reais(opcao.preco)}</span>
              </button>
            );
          })}
        </div>
        {tamanho && (resumoRegras(tamanho) || tamanho.volume_ml) && (
          <p className="mt-2 text-sm text-acai-950/70">
            {tamanho.nome}: {resumoRegras(tamanho) ? `inclui até ${resumoRegras(tamanho)}` : `${tamanho.volume_ml} ml`}.
          </p>
        )}
      </section>

      {tamanho && produtoComMontagem && (
        <section aria-labelledby="grupo-modo-creme" className="mt-6">
          <h3 id="grupo-modo-creme" className="text-base font-extrabold text-acai-900">
            Escolha sua montagem <span className="ml-1 text-sm font-bold text-pitanga-600">obrigatório</span>
          </h3>
          <div role="radiogroup" aria-labelledby="grupo-modo-creme" className="mt-2 grid grid-cols-2 gap-2">
            {modosMontagem.map((modo) => {
              const marcado = modoCreme === modo.id;
              return (
                <button
                  key={modo.id}
                  type="button"
                  role="radio"
                  aria-checked={marcado}
                  onClick={() => escolherModo(modo)}
                  className={`rounded-xl border-2 p-3 text-left transition-colors ${
                    marcado ? "border-acai-800 bg-acai-800 text-white" : "border-acai-800/15 bg-white hover:border-pitanga-600"
                  }`}
                >
                  <span className="block font-extrabold">{modo.rotulo}</span>
                  <span className={`mt-0.5 block text-xs ${marcado ? "text-creme-100" : "text-acai-950/65"}`}>{modo.descricao}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {!tamanho && <p className="mt-5 rounded-xl bg-acai-50 px-4 py-3 text-sm text-acai-950/70">Escolha o tamanho para liberar as opções.</p>}

      {tamanho && exigeCremes && !aceitaCremes && (
        <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-800">
          Os sabores de creme estão indisponíveis no momento. Avise a loja para corrigir o cardápio.
        </p>
      )}

      {tamanho &&
        grupos.map((grupo) => {
          const marcadas = somaDoTipo(escolhidas, grupo.tipo);
          const semLimite = grupo.limite === Infinity;
          const cheio = !semLimite && marcadas >= grupo.limite;
          return (
            <section key={grupo.tipo} className="mt-6" aria-labelledby={`grupo-${grupo.tipo}`}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 id={`grupo-${grupo.tipo}`} className="text-base font-extrabold text-acai-900">
                  {grupo.tipo === "CREME" ? "Escolha o creme" : grupo.titulo}
                </h3>
                <span className="text-sm font-bold text-acai-950/60 tabular-nums">
                  {grupo.tipo === "CREME"
                    ? modoCreme === "MEIO_A_MEIO" ? `${marcadas} de 1 sabor` : `${marcadas} de 2 sabores`
                    : semLimite ? "opcional" : `${marcadas} de ${grupo.limite}`}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {grupo.lista.map((opcao) => {
                  const q = quantidadeOpcao(escolhidas.find((o) => o.id === opcao.id)) * Number(escolhidas.some((o) => o.id === opcao.id));
                  return (
                    <OpcaoChip
                      key={opcao.id}
                      opcao={opcao}
                      quantidade={q}
                      podeAdicionar={!cheio}
                      podeRepetir={grupo.tipo !== "CREME" && q < limiteRepeticaoOpcao(opcao) && !cheio}
                      mostrarPreco={opcao.tipo !== "CREME" || produto.tipo !== "ACAI_COM_CREME"}
                      onMudar={mudar}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}

      {tamanho && (
        <div className="mt-6">
          <label htmlFor="observacao" className="rotulo">
            Observação <span className="font-medium text-acai-950/55">(opcional)</span>
          </label>
          <textarea id="observacao" value={nota} maxLength={LIMITES_PEDIDO.observacao} rows={2} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: sem granola" className="campo resize-none" />
        </div>
      )}
    </Modal>
  );
}
