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
- Alertas: estoque baixo e validade próxima com parâmetros configuráveis.

## Rotas complementares

| Método | Rota | Descrição |
|---|---|---|
| GET | /produtos/estoque-baixo?limite=10 | Estoque ativo abaixo ou igual ao limite |
| GET | /produtos/proximos-vencimento?dias=30 | Validade próxima de produtos ativos |
| GET | /fornecedores/:id/produtos | Produtos associados ao fornecedor |
| DELETE | /vinculos/:produto_id/:fornecedor_id | Remover associação |

## Hospedagem

Painel: https://controle-estoque-dpom.onrender.com/painel

Este é um projeto acadêmico. Ainda não há autenticação, controle por lote nem
persistência garantida no plano gratuito do Render. Não utilize dados reais ou
sensíveis na instância pública. Antes de produção, adicione autenticação,
autorização, armazenamento persistente e backups.
