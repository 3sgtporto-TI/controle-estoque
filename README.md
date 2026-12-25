# Sistema de Controle de Estoque

Projeto Integrador Full Stack — Faculdade Gran. Estudo de caso: Supercei.

## Executar localmente

Requisitos: Node.js 22.13+ (com `node:sqlite`) e npm.

```bash
npm ci
npm run build
npm start
```

A aplicação usa SQLite local (`estoque.db`, ignorado pelo Git), API REST nativa
e interface React. Abra http://localhost:3000/painel. A API continua acessível
em http://localhost:3000/; o frontend compilado está versionado para permitir
que o servidor seja iniciado também com `node app.js`.

## Funcionalidades

- Produtos: cadastrar, pesquisar, editar, desativar e reativar.
- Fornecedores: cadastrar, pesquisar, editar e excluir (quando não vinculados).
- Associações: vincular, desvincular e consultar por produto ou fornecedor.
- Movimentações: entradas, saídas, histórico e atualização do saldo.
- Alertas: estoque baixo, validade próxima e lotes vencidos.
- Lotes: registro de validade, entradas, atribuição de saldo existente e saídas com motivo.

## Rotas complementares

| Método | Rota | Descrição |
|---|---|---|
| GET | /produtos/estoque-baixo?limite=10 | Estoque ativo abaixo ou igual ao limite |
| GET | /produtos/proximos-vencimento?dias=30 | Validade próxima de produtos ativos com saldo sem lote |
| GET | /lotes | Todos os lotes em ordem de vencimento |
| POST | /lotes | Cadastrar lote por entrada ou atribuição do saldo existente |
| GET | /produtos/:id/lotes | Lotes de um produto |
| GET | /lotes/proximos-vencimento?dias=30 | Lotes com saldo próximos do vencimento |
| GET | /lotes/vencidos | Lotes vencidos com saldo |
| GET | /fornecedores/:id/produtos | Produtos associados ao fornecedor |
| DELETE | /vinculos/:produto_id/:fornecedor_id | Remover associação |

## Controle por lote e FEFO

O saldo total do produto inclui o saldo de todos os seus lotes e as unidades
ainda sem lote. A migração cria as tabelas e colunas sem apagar dados.

Exemplo de registro de uma nova entrada (substitua o ID e o vencimento por
valores válidos do seu banco de teste):

```http
POST /lotes
Content-Type: application/json

{
  "produto_id": 1,
  "codigo": "L-2027-01",
  "data_validade": "2027-12-31",
  "quantidade": 12,
  "origem": "entrada"
}
```

Ao utilizar `origem: "saldo"`, a quantidade é atribuída a um lote a partir
do saldo já existente, sem somar novamente o estoque total nem criar uma
entrada fictícia. O código do lote é único por produto.

Para uma saída vinculada ao lote, use `POST /movimentacoes`:

```json
{
  "produto_id": 1,
  "lote_id": 1,
  "tipo": "saida",
  "quantidade": 2,
  "motivo": "venda",
  "observacao": "Saída de teste"
}
```

O parâmetro `lote_id` é opcional: sem ele, entradas e saídas movimentam
somente o saldo sem lote. A operação é transacional, e uma saída não pode
exceder o saldo disponível. O histórico identifica lote e motivo da saída.
Os motivos disponíveis são venda, perda, descarte, ajuste e outro.

O painel lista lotes por validade e sugere o primeiro lote não vencido com
saldo (FEFO: primeiro que vence, primeiro que sai); a seleção é confirmada
pelo operador. Lotes vencidos com saldo aparecem em alerta separado e só
podem sair por descarte ou perda, com observação obrigatória. Não é
permitida nova entrada em lote vencido. A validade é uma data de calendário
usando a referência de Brasília (UTC-3), inclusive no próprio dia indicado.
A rota de validade por produto continua disponível para o saldo sem lote.

## Hospedagem

Painel: https://controle-estoque-dpom.onrender.com/painel

## Autenticação e modos de execução

A aplicação tem dois modos:

- **Demonstração (padrão):** acesso público a todas as rotas, preservando as chamadas
  REST já entregues para avaliação. A interface destaca que deve usar somente
  dados fictícios. Não é um modo seguro para dados reais.
- **Protegido:** apenas a página de login, os arquivos do painel, a rota de
  disponibilidade `GET /` e o estado da autenticação ficam públicos. As rotas
  de negócio exigem uma sessão válida; alterações também exigem um token CSRF.

Para ativar localmente, crie um arquivo `.env` na pasta do projeto (ignorado
pelo Git) e insira:

```dotenv
ESTOQUE_AUTH_MODE=required
ESTOQUE_ADMIN_USER=admin
ESTOQUE_ADMIN_PASSWORD=SUBSTITUA_POR_UMA_SENHA_FORTE
```

Escolha uma senha exclusiva com pelo menos 12 caracteres (preferencialmente
gerada por um gerenciador de senhas). Não use a senha ilustrativa acima.
Execute `node --env-file=.env app.js` e acesse /painel.

No Render, configure as mesmas três variáveis de ambiente pelo painel do
serviço, sem colocá-las no repositório. Configure em conjunto e faça o
redeploy. A aplicação ativa cookies Secure no ambiente Render; em outras
hospedagens HTTPS use `ESTOQUE_SECURE_COOKIE=true`. Não ative esse flag
para testes locais em HTTP. Definir `ESTOQUE_AUTH_MODE=required` sem senha
válida faz o servidor falhar na inicialização, evitando acesso público por
engano. A proteção também é ativada automaticamente se a senha for definida
sem um modo explícito.

**Atenção à avaliação:** mantenha o modo demonstração enquanto o professor
precisar fazer chamadas públicas. Ao ativar o modo protegido, as chamadas
REST antigas sem sessão retornarão 401.

### Endpoints de autenticação

| Método | Rota | Descrição |
|---|---|---|
| GET | /auth/status | Estado da autenticação e token CSRF da sessão autenticada |
| POST | /auth/login | JSON com `usuario` e `senha`; cria cookie de sessão |
| POST | /auth/logout | Invalida a sessão; exige cookie e cabeçalho `X-CSRF-Token` |

Em modo protegido, um cliente REST deve guardar o cookie retornado pelo
login, usar o valor `csrf` da resposta no cabeçalho `X-CSRF-Token` ao
alterar registros e enviar o cookie nas consultas. A interface React faz isso
automaticamente. Não há tokens de sessão no armazenamento local do navegador.

O protótipo possui uma conta administrativa configurada pelo ambiente,
sessões opacas em memória (30 min de inatividade, 8 h de duração máxima),
cookies HttpOnly/SameSite/HTTPS e limite global de tentativas de login.
Reiniciar o processo encerra as sessões. A proteção não inclui múltiplos
usuários, papéis, recuperação de senha, auditoria nem autenticação multifator.

Referência de boas práticas: [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
e [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

## Testes

`npm test` executa os testes de autenticação, modo público, CSRF, encerramento
de sessão, limite de tentativas, migração e integridade de lotes, utilizando cópias temporárias do banco.

## Limitações atuais

Este é um projeto acadêmico. A persistência garantida do banco, os relatórios
gerenciais e a política de backup ainda precisam ser implementados. Antes de produção, configure
autenticação, autorização por papéis, armazenamento persistente, backups,
HTTPS e monitoração; realize revisão de segurança e privacidade. Não utilize
dados reais ou sensíveis na instância pública de demonstração.
