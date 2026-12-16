# Requisitos: módulo Segurança

> Versão 4.0 — baseline SDD revisada em 27/09/2026.
>
> Módulo transversal. Define os controles que protegem autenticação, catálogo, checkout, pedidos e gestão da equipe. A mecânica de login e sessão é detalhada em [`../autenticacao/requirements.md`](../autenticacao/requirements.md).

## 1. Objetivo

Tratar navegador, cliente HTTP e rede como não confiáveis, garantindo que somente operações autorizadas sejam executadas e que preço, identidade, papel e estado do negócio sejam decididos no backend.

## 2. Escopo e ameaças consideradas

O módulo cobre:

* cabeçalhos HTTP e política de origem;
* autenticação exigida nas rotas internas;
* autorização por papel (RBAC);
* limitação de requisições;
* validação de entrada e payload;
* integridade financeira e transições de estado;
* queries parametrizadas e constraints;
* respostas de erro sem vazamento;
* proteção de segredos;
* registro de eventos críticos.

Ameaças consideradas incluem manipulação via DevTools, chamada direta da API, falsificação de `role` ou `usuario_id`, alteração de preços, replay, duplo envio, força bruta, payload excessivo, SQL injection e exposição acidental de credenciais.

Ficam fora do escopo deste MVP: provedor de identidade externo, MFA, WAF, SIEM, gestão automatizada de chaves e revogação central de JWT.

## 3. Papéis e autorização

Os valores oficiais são minúsculos no banco:

| Papel | Permissões vigentes |
| --- | --- |
| `administrador` | Pedidos, dashboard, catálogo, preços, opções e gestão da equipe |
| `atendente` | Consulta de pedidos, detalhe e transições operacionais |

Regras:

* rotas internas exigem token válido, usuário existente e usuário ativo;
* o papel usado na decisão vem de `req.usuario`, carregado novamente do PostgreSQL;
* `role`, `usuario_id`, permissões ou estado `ativo` enviados pelo cliente não concedem acesso;
* catálogo administrativo e equipe são exclusivos do administrador;
* atendente e administrador operam pedidos, mas somente administrador reabre cancelados;
* o próprio administrador não pode se desativar nem remover seu próprio papel administrativo pelo painel.

## 4. Fronteiras de confiança

O backend nunca aceita como autoridade:

* preço, subtotal ou total do frontend;
* papel ou identidade informados no corpo, query, parâmetro ou header arbitrário;
* status de pedido sem validar a transição;
* produto, tamanho ou opção inativa;
* cotação alterada;
* dados do JWT sem verificar assinatura, emissor, audiência e expiração.

Todas as entradas externas devem ser verificadas quanto a obrigatoriedade, tipo, formato, enumeração, tamanho e limites numéricos antes de uma mutação. Os limites reutilizados ficam centralizados no backend, e nenhum texto conhecido deve depender apenas do `VARCHAR` do PostgreSQL para ser rejeitado.

## 5. Proteções HTTP

### 5.1 Cabeçalhos e transporte

* A API deve aplicar `Helmet`.
* Produção deve usar HTTPS no frontend e no backend.
* O proxy reverso deve ser configurado conscientemente, pois IP e rate limiting dependem dele.

### 5.2 CORS

* Somente os domínios configurados em `FRONTEND_URL` e, opcionalmente, em `CORS_ALLOWED_ORIGINS` devem ser autorizados em produção.
* Uma origem presente e não autorizada deve ser recusada com erro público `403 SEM_PERMISSAO`, sem ser registrada como falha interna `500`.
* `http://localhost:5173` deve ser aceito apenas em desenvolvimento.
* Requisições sem header `Origin`, como chamadas servidor-servidor, podem ser aceitas.
* CORS não substitui autenticação ou RBAC.

### 5.3 Payload

* O corpo JSON deve ser limitado a 50 KB.
* Payload malformado ou acima do limite deve produzir resposta controlada, sem stack trace.

## 6. Rate limiting

| Grupo | Limite desejado | Chave |
| --- | ---: | --- |
| API pública comum | 60 por minuto | IP |
| API autenticada | 120 por minuto | usuário, com fallback para IP |
| Confirmação de checkout | 30 por minuto | IP |
| Login | 10 em 15 minutos | IP |

* A cotação pública segue o limite público; a confirmação também exige idempotência.
* Os limitadores específicos não devem ser anulados por um limitador global mais restritivo.
* O armazenamento em memória é aceitável somente enquanto houver uma instância da API.
* Com múltiplas instâncias, contadores devem usar armazenamento compartilhado.

## 7. Dados, SQL e segredos

* Queries devem usar parâmetros posicionais; entrada do usuário não pode ser concatenada no SQL.
* Banco deve impor constraints, referências e unicidade relevantes.
* O usuário do banco em produção deve possuir somente as permissões necessárias.
* Senhas são armazenadas exclusivamente como hash bcrypt, nunca reversíveis.
* `AUTH_JWT_SECRET` deve possuir ao menos 32 caracteres.
* `.env` e credenciais não podem ser versionados.
* `backend/.env.example` e `frontend/.env.example` devem conter somente nomes e exemplos não secretos.
* Apenas variáveis intencionalmente públicas, como `VITE_API_URL`, podem entrar no bundle do frontend.

## 8. Auditoria

Devem ser registrados, sem senha, hash ou token:

* login válido e login inválido;
* criação, alteração, papel e ativação de usuário;
* criação de pedido;
* cancelamento, reabertura e mudanças de status;
* criação, alteração, ativação e preço de elementos do catálogo.

Quando o evento pertence a uma transação, o log deve usar a mesma conexão para confirmar ou desfazer junto da operação. O registro mínimo inclui ator quando conhecido, ação, entidade, ID, estado anterior, estado posterior e horário.

## 9. Erros e observabilidade

Formato público:

```json
{
  "error": {
    "code": "SEM_PERMISSAO",
    "message": "Sem permissão para esta ação."
  }
}
```

Mapeamento principal:

| HTTP | Uso |
| ---: | --- |
| 400 | entrada inválida |
| 401 | token ausente, inválido ou expirado |
| 403 | usuário inativo ou sem papel permitido |
| 404 | recurso ou rota inexistente |
| 409 | conflito de estado ou idempotência |
| 413 | corpo da requisição acima do limite |
| 422 | regra de negócio inválida |
| 429 | limite de requisições excedido |
| 500 | falha interna não mapeada |

* Produção recebe mensagem genérica para falhas internas.
* Violações previsíveis de unicidade, chave estrangeira, nulidade, `CHECK`, tamanho e conversão do PostgreSQL devem ser traduzidas para `400` ou `409` sem expor nome de constraint, coluna, SQL ou detalhe interno.
* Stack trace pode ir para log interno, nunca para a resposta de produção.
* Logs operacionais e auditoria não podem conter segredos ou dados excessivos.

## 10. Requisitos funcionais

* **RF-SEC-001:** aplicar RBAC com os papéis `administrador` e `atendente`.
* **RF-SEC-002:** proteger cada rota interna com autenticação, usuário ativo e papéis permitidos.
* **RF-SEC-003:** obter identidade e papel exclusivamente do contexto autenticado e do banco.
* **RF-SEC-004:** limitar requisições conforme o risco do endpoint.
* **RF-SEC-005:** rejeitar entrada inválida antes da mutação correspondente.
* **RF-SEC-006:** calcular preços e validar estados sensíveis no backend.
* **RF-SEC-007:** padronizar erros esperados e ocultar falhas internas.
* **RF-SEC-008:** registrar os eventos críticos da seção 8.
* **RF-SEC-009:** impedir que dados enviados pelo cliente elevem privilégios.
* **RF-SEC-010:** permitir desativação de usuário com efeito na requisição protegida seguinte.
* **RF-SEC-011:** preservar logs de auditoria por 365 dias e permitir expurgo somente por comando administrativo com prévia e confirmação explícita.

## 11. Requisitos não funcionais

* **RNF-SEC-001 — Confidencialidade:** segredos, senhas, hashes e tokens não aparecem no Git, respostas ou auditoria.
* **RNF-SEC-002 — Integridade:** mutações compostas e sua auditoria devem compartilhar transação quando aplicável.
* **RNF-SEC-003 — Defesa em profundidade:** CORS, autenticação, RBAC e validação atuam como controles independentes.
* **RNF-SEC-004 — Disponibilidade:** limites devem reduzir abuso sem bloquear tráfego legítimo abaixo do perfil definido.
* **RNF-SEC-005 — Portabilidade:** segredos e origens são configurados por ambiente.
* **RNF-SEC-006 — Rastreabilidade:** operações críticas devem poder ser relacionadas a ator, entidade e horário; cada requisição HTTP recebe um identificador de correlação devolvido em `X-Request-Id` e presente nos logs estruturados.
* **RNF-SEC-007 — Manutenibilidade:** controles comuns ficam em middleware/helper, não duplicados em cada controller.

## 12. Critérios de aceitação

1. Rota protegida sem bearer token retorna `401`.
2. Atendente em rota exclusiva de administrador retorna `403`.
3. Enviar `role: "administrador"` não muda a autorização da requisição.
4. Usuário desativado perde acesso na próxima chamada, mesmo com JWT ainda válido.
5. Total ou preço adulterado é ignorado/rejeitado pelo backend.
6. Login acima do limite recebe `429` sem revelar se o e-mail existe.
7. Origem não autorizada não recebe permissão CORS e obtém `403 SEM_PERMISSAO`.
8. Erro inesperado em produção retorna mensagem genérica sem stack.
9. Operação auditada registra somente dados permitidos.
10. `.env`, segredo JWT e senha do banco não aparecem nos arquivos rastreados.
11. A rotina de retenção não remove registros recentes e não executa exclusão sem confirmação explícita.
11. Logs HTTP são JSON estruturado e não incluem query string, body, headers, token, endereço, telefone ou nome do cliente.

## 13. Lacunas conhecidas

* HTTPS e privilégio mínimo do usuário PostgreSQL dependem do ambiente de deploy e ainda exigem evidência operacional.
* `DB_SSL=true` ativa criptografia; `DB_SSL_CA` com a CA PEM ativa `rejectUnauthorized: true`. Sem CA configurada, permanece o modo temporário de compatibilidade com `rejectUnauthorized: false`, que deve ser eliminado quando o provedor oferecer uma cadeia verificável.
* o JWT fica em armazenamento persistente do navegador e o logout não revoga o token no servidor; essa é uma limitação consciente do MVP a ser reavaliada.
