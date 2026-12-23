
const db = require('./database');

function cadastrarProduto(dados) {
    const comando = db.prepare(`
        INSERT INTO produtos (
            nome,
            codigo_barras,
            descricao,
            quantidade,
            categoria,
            data_validade,
            imagem
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    return comando.run(
        dados.nome,
        dados.codigo_barras ?? null,
        dados.descricao,
        dados.quantidade ?? 0,
        dados.categoria,
        dados.data_validade ?? null,
        dados.imagem ?? null
    );
}

function listarProdutos() {
    return db.prepare(`
        SELECT * FROM produtos
        ORDER BY nome
    `).all();
}

function buscarProdutoPorId(id) {
    return db.prepare(`
        SELECT * FROM produtos
        WHERE id = ?
    `).get(id);
}

function pesquisarProdutos(nome) {
    return db.prepare(`
        SELECT * FROM produtos
        WHERE nome LIKE ?
        ORDER BY nome
    `).all('%' + nome + '%');
}

function buscarProdutoPorCodigo(codigo) {
    return db.prepare(`
        SELECT * FROM produtos
        WHERE codigo_barras = ?
    `).get(codigo);
}

module.exports = {
    cadastrarProduto,
    listarProdutos,
    buscarProdutoPorId,
    pesquisarProdutos,
    buscarProdutoPorCodigo
};
