import { Suspense, lazy } from "react";
import { RouterProvider, useCaminho } from "./router/Router.jsx";
import { CarrinhoProvider } from "./state/Carrinho.jsx";
import { CatalogoProvider } from "./state/Catalogo.jsx";
import { LojaStatusProvider } from "./state/LojaStatus.jsx";
import { ToastProvider } from "./state/Toast.jsx";
import Carregando from "./components/ui/Carregando.jsx";
import RodapeLegal from "./components/ui/RodapeLegal.jsx";
import Acompanhar from "./pages/Acompanhar.jsx";
import Checkout from "./pages/Checkout.jsx";
import Confirmado from "./pages/Confirmado.jsx";
import Landing from "./pages/Landing.jsx";
import Loja from "./pages/Loja.jsx";
import MeusPedidos from "./pages/MeusPedidos.jsx";
import NaoEncontrada from "./pages/NaoEncontrada.jsx";
import Politicas from "./pages/Politicas.jsx";

// O painel é carregado à parte: quem só faz pedido não baixa o código dele.
const Painel = lazy(() => import("./pages/painel/PainelPage.jsx"));

function Rotas() {
  const caminho = useCaminho();
  switch (caminho) {
    case "/":
      return <Landing />;
    case "/pedir":
      return <Loja />;
    case "/pedir/finalizar":
      return <Checkout />;
    case "/pedir/confirmado":
      return <Confirmado />;
    case "/meus-pedidos":
      return <MeusPedidos />;
    case "/privacidade":
    case "/termos-de-uso":
    case "/cookies":
    case "/seguranca":
      return <Politicas key={caminho} caminho={caminho} />;
    case "/painel":
      return (
        <Suspense fallback={<Carregando texto="Abrindo o painel" />}>
          <Painel />
        </Suspense>
      );
    default: {
      const acompanhamento = caminho.match(/^\/pedido\/([^/]+)$/);
      if (acompanhamento) return <Acompanhar key={acompanhamento[1]} codigo={decodeURIComponent(acompanhamento[1])} />;
      return <NaoEncontrada />;
    }
  }
}

export default function App() {
  return (
    <RouterProvider>
      <ToastProvider>
        <LojaStatusProvider>
          <CatalogoProvider>
            <CarrinhoProvider>
              <Rotas />
              <RodapeLegal />
            </CarrinhoProvider>
          </CatalogoProvider>
        </LojaStatusProvider>
      </ToastProvider>
    </RouterProvider>
  );
}
