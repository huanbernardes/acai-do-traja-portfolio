import { useState } from "react";
import { Clock3, KeyRound, LogOut, Power, Store } from "lucide-react";
import { LOJA } from "../../config/loja.js";
import { useTitulo } from "../../lib/useTitulo.js";
import { Link } from "../../router/Router.jsx";
import Aviso from "../../components/ui/Aviso.jsx";
import Carregando from "../../components/ui/Carregando.jsx";
import Logo from "../../components/ui/Logo.jsx";
import StatusLoja from "../../components/ui/StatusLoja.jsx";
import Campo from "../../components/ui/Campo.jsx";
import Modal from "../../components/ui/Modal.jsx";
import { alterarSenha, atualizarModoLoja } from "../../api/painel.js";
import { useLojaStatus } from "../../state/LojaStatus.jsx";
import { useToast } from "../../state/Toast.jsx";
import CatalogoTab from "./CatalogoTab.jsx";
import DashboardTab from "./DashboardTab.jsx";
import EquipeTab from "./EquipeTab.jsx";
import Login from "./Login.jsx";
import PedidosTab from "./PedidosTab.jsx";
import PromocoesTab from "./PromocoesTab.jsx";
import { SessaoProvider, useSessao } from "./Sessao.jsx";
import { PAPEIS } from "./status.js";

function ControleLoja({ token }) {
  const { status, atualizarStatus } = useLojaStatus();
  const avisar = useToast();
  const [salvando, setSalvando] = useState(false);

  async function alterar(modo) {
    setSalvando(true);
    try {
      const novoStatus = await atualizarModoLoja(token, modo);
      atualizarStatus(novoStatus);
      avisar(modo === "AUTOMATICO" ? "Horário automático restaurado." : `Loja ${novoStatus.aberto ? "aberta" : "fechada"} manualmente.`);
    } catch (falha) {
      avisar(falha.message, "erro");
    } finally {
      setSalvando(false);
    }
  }

  const modo = status?.modo || "AUTOMATICO";
  const proximoModo = status?.aberto ? "FECHADA" : "ABERTA";
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={!status || salvando}
        onClick={() => alterar(proximoModo)}
        className="btn btn-ghost-escuro btn-sm"
        aria-label={status?.aberto ? "Fechar a loja agora" : "Abrir a loja agora"}
        title={status?.aberto ? "Fechar a loja agora" : "Abrir a loja agora"}
      >
        <Power size={16} aria-hidden="true" />
        <span className="hidden lg:inline">{status?.aberto ? "Fechar loja" : "Abrir loja"}</span>
      </button>
      {modo !== "AUTOMATICO" && (
        <button
          type="button"
          disabled={salvando}
          onClick={() => alterar("AUTOMATICO")}
          className="btn btn-ghost-escuro btn-sm"
          aria-label="Voltar a seguir o horário cadastrado"
          title="Voltar a seguir o horário cadastrado"
        >
          <Clock3 size={16} aria-hidden="true" />
          <span className="hidden xl:inline">Usar horário</span>
        </button>
      )}
    </div>
  );
}

function Painel() {
  const { token, usuario, sair } = useSessao();
  const [aba, setAba] = useState("pedidos");
  const [senhaAberta, setSenhaAberta] = useState(false);
  const ehAdmin = usuario?.role === "administrador";

  const abas = [
    { id: "pedidos", nome: "Pedidos" },
    { id: "dashboard", nome: "Dashboard" },
    ...(ehAdmin
      ? [
          { id: "catalogo", nome: "Catálogo" },
          { id: "promocoes", nome: "Promoções" },
          { id: "equipe", nome: "Equipe" },
        ]
      : []),
  ];
  // Quem não é administrador nunca cai numa aba restrita, mesmo que o estado aponte para ela.
  const abaAtual = abas.some((item) => item.id === aba) ? aba : "pedidos";

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 bg-acai-900 text-white shadow-md shadow-acai-950/20">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 pb-3">
          <div className="flex items-center gap-2.5">
            <Logo tamanho={36} className="ring-2 ring-creme-100/80" />
            <div className="leading-tight">
              <p className="font-display font-extrabold">{LOJA.nome}</p>
              <p className="text-xs text-acai-100">Painel interno</p>
            </div>
          </div>
          <StatusLoja escuro />
          {ehAdmin && <ControleLoja token={token} />}
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-right text-sm leading-tight sm:block">
              <span className="block font-bold">{usuario?.nome}</span>
              <span className="block text-xs text-acai-100">{PAPEIS[usuario?.role] || usuario?.role}</span>
            </span>
            <Link para="/pedir" className="btn btn-ghost-escuro btn-sm" aria-label="Ver a loja">
              <Store size={16} aria-hidden="true" /> <span className="hidden sm:inline">Ver loja</span>
            </Link>
            <button type="button" onClick={() => setSenhaAberta(true)} className="btn btn-ghost-escuro btn-sm">
              <KeyRound size={16} aria-hidden="true" /> <span className="hidden md:inline">Senha</span>
            </button>
            <button type="button" onClick={sair} className="btn btn-ghost-escuro btn-sm">
              <LogOut size={16} aria-hidden="true" /> Sair
            </button>
          </div>
        </div>
        <div
          role="tablist"
          aria-label="Seções do painel"
          className={`mx-auto max-w-7xl gap-1 overflow-x-auto px-4 ${abas.length > 1 ? "flex" : "hidden"}`}
        >
          {abas.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={abaAtual === item.id}
              onClick={() => setAba(item.id)}
              className={`shrink-0 rounded-t-xl px-5 py-2.5 text-sm font-extrabold transition-colors ${
                abaAtual === item.id ? "bg-papel text-acai-900" : "text-acai-100 hover:bg-white/10"
              }`}
            >
              {item.nome}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 pb-16">
        <div className={abaAtual === "pedidos" ? "" : "hidden"}>
          <PedidosTab />
        </div>
        {abaAtual === "dashboard" && <DashboardTab />}
        {abaAtual === "catalogo" && <CatalogoTab />}
        {abaAtual === "promocoes" && <PromocoesTab />}
        {abaAtual === "equipe" && <EquipeTab />}
      </main>
      {senhaAberta && <AlterarSenhaModal token={token} aoFechar={() => setSenhaAberta(false)} aoConcluir={sair} />}
    </div>
  );
}

function AlterarSenhaModal({ token, aoFechar, aoConcluir }) {
  const [dados, setDados] = useState({ atual: "", nova: "", confirmacao: "" });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento) {
    evento.preventDefault();
    setErro("");
    if (dados.nova.length < 8) return setErro("A nova senha precisa ter ao menos 8 caracteres.");
    if (dados.nova !== dados.confirmacao) return setErro("A confirmação não corresponde à nova senha.");
    setEnviando(true);
    try {
      await alterarSenha(token, dados.atual, dados.nova);
      await aoConcluir();
    } catch (falha) {
      setErro(falha.message);
      setEnviando(false);
    }
  }

  const campo = (nome) => (props) => (
    <input
      {...props}
      className="campo"
      type="password"
      autoComplete={nome === "atual" ? "current-password" : "new-password"}
      value={dados[nome]}
      onChange={(e) => setDados((atual) => ({ ...atual, [nome]: e.target.value }))}
    />
  );

  return (
    <Modal titulo="Alterar minha senha" subtitulo="Depois da alteração, entre novamente com a nova senha." onFechar={aoFechar}>
      <form onSubmit={enviar} className="grid gap-4">
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <Campo rotulo="Senha atual">{campo("atual")}</Campo>
        <Campo rotulo="Nova senha" dica="Use pelo menos 8 caracteres.">{campo("nova")}</Campo>
        <Campo rotulo="Confirmar nova senha">{campo("confirmacao")}</Campo>
        <div className="flex gap-2">
          <button type="button" onClick={aoFechar} className="btn btn-ghost flex-1">Cancelar</button>
          <button type="submit" disabled={enviando} className="btn btn-primary flex-1">
            {enviando ? "Alterando…" : "Alterar senha"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TrocaSenhaObrigatoria() {
  const { token, usuario, sair } = useSessao();
  const [dados, setDados] = useState({ atual: "", nova: "", confirmacao: "" });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento) {
    evento.preventDefault();
    setErro("");
    if (dados.nova.length < 8) return setErro("A nova senha precisa ter ao menos 8 caracteres.");
    if (dados.nova !== dados.confirmacao) return setErro("A confirmação não corresponde à nova senha.");
    setEnviando(true);
    try {
      await alterarSenha(token, dados.atual, dados.nova);
      await sair();
    } catch (falha) {
      setErro(falha.message);
      setEnviando(false);
    }
  }

  const campo = (nome, autocomplete) => (props) => (
    <input
      {...props}
      className="campo"
      type="password"
      autoComplete={autocomplete}
      value={dados[nome]}
      onChange={(e) => setDados((atual) => ({ ...atual, [nome]: e.target.value }))}
    />
  );

  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-5 px-6 py-10">
      <div>
        <p className="text-sm font-bold text-pitanga-700">Primeiro acesso de {usuario?.nome}</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold text-acai-900">Crie sua senha definitiva</h1>
        <p className="mt-2 text-sm text-acai-950/65">A senha recebida é provisória. O painel será liberado depois que você substituí-la.</p>
      </div>
      <form onSubmit={enviar} className="grid gap-4 rounded-2xl border border-acai-800/10 bg-white p-5 shadow-sm">
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <Campo rotulo="Senha provisória">{campo("atual", "current-password")}</Campo>
        <Campo rotulo="Nova senha" dica="Use pelo menos 8 caracteres.">{campo("nova", "new-password")}</Campo>
        <Campo rotulo="Confirmar nova senha">{campo("confirmacao", "new-password")}</Campo>
        <button type="submit" disabled={enviando} className="btn btn-primary">
          {enviando ? "Salvando…" : "Salvar nova senha"}
        </button>
        <button type="button" onClick={sair} className="btn btn-ghost">Sair</button>
      </form>
    </main>
  );
}

function Porta() {
  const { token, usuario, verificando, erroSessao, tentarNovamente, sair } = useSessao();
  useTitulo("Painel");

  if (verificando) return <Carregando texto="Verificando acesso" />;
  if (!token) return <Login />;
  if (erroSessao || !usuario) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-6">
        <Aviso tipo="erro">{erroSessao || "Não foi possível confirmar seu acesso."}</Aviso>
        <div className="flex gap-2">
          <button type="button" onClick={tentarNovamente} className="btn btn-primary flex-1">
            Tentar de novo
          </button>
          <button type="button" onClick={sair} className="btn btn-ghost flex-1">
            Sair
          </button>
        </div>
      </main>
    );
  }
  if (usuario.troca_senha_obrigatoria) return <TrocaSenhaObrigatoria />;
  return <Painel />;
}

export default function PainelPage() {
  return (
    <SessaoProvider>
      <Porta />
    </SessaoProvider>
  );
}
