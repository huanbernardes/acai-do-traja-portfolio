import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import Aviso from "../../components/ui/Aviso.jsx";
import Campo from "../../components/ui/Campo.jsx";
import Logo from "../../components/ui/Logo.jsx";
import { Link } from "../../router/Router.jsx";
import { useSessao } from "./Sessao.jsx";

export default function Login() {
  const { entrar, aviso } = useSessao();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento) {
    evento.preventDefault();
    if (enviando) return;
    setErro("");
    setEnviando(true);
    try {
      await entrar(email.trim(), senha);
    } catch (falha) {
      setErro(falha.message);
      setEnviando(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-acai-900 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-white">
          <Logo tamanho={72} className="ring-4 ring-creme-100/80" />
          <h1 className="text-3xl font-extrabold">Painel interno</h1>
          <p className="text-sm text-acai-100">Acesso da equipe do Traja</p>
        </div>

        <form onSubmit={enviar} className="comanda grid gap-4 p-5">
          {aviso && <Aviso tipo="info">{aviso}</Aviso>}
          {erro && <Aviso tipo="erro">{erro}</Aviso>}

          <Campo rotulo="E-mail">
            {(props) => (
              <input
                {...props}
                className="campo"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Campo>

          <Campo rotulo="Senha">
            {(props) => (
              <div className="relative">
                <input
                  {...props}
                  className="campo pr-12"
                  type={mostrar ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setMostrar((v) => !v)}
                  aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute inset-y-0 right-1 grid w-11 place-items-center text-acai-800"
                >
                  {mostrar ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            )}
          </Campo>

          <button type="submit" disabled={enviando} className="btn btn-primary btn-lg">
            {enviando ? (
              <>
                <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Entrando
              </>
            ) : (
              "Entrar"
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-sm">
          <Link para="/" className="font-bold text-acai-100 underline underline-offset-2">
            Voltar para o site
          </Link>
        </p>
      </div>
    </main>
  );
}
