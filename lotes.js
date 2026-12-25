const db = require('./database');
const totalLotes = produto_id => db.prepare(
    'SELECT COALESCE(SUM(quantidade), 0) AS total FROM lotes WHERE produto_id = ?'
).get(produto_id).total;

function dataValida(data) {
    if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
    const d = new Date(data + 'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === data;
}
function saldoSemLote(produto) {
    const saldo = produto.quantidade - totalLotes(produto.id);
    if (!Number.isSafeInteger(produto.quantidade) || !Number.isSafeInteger(saldo) || saldo < 0) {
        throw new Error('Saldo inconsistente. Confira o estoque antes de continuar.');
    }
    return saldo;
}
function cadastrarLote(dados) {
    const {produto_id, data_validade, quantidade, origem = 'entrada'} = dados || {};
    const codigo = typeof dados?.codigo === 'string' ? dados.codigo.trim() : '';
    if (!Number.isSafeInteger(produto_id) || produto_id <= 0) throw new Error('Produto inválido.');
    if (!codigo || codigo.length > 80) throw new Error('Informe um código de lote de até 80 caracteres.');
    if (!dataValida(data_validade)) throw new Error('Informe uma data de validade válida (AAAA-MM-DD).');
    if (!Number.isSafeInteger(quantidade) || quantidade <= 0) throw new Error('Quantidade deve ser um inteiro positivo.');
    if (!['entrada','saldo'].includes(origem)) throw new Error('Origem inválida. Utilize entrada ou saldo.');
    if (origem === 'entrada' && db.prepare("SELECT ? < date('now', '-3 hours') AS vencido").get(data_validade).vencido) {
        throw new Error('Não registre nova entrada de lote vencido. Use saldo existente para identificar perdas.');
    }
    db.exec('BEGIN IMMEDIATE');
    try {
        const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(produto_id);
        if (!produto || !produto.ativo) throw new Error('Produto ativo não encontrado.');
        if (db.prepare('SELECT id FROM lotes WHERE produto_id = ? AND codigo = ?').get(produto_id, codigo)) {
            throw new Error('Já existe um lote com esse código para o produto.');
        }
        const semLote = saldoSemLote(produto);
        if (origem === 'saldo' && quantidade > semLote) throw new Error('Saldo sem lote insuficiente.');
        if (origem === 'entrada' && !Number.isSafeInteger(produto.quantidade + quantidade)) {
            throw new Error('Quantidade total excede o limite permitido.');
        }
        const resultado = db.prepare(`
            INSERT INTO lotes (produto_id, codigo, data_validade, quantidade, quantidade_inicial, origem)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(produto_id, codigo, data_validade, quantidade, quantidade, origem);
        const lote_id = Number(resultado.lastInsertRowid);
        if (origem === 'entrada') {
            db.prepare('UPDATE produtos SET quantidade = quantidade + ? WHERE id = ?').run(quantidade, produto_id);
            db.prepare(`
                INSERT INTO movimentacoes (produto_id, tipo, quantidade, observacao, lote_id)
                VALUES (?, 'entrada', ?, 'Recebimento de lote', ?)
            `).run(produto_id, quantidade, lote_id);
        }
        db.exec('COMMIT');
        return {id: lote_id, mensagem: 'Lote cadastrado com sucesso!'};
    } catch (erro) {
        db.exec('ROLLBACK');
        throw erro;
    }
}
const base = `
    SELECT lotes.*, produtos.nome AS nome_produto, produtos.ativo AS produto_ativo,
        lotes.data_validade < date('now', '-3 hours') AS vencido,
        CASE WHEN lotes.quantidade = 0 THEN 'esgotado'
             WHEN lotes.data_validade < date('now', '-3 hours') THEN 'vencido'
             WHEN lotes.data_validade = date('now', '-3 hours') THEN 'vence_hoje'
             ELSE 'valido' END AS situacao
    FROM lotes INNER JOIN produtos ON produtos.id = lotes.produto_id
`;
const ordem = ' ORDER BY lotes.data_validade ASC, lotes.id ASC';
function listarLotes(produto_id) {
    return produto_id === undefined
        ? db.prepare(base + ordem).all()
        : db.prepare(base + ' WHERE lotes.produto_id = ?' + ordem).all(produto_id);
}
function lotesProximosVencimento(dias) {
    return db.prepare(base + `
        WHERE lotes.quantidade > 0
          AND lotes.data_validade BETWEEN date('now', '-3 hours')
          AND date('now', '-3 hours', '+' || ? || ' days')
    ` + ordem).all(dias);
}
function lotesVencidos() {
    return db.prepare(base + `
        WHERE lotes.quantidade > 0 AND lotes.data_validade < date('now', '-3 hours')
    ` + ordem).all();
}
module.exports = {cadastrarLote, listarLotes, lotesProximosVencimento, lotesVencidos, saldoSemLote};
