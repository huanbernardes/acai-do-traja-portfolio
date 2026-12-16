import { Compass } from "lucide-react";
import { useTitulo } from "../lib/useTitulo.js";
import { Link } from "../router/Router.jsx";
import EstadoVazio from "../components/ui/EstadoVazio.jsx";

export default function NaoEncontrada() {
  useTitulo("Página não encontrada");
  return (
    <div className="mx-auto max-w-lg px-4 py-20">
      <EstadoVazio icone={Compass} titulo="Essa página não existe" texto="O endereço pode ter mudado ou estar digitado errado.">
        <Link para="/" className="btn btn-primary">
          Ir para o início
        </Link>
      </EstadoVazio>
    </div>
  );
}
