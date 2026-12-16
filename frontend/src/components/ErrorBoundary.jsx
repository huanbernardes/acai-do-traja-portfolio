import { Component } from "react";

export default class ErrorBoundary extends Component {
  state = { erro: null };

  static getDerivedStateFromError(erro) {
    return { erro };
  }

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-6 text-center">
        <h1 className="text-3xl font-extrabold text-acai-900">Algo deu errado por aqui</h1>
        <p className="text-acai-950/70">Atualize a página. Se o problema continuar, envie esta mensagem para nós:</p>
        <pre className="overflow-auto rounded-xl bg-red-50 p-3 text-left text-sm whitespace-pre-wrap text-red-900">
          {this.state.erro.message}
        </pre>
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary mx-auto">
          Atualizar a página
        </button>
      </main>
    );
  }
}
