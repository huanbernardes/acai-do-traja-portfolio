import { useCallback, useEffect, useId, useState } from "react";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { atualizarUsuario, criarUsuario, listarUsuarios } from "../../api/painel.js";
import { useToast } from "../../state/Toast.jsx";
import Aviso from "../../components/ui/Aviso.jsx";
import Campo from "../../components/ui/Campo.jsx";
import Carregando, { Girando } from "../../components/ui/Carregando.jsx";
import Interruptor from "../../components/ui/Interruptor.jsx";
import Modal from "../../components/ui/Modal.jsx";
import { useSessao } from "./Sessao.jsx";
import { PAPEIS } from "./status.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FUNCOES = [
  { valor: "atendente", detalhe: "Vê os pedidos e muda o andamento deles." },
  { valor: "administrador", detalhe: "Faz tudo isso e também cuida do catálogo, dos preços e da equipe." },
];

function validar({ nome, email, senha }) {
  const erros = {};
  if (!nome.trim()) erros.nome = "Informe o nome.";
  if (!EMAIL_RE.test(email.trim())) erros.email = "Informe um e-mail válido.";
  if (senha.length < 8) erros.senha = "A senha precisa ter ao menos 8 caracteres.";
  return erros;
}

function NovaPessoa({ aoFechar, aoAdicionar }) {
  const idFormulario = useId();
  const [dados, setDados] = useState({ nome: "", email: "", senha: "", role: "atendente" });
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);

  const atualizar = (campo, valor) => {
    setDados((atual) => ({ ...atual, [campo]: valor }));
    setErros((atual) => ({ ...atual, [campo]: undefined }));
  };

  async function enviar(evento) {
    evento.preventDefault();
    if (enviando) return;

    const encontrados = validar(dados);
    setErros(encontrados);
    setErroGeral("");
    if (Object.keys(encontrados).length) {
      evento.currentTarget.querySelector("[aria-invalid=true]")?.focus();
      return;
    }

    setEnviando(true);
    try {
      await aoAdicionar({ nome: dados.nome.trim(), email: dados.email.trim(), senha: dados.senha, role: dados.role });
    } catch (falha) {
      setErroGeral(falha.message);
      setEnviando(false);
    }
  }

  return (
    <Modal
      titulo="Adicionar pessoa"
      subtitulo="Ela entra com esta senha provisória e precisa substituí-la no primeiro acesso."
      onFechar={aoFechar}
      rodape={
        <div className="flex gap-2">
          <button type="button" onClick={aoFechar} className="btn btn-ghost flex-1">
            Cancelar
          </button>
          <button type="submit" form={idFormulario} disabled={enviando} className="btn btn-primary flex-1">
            {enviando && <Girando tamanho={16} />} Adicionar pessoa
          </button>
        </div>
      }
    >
      <form id={idFormulario} onSubmit={enviar} noValidate className="grid gap-4">
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}

        <Campo rotulo="Nome" erro={erros.nome}>
          {(props) => (
            <input {...props} className="campo" autoComplete="off" value={dados.nome} onChange={(e) => atualizar("nome", e.target.value)} />
          )}
        </Campo>

        <Campo rotulo="E-mail" erro={erros.email}>
          {(props) => (
            <input
              {...props}
              className="campo"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={dados.email}
              onChange={(e) => atualizar("email", e.target.value)}
            />
          )}
        </Campo>

        <Campo rotulo="Senha" erro={erros.senha} dica="Mínimo de 8 caracteres. Passe a senha para a pessoa por um canal seguro.">
          {(props) => (
            <div className="relative">
              <input
                {...props}
                className="campo pr-12"
                type={mostrarSenha ? "text" : "password"}
                autoComplete="new-password"
                value={dados.senha}
                onChange={(e) => atualizar("senha", e.target.value)}
              />
              <button
                type="button"
                onClick={() => setMostrarSenha((atual) => !atual)}
                aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={mostrarSenha}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-2 text-acai-800 hover:bg-acai-100"
              >
                {mostrarSenha ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          )}
        </Campo>

        <fieldset>
          <legend className="rotulo">Função</legend>
          <div className="grid gap-2">
            {FUNCOES.map((funcao) => (
              <label
                key={funcao.valor}
                className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-acai-800/15 bg-white p-3.5 transition-colors has-checked:border-acai-800 has-checked:bg-acai-50 has-focus-visible:outline-3 has-focus-visible:outline-pitanga-500 hover:border-pitanga-600"
              >
                <input
                  type="radio"
                  name="role"
                  value={funcao.valor}
                  checked={dados.role === funcao.valor}
                  onChange={() => atualizar("role", funcao.valor)}
                  className="sr-only"
                />
                <span>
                  <span className="block text-sm font-extrabold text-acai-900">{PAPEIS[funcao.valor]}</span>
                  <span className="block text-xs text-acai-950/65">{funcao.detalhe}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

function LinhaPessoa({ pessoa, ehVoce, ocupado, aoMudarFuncao, aoAlternar }) {
  const travado = ehVoce || ocupado;
  return (
    <li className={`grid gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${pessoa.ativo ? "" : "bg-acai-50/70"}`}>
      <div className={`min-w-0 ${pessoa.ativo ? "" : "opacity-55"}`}>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-extrabold text-acai-900">
          <span className="min-w-0 truncate">{pessoa.nome}</span>
          {ehVoce && <span className="selo bg-acai-100 text-acai-800">Você</span>}
          {!pessoa.ativo && <span className="selo bg-acai-100 text-acai-800">Inativo</span>}
          {pessoa.troca_senha_obrigatoria && <span className="selo bg-creme-200 text-acai-900">Troca de senha pendente</span>}
        </p>
        <p className="truncate text-sm text-acai-950/65">{pessoa.email}</p>
      </div>
      <div className="flex items-center gap-3">
        <select
          aria-label={`Função de ${pessoa.nome}`}
          value={pessoa.role}
          disabled={travado}
          onChange={(e) => aoMudarFuncao(e.target.value)}
          className="campo w-auto py-1.5 text-sm disabled:opacity-60"
        >
          {Object.entries(PAPEIS).map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
        <Interruptor
          ativo={pessoa.ativo}
          rotulo={`${pessoa.ativo ? "Desativar" : "Ativar"} ${pessoa.nome}`}
          desabilitado={travado}
          aoMudar={aoAlternar}
        />
      </div>
    </li>
  );
}

export default function EquipeTab() {
  const { token, usuario } = useSessao();
  const avisar = useToast();
  const [pessoas, setPessoas] = useState(null);
  const [erro, setErro] = useState("");
  const [adicionando, setAdicionando] = useState(false);
  const [ocupadoId, setOcupadoId] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const resposta = await listarUsuarios(token);
      setPessoas(resposta.usuarios || []);
      setErro("");
    } catch (falha) {
      if (falha.status !== 401) setErro(falha.message);
    }
  }, [token]);

  useEffect(() => {
    let ativo = true;
    listarUsuarios(token)
      .then((resposta) => {
        if (!ativo) return;
        setPessoas(resposta.usuarios || []);
        setErro("");
      })
      .catch((falha) => {
        if (ativo && falha.status !== 401) setErro(falha.message);
      });
    return () => { ativo = false; };
  }, [token]);

  async function atualizar(pessoa, campos, mensagem) {
    setOcupadoId(pessoa.id);
    try {
      const resposta = await atualizarUsuario(token, pessoa.id, campos);
      setPessoas((lista) => lista.map((p) => (p.id === pessoa.id ? { ...p, ...resposta.usuario } : p)));
      avisar(mensagem);
    } catch (falha) {
      if (falha.status !== 401) avisar(falha.message, "erro");
    } finally {
      setOcupadoId(null);
    }
  }

  async function adicionar(dados) {
    const resposta = await criarUsuario(token, dados);
    setAdicionando(false);
    avisar(`Pessoa adicionada: ${resposta.usuario?.nome || dados.nome}.`);
    await carregar();
  }

  if (!pessoas && !erro) return <Carregando texto="Carregando equipe" />;
  if (!pessoas) {
    return (
      <Aviso
        tipo="erro"
        acao={
          <button type="button" className="btn btn-perigo btn-sm" onClick={carregar}>
            Tentar de novo
          </button>
        }
      >
        Não foi possível carregar a equipe. {erro}
      </Aviso>
    );
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-acai-900">Equipe</h2>
          <p className="mt-1 text-sm text-acai-950/65">Quem pode entrar no painel. Quem for desativado perde o acesso na hora.</p>
        </div>
        <button type="button" onClick={() => setAdicionando(true)} className="btn btn-primary">
          <UserPlus size={18} aria-hidden="true" /> Adicionar pessoa
        </button>
      </div>

      <div>
        <ul className="divide-y divide-acai-800/10 overflow-hidden rounded-2xl border border-acai-800/10 bg-white">
          {pessoas.map((pessoa) => (
            <LinhaPessoa
              key={pessoa.id}
              pessoa={pessoa}
              ehVoce={pessoa.id === usuario?.id}
              ocupado={ocupadoId === pessoa.id}
              aoMudarFuncao={(role) => atualizar(pessoa, { role }, `${pessoa.nome} agora é ${PAPEIS[role].toLowerCase()}.`)}
              aoAlternar={() => atualizar(pessoa, { ativo: !pessoa.ativo }, `${pessoa.nome} ${pessoa.ativo ? "desativado" : "ativado"}.`)}
            />
          ))}
        </ul>
        <p className="mt-2 text-sm text-acai-950/60">Você não pode desativar nem mudar a função da própria conta.</p>
      </div>

      {adicionando && <NovaPessoa aoFechar={() => setAdicionando(false)} aoAdicionar={adicionar} />}
    </div>
  );
}
