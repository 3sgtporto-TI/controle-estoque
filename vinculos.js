const db = require('./database');

function vincularFornecedor(produto_id, fornecedor_id) {

    const produto = db.prepare(`
        SELECT id FROM produtos WHERE id = ?
    `).get(produto_id);

    if (!produto) {
        throw new Error('Produto não encontrado');
    }

    const fornecedor = db.prepare(`
        SELECT id FROM fornecedores WHERE id = ?
    `).get(fornecedor_id);

    if (!fornecedor) {
        throw new Error('Fornecedor não encontrado');
    }

    return db.prepare(`
        INSERT INTO produto_fornecedor (
            produto_id,
            fornecedor_id
        ) VALUES (?, ?)
    `).run(produto_id, fornecedor_id);
}

function listarFornecedoresProduto(produto_id) {

    return db.prepare(`
        SELECT fornecedores.*
        FROM fornecedores
        INNER JOIN produto_fornecedor
        ON fornecedores.id = produto_fornecedor.fornecedor_id
        WHERE produto_fornecedor.produto_id = ?
        ORDER BY fornecedores.nome_empresa
    `).all(produto_id);
}

module.exports = {
    vincularFornecedor,
    listarFornecedoresProduto
};