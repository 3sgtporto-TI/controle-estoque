
const db = require('./database');


function cadastrarProduto(dados) {
    const comando = db.prepare(`
        INSERT INTO produtos (
            nome,
            codigo_barras,
            descricao,
            preco,
            quantidade,
            categoria,
            data_validade,
            imagem
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    return comando.run(
        dados.nome,
        dados.codigo_barras ?? null,
        dados.descricao,
        dados.preco ?? 0,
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
function atualizarProduto(id, dados) {
    const comando = db.prepare(`
        UPDATE produtos
        SET nome = ?,
            codigo_barras = ?,
            descricao = ?,
            preco = COALESCE(?, preco),
            categoria = ?,
            data_validade = ?,
            imagem = ?
        WHERE id = ?
    `);

    return comando.run(
        dados.nome,
        dados.codigo_barras ?? null,
        dados.descricao ?? null,
        dados.preco ?? null,
        dados.categoria ?? null,
        dados.data_validade ?? null,
        dados.imagem ?? null,
        id
    );
}
function desativarProduto(id) {
    return db.prepare(`
        UPDATE produtos
        SET ativo = 0
        WHERE id = ?
    `).run(id);
}

function reativarProduto(id) {
    return db.prepare(`
        UPDATE produtos
        SET ativo = 1
        WHERE id = ?
    `).run(id);
}

function listarProdutosEstoqueBaixo(limite) {
    return db.prepare(`
        SELECT * FROM produtos
        WHERE ativo = 1 AND quantidade <= ?
        ORDER BY quantidade ASC, nome ASC, id ASC
    `).all(limite);
}

function listarProdutosProximosVencimento(dias) {
    return db.prepare(`
        SELECT * FROM produtos
        WHERE ativo = 1 AND quantidade > (
              SELECT COALESCE(SUM(lotes.quantidade), 0) FROM lotes WHERE lotes.produto_id = produtos.id
          )
          AND date(data_validade) = data_validade
          AND data_validade BETWEEN date('now', '-3 hours')
              AND date('now', '-3 hours', '+' || ? || ' days')
        ORDER BY data_validade ASC, nome ASC, id ASC
    `).all(dias);
}

module.exports = {
    listarProdutosEstoqueBaixo,
    listarProdutosProximosVencimento,
    cadastrarProduto,
    listarProdutos,
    buscarProdutoPorId,
    pesquisarProdutos,
    buscarProdutoPorCodigo,
    atualizarProduto,
    desativarProduto,
    reativarProduto
};
