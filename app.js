
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { autenticar } = require('./auth');
const { cadastrarLote, listarLotes, lotesProximosVencimento, lotesVencidos } = require('./lotes');

const arquivosPainel = {
    '/painel': ['index.html', 'text/html; charset=utf-8'],
    '/painel/': ['index.html', 'text/html; charset=utf-8'],
    '/painel/app.js': ['app.js', 'text/javascript; charset=utf-8'],
    '/painel/estilos.css': ['estilos.css', 'text/css; charset=utf-8']
};

const {
    cadastrarFornecedor,
    listarFornecedores,
    buscarFornecedorPorId,
    atualizarFornecedor,
    excluirFornecedor
} = require('./fornecedores');
const {
    cadastrarProduto,
    listarProdutos,
    buscarProdutoPorId,
    pesquisarProdutos,
    buscarProdutoPorCodigo,
    atualizarProduto,
    desativarProduto,
    reativarProduto,
    listarProdutosEstoqueBaixo,
    listarProdutosProximosVencimento
} = require('./produtos');
const {
    vincularFornecedor,
    listarFornecedoresProduto,
    desassociarFornecedor,
    listarProdutosFornecedor
} = require('./vinculos');
const {
    registrarMovimentacao,
    listarMovimentacoes
} = require('./movimentacoes');
const servidor = http.createServer((req, res) => {

    const arquivoPainel = Object.hasOwn(arquivosPainel, req.url)
        ? arquivosPainel[req.url] : null;
    if (req.method === 'GET' && arquivoPainel) {
        const [nome, tipo] = arquivoPainel;
        fs.readFile(path.join(__dirname, 'frontend', nome), (erro, conteudo) => {
            if (erro) {
                res.writeHead(503, {'Content-Type': 'text/plain; charset=utf-8'});
                return res.end('Interface indisponível. Execute npm run build.');
            }
            res.writeHead(200, {'Content-Type': tipo, 'Cache-Control': 'no-cache'});
            res.end(conteudo);
        });
        return;
    }

    if (autenticar(req, res)) return;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method === 'GET' && req.url === '/') {
        res.end(JSON.stringify({
            mensagem: 'Sistema de Controle de Estoque funcionando!'
        }));
    }

    else if (req.method === 'GET' && req.url === '/fornecedores') {
        res.end(JSON.stringify(listarFornecedores()));
    }
    else if (req.method === 'GET' &&
        /^\/fornecedores\/\d+$/.test(req.url)) {

        const id = Number(req.url.split('/')[2]);
        const fornecedor = buscarFornecedorPorId(id);

        if (!fornecedor) {
            res.statusCode = 404;
            return res.end(JSON.stringify({
                erro: 'Fornecedor não encontrado'
            }));
        }

        res.statusCode = 200;
        res.end(JSON.stringify(fornecedor));
    }

    else if (req.method === 'PUT' &&
        /^\/fornecedores\/\d+$/.test(req.url)) {

        const id = Number(req.url.split('/')[2]);
        let corpo = '';

        req.on('data', parte => {
            corpo += parte;
        });

        req.on('end', () => {
            try {
                const dados = JSON.parse(corpo);

                if (!buscarFornecedorPorId(id)) {
                    res.statusCode = 404;
                    return res.end(JSON.stringify({
                        erro: 'Fornecedor não encontrado'
                    }));
                }

                const campos = [
                    'nome_empresa',
                    'cnpj',
                    'endereco',
                    'telefone',
                    'email',
                    'contato_principal'
                ];

                if (campos.some(campo =>
                    typeof dados[campo] !== 'string' ||
                    !dados[campo].trim())) {

                    res.statusCode = 400;
                    return res.end(JSON.stringify({
                        erro: 'Todos os campos são obrigatórios'
                    }));
                }

                atualizarFornecedor(id, dados);

                res.statusCode = 200;
                res.end(JSON.stringify({
                    mensagem: 'Fornecedor atualizado com sucesso!'
                }));

            } catch (erro) {
                res.statusCode = 400;
                res.end(JSON.stringify({
                    erro: erro.message
                }));
            }
        });
    }

    else if (req.method === 'DELETE' &&
        /^\/fornecedores\/\d+$/.test(req.url)) {

        const id = Number(req.url.split('/')[2]);

        try {
            if (!buscarFornecedorPorId(id)) {
                res.statusCode = 404;
                return res.end(JSON.stringify({
                    erro: 'Fornecedor não encontrado'
                }));
            }

            const resultado = excluirFornecedor(id);

            if (Number(resultado.changes) === 0) {
                res.statusCode = 409;
                return res.end(JSON.stringify({
                    erro: 'Fornecedor vinculado a produtos'
                }));
            }

            res.statusCode = 200;
            res.end(JSON.stringify({
                mensagem: 'Fornecedor excluído com sucesso!'
            }));

        } catch (erro) {
            res.statusCode = 500;
            res.end(JSON.stringify({
                erro: 'Erro ao excluir fornecedor'
            }));
        }
    }
    else if (req.method === 'POST' && req.url === '/fornecedores') {

        let corpo = '';

        req.on('data', parte => {
            corpo += parte;
        });

        req.on('end', () => {
            try {
                const dados = JSON.parse(corpo);

                const campos = [
                    'nome_empresa',
                    'cnpj',
                    'endereco',
                    'telefone',
                    'email',
                    'contato_principal'
                ];

                if (!dados || campos.some(campo =>
                    typeof dados[campo] !== 'string' ||
                    !dados[campo].trim()
                )) {
                    res.statusCode = 400;
                    return res.end(JSON.stringify({
                        erro: 'Preencha todos os campos obrigatórios.'
                    }));
                }

                const resultado = cadastrarFornecedor(dados);

                res.statusCode = 201;

                res.end(JSON.stringify({
                    mensagem: 'Fornecedor cadastrado com sucesso!',
                    id: Number(resultado.lastInsertRowid)
                }));

            } catch (erro) {
                res.statusCode = 400;

                res.end(JSON.stringify({
                    erro: 'Não foi possível cadastrar o fornecedor. Verifique os dados e o CNPJ.'
                }));
            }
        });
    }

    else if (req.method === 'GET' && req.url === '/produtos') {
        res.statusCode = 200;
        res.end(JSON.stringify(listarProdutos()));
    }


    else if (req.method === 'GET' &&
        /^\/produtos\/(estoque-baixo|proximos-vencimento)(\?|$)/.test(req.url)) {

        const url = new URL(req.url, 'http://localhost:3000');
        const estoqueBaixo = url.pathname === '/produtos/estoque-baixo';
        const parametro = estoqueBaixo ? 'limite' : 'dias';
        const padrao = estoqueBaixo ? 10 : 30;
        const maximo = estoqueBaixo ? Number.MAX_SAFE_INTEGER : 3650;
        const valores = url.searchParams.getAll(parametro);
        const valor = valores.length ? Number(valores[0]) : padrao;

        if (valores.length > 1 ||
            (valores.length === 1 && !/^\d+$/.test(valores[0])) ||
            !Number.isSafeInteger(valor) || valor < 0 || valor > maximo) {
            res.statusCode = 400;
            return res.end(JSON.stringify({
                erro: 'O parâmetro ' + parametro +
                    ' deve ser um inteiro entre 0 e ' + maximo
            }));
        }

        try {
            const produtos = estoqueBaixo
                ? listarProdutosEstoqueBaixo(valor)
                : listarProdutosProximosVencimento(valor);
            res.statusCode = 200;
            res.end(JSON.stringify(produtos));
        } catch (erro) {
            res.statusCode = 500;
            res.end(JSON.stringify({
                erro: 'Não foi possível consultar os alertas de estoque'
            }));
        }
    }

    else if (req.method === 'POST' && req.url === '/produtos') {
        let body = '';

        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', () => {
            try {
                const dados = JSON.parse(body);

                if (!dados.nome || !dados.categoria) {
                    res.statusCode = 400;
                    return res.end(JSON.stringify({
                        erro: 'Nome e categoria são obrigatórios'
                    }));
                }

                if (dados.preco !== undefined &&
                    (typeof dados.preco !== 'number' ||
                        !Number.isFinite(dados.preco) ||
                        dados.preco < 0)) {

                    res.statusCode = 400;
                    return res.end(JSON.stringify({
                        erro: 'O preço deve ser um número maior ou igual a zero'
                    }));
                }
                if (dados.quantidade !== undefined &&
                    (!Number.isSafeInteger(dados.quantidade) || dados.quantidade < 0)) {
                    res.statusCode = 400;
                    return res.end(JSON.stringify({erro: 'Quantidade deve ser um inteiro não negativo'}));
                }
                const resultado = cadastrarProduto(dados);

                res.statusCode = 201;
                res.end(JSON.stringify({
                    mensagem: 'Produto cadastrado com sucesso!',
                    id: Number(resultado.lastInsertRowid)
                }));

            } catch (erro) {
                res.statusCode = 400;
                res.end(JSON.stringify({
                    erro: erro.message
                }));
            }
        });
    }

    else if (req.method === 'POST' && req.url === '/vinculos') {
        let body = '';

        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', () => {
            try {
                const dados = JSON.parse(body);

                vincularFornecedor(
                    dados.produto_id,
                    dados.fornecedor_id
                );

                res.statusCode = 201;

                res.end(JSON.stringify({
                    mensagem: 'Fornecedor vinculado com sucesso!'
                }));

            } catch (erro) {
                res.statusCode = 400;

                res.end(JSON.stringify({
                    erro: erro.message
                }));
            }
        });
    }

    else if (req.method === 'GET' && /^\/produtos\/\d+\/fornecedores$/.test(req.url)) {
        try {
            const produto_id = Number(req.url.split('/')[2]);

            const fornecedores = listarFornecedoresProduto(produto_id);

            res.end(JSON.stringify(fornecedores));

        } catch (erro) {
            res.statusCode = 400;

            res.end(JSON.stringify({
                erro: erro.message
            }));
        }
    }
    else if (req.method === 'DELETE' && /^\/vinculos\/\d+\/\d+$/.test(req.url)) {
        try {
            const [, , produto_id, fornecedor_id] = req.url.split('/');
            const resultado = desassociarFornecedor(Number(produto_id), Number(fornecedor_id));
            if (Number(resultado.changes) === 0) {
                res.statusCode = 404;
                return res.end(JSON.stringify({erro: 'Vínculo não encontrado'}));
            }
            res.end(JSON.stringify({mensagem: 'Vínculo removido com sucesso!'}));
        } catch (erro) {
            res.statusCode = 400;
            res.end(JSON.stringify({erro: 'Não foi possível remover o vínculo'}));
        }
    }

    else if (req.method === 'GET' && /^\/fornecedores\/\d+\/produtos$/.test(req.url)) {
        try {
            const fornecedor_id = Number(req.url.split('/')[2]);
            if (!buscarFornecedorPorId(fornecedor_id)) {
                res.statusCode = 404;
                return res.end(JSON.stringify({erro: 'Fornecedor não encontrado'}));
            }
            res.end(JSON.stringify(listarProdutosFornecedor(fornecedor_id)));
        } catch (erro) {
            res.statusCode = 500;
            res.end(JSON.stringify({erro: 'Não foi possível consultar os produtos'}));
        }
    }

    else if (req.method === 'GET' && req.url === '/lotes') {
        res.end(JSON.stringify(listarLotes()));
    }

    else if (req.method === 'GET' && /^\/produtos\/\d+\/lotes$/.test(req.url)) {
        const id = Number(req.url.split('/')[2]);
        if (!buscarProdutoPorId(id)) {
            res.statusCode = 404;
            return res.end(JSON.stringify({erro: 'Produto não encontrado'}));
        }
        res.end(JSON.stringify(listarLotes(id)));
    }

    else if (req.method === 'GET' && /^\/lotes\/proximos-vencimento(\?|$)/.test(req.url)) {
        const valores = new URL(req.url, 'http://localhost:3000').searchParams.getAll('dias');
        const dias = valores.length ? Number(valores[0]) : 30;
        if (valores.length > 1 || (valores.length && !/^\d+$/.test(valores[0])) ||
            !Number.isSafeInteger(dias) || dias < 0 || dias > 3650) {
            res.statusCode = 400;
            return res.end(JSON.stringify({erro: 'O parâmetro dias deve ser um inteiro de 0 a 3650.'}));
        }
        res.end(JSON.stringify(lotesProximosVencimento(dias)));
    }

    else if (req.method === 'GET' && req.url === '/lotes/vencidos') {
        res.end(JSON.stringify(lotesVencidos()));
    }

    else if (req.method === 'POST' && req.url === '/lotes') {
        const partes = [];
        let tamanho = 0;
        let encerrado = false;
        req.on('data', parte => {
            tamanho += parte.length;
            if (tamanho > 16384 && !encerrado) {
                encerrado = true;
                res.statusCode = 413;
                res.end(JSON.stringify({erro: 'Requisição muito grande'}));
            } else if (!encerrado) partes.push(parte);
        });
        req.on('end', () => {
            if (encerrado) return;
            try {
                const resultado = cadastrarLote(JSON.parse(Buffer.concat(partes).toString('utf8')));
                res.statusCode = 201;
                res.end(JSON.stringify(resultado));
            } catch (erro) {
                res.statusCode = 400;
                res.end(JSON.stringify({erro: erro.message}));
            }
        });
    }

    else if (req.method === 'GET' && req.url === '/movimentacoes') {
        try {
            const movimentacoes = listarMovimentacoes();

            res.end(JSON.stringify(movimentacoes));
        } catch (erro) {
            res.statusCode = 500;

            res.end(JSON.stringify({
                erro: erro.message
            }));
        }
    }

    else if (req.method === 'POST' && req.url === '/movimentacoes') {
        let body = '';

        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', () => {
            try {
                const dados = JSON.parse(body);

                registrarMovimentacao(dados);

                res.statusCode = 201;

                res.end(JSON.stringify({
                    mensagem: 'Movimentação registrada com sucesso!'
                }));
            } catch (erro) {
                res.statusCode = 400;

                res.end(JSON.stringify({
                    erro: erro.message
                }));
            }
        });
    }
    else if (req.method === 'GET' &&
        req.url.startsWith('/produtos/pesquisa?')) {

        const url = new URL(req.url, 'http://localhost:3000');
        const nome = url.searchParams.get('nome') || '';

        res.end(JSON.stringify(pesquisarProdutos(nome)));
    }

    else if (req.method === 'GET' &&
        req.url.startsWith('/produtos/codigo/')) {

        const codigo = decodeURIComponent(req.url.split('/')[3]);
        const produto = buscarProdutoPorCodigo(codigo);

        if (!produto) {
            res.statusCode = 404;
            res.end(JSON.stringify({
                erro: 'Produto não encontrado'
            }));
        } else {
            res.end(JSON.stringify(produto));
        }
    }

    else if (req.method === 'GET' &&
        /^\/produtos\/\d+$/.test(req.url)) {

        const id = Number(req.url.split('/')[2]);
        const produto = buscarProdutoPorId(id);

        if (!produto) {
            res.statusCode = 404;
            res.end(JSON.stringify({
                erro: 'Produto não encontrado'
            }));
        } else {
            res.end(JSON.stringify(produto));
        }
    }
    else if (req.method === 'PUT' &&
        /^\/produtos\/\d+$/.test(req.url)) {

        const id = Number(req.url.split('/')[2]);

        let body = '';

        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', () => {
            let dados;

            try {
                dados = JSON.parse(body);
            } catch (erro) {
                res.statusCode = 400;
                return res.end(JSON.stringify({
                    erro: 'JSON inválido'
                }));
            }

            if (!dados || typeof dados.nome !== 'string' ||
                !dados.nome.trim()) {

                res.statusCode = 400;
                return res.end(JSON.stringify({
                    erro: 'O nome do produto é obrigatório'
                }));
            }

            try {
                const produto = buscarProdutoPorId(id);

                if (!produto) {
                    res.statusCode = 404;
                    return res.end(JSON.stringify({
                        erro: 'Produto não encontrado'
                    }));
                }

                if (dados.preco !== undefined &&
                    (typeof dados.preco !== 'number' ||
                        !Number.isFinite(dados.preco) ||
                        dados.preco < 0)) {

                    res.statusCode = 400;
                    return res.end(JSON.stringify({
                        erro: 'O preço deve ser um número maior ou igual a zero'
                    }));
                }

                atualizarProduto(id, dados);

                res.statusCode = 200;
                res.end(JSON.stringify({
                    mensagem: 'Produto atualizado com sucesso!'
                }));

            } catch (erro) {
                res.statusCode = 500;
                res.end(JSON.stringify({
                    erro: 'Erro ao atualizar produto'
                }));
            }
        });
    }
    else if (
        req.method === 'PATCH' &&
        /^\/produtos\/\d+\/desativar$/.test(req.url)
    ) {
        const id = Number(req.url.split('/')[2]);

        try {
            const resultado = desativarProduto(id);

            if (resultado.changes === 0) {
                res.statusCode = 404;
                res.end(JSON.stringify({
                    erro: 'Produto não encontrado'
                }));
            } else {
                res.statusCode = 200;
                res.end(JSON.stringify({
                    mensagem: 'Produto desativado com sucesso!'
                }));
            }
        } catch (erro) {
            res.statusCode = 500;
            res.end(JSON.stringify({
                erro: 'Erro ao desativar produto'
            }));
        }
    }

    else if (
        req.method === 'PATCH' &&
        /^\/produtos\/\d+\/reativar$/.test(req.url)
    ) {
        const id = Number(req.url.split('/')[2]);

        try {
            const resultado = reativarProduto(id);

            if (resultado.changes === 0) {
                res.statusCode = 404;
                res.end(JSON.stringify({
                    erro: 'Produto não encontrado'
                }));
            } else {
                res.statusCode = 200;
                res.end(JSON.stringify({
                    mensagem: 'Produto reativado com sucesso!'
                }));
            }
        } catch (erro) {
            res.statusCode = 500;
            res.end(JSON.stringify({
                erro: 'Erro ao reativar produto'
            }));
        }
    }
    else {
        res.statusCode = 404;

        res.end(JSON.stringify({
            erro: 'Rota não encontrada'
        }));
    }
});

const PORT = process.env.PORT || 3000;

servidor.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});
