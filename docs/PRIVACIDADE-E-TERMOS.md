# Dados e demonstração

Esta edição é uma cópia de código para portfólio. Não contém banco de clientes, pedidos exportados, contas da equipe ou capturas operacionais. Contatos e endereço exibidos são fictícios. As páginas de políticas fazem parte do produto e precisam ser adaptadas ao responsável e à operação de qualquer implantação real.

## Dados tratados pelo sistema

- Checkout: nome, telefone, endereço de entrega, coordenadas opcionais, itens e forma de pagamento informada. O sistema não processa pagamentos bancários.
- Equipe: conta interna, hash de senha, permissões e registros de auditoria. O navegador usa o token individual da sessão; o segredo de assinatura pertence ao backend.
- Armazenamento local: carrinho, recuperação de tentativa pendente, histórico recente, sessão e preferências operacionais. Limpar o navegador não elimina registros no banco.
- Serviços externos: geocodificação opcional pelo Nominatim/OpenStreetMap e links para mapas/WhatsApp. Na demonstração, use entradas fictícias e não compartilhe localização real.

Não há conta de cliente nem senha de cliente. Os seeds adicionam somente catálogo. Contas e pedidos para avaliação devem ser criados em banco próprio e descartável, com credenciais locais.

## Para uma implantação real

Configure identidade, contatos, política de retenção, acesso, descarte e backups conforme a operação. Não publique dumps, comandas, capturas com pedidos ou relatórios com dados pessoais. O código não implementa expurgo automático de todos os dados comerciais nem define a política de um novo operador.

Este documento descreve comportamento técnico; não é uma certificação de conformidade nem substitui a revisão das políticas da implantação.
