
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const db = new DatabaseSync(
    path.join(__dirname, 'estoque.db')
);

db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS fornecedores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome_empresa TEXT NOT NULL,
        cnpj TEXT NOT NULL UNIQUE,
        endereco TEXT NOT NULL,
        telefone TEXT NOT NULL,
        email TEXT NOT NULL,
        contato_principal TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS produtos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        codigo_barras TEXT UNIQUE,
        descricao TEXT NOT NULL,
        preco REAL NOT NULL DEFAULT 0 CHECK (preco >= 0),
        quantidade INTEGER DEFAULT 0
            CHECK (quantidade >= 0),
        categoria TEXT NOT NULL,
        data_validade TEXT,
       imagem TEXT,
       ativo INTEGER NOT NULL DEFAULT 1 
       CHECK (ativo IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS produto_fornecedor (
        produto_id INTEGER NOT NULL,
        fornecedor_id INTEGER NOT NULL,
        PRIMARY KEY (produto_id, fornecedor_id),
        FOREIGN KEY (produto_id)
            REFERENCES produtos(id),
        FOREIGN KEY (fornecedor_id)
            REFERENCES fornecedores(id)
    );
`);
db.exec(`
    CREATE TABLE IF NOT EXISTS movimentacoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        produto_id INTEGER NOT NULL,
        tipo TEXT NOT NULL CHECK(tipo IN ('entrada', 'saida')),
        quantidade INTEGER NOT NULL CHECK(quantidade > 0),
        observacao TEXT,
        data_hora DATETIME DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (produto_id)
            REFERENCES produtos(id)
    );
`);
const colunasProdutos = db.prepare(
    'PRAGMA table_info(produtos)'
).all();

const possuiAtivo = colunasProdutos.some(
    coluna => coluna.name === 'ativo'
);

if (!possuiAtivo) {
    db.exec(`
        ALTER TABLE produtos
        ADD COLUMN ativo INTEGER NOT NULL
        DEFAULT 1 CHECK (ativo IN (0, 1))
    `);
}

const possuiPreco = colunasProdutos.some(
    coluna => coluna.name === 'preco'
);

if (!possuiPreco) {
    db.exec(`
        ALTER TABLE produtos
        ADD COLUMN preco REAL NOT NULL
        DEFAULT 0 CHECK (preco >= 0)
    `);
}


console.log('Banco de dados criado com sucesso!');

module.exports = db;
