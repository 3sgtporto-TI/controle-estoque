const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {DatabaseSync}=require('node:sqlite');
const root=path.join(__dirname,'..');

async function server(t,migrar=false){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'estoque-lotes-'));
 for(const f of ['app.js','auth.js','database.js','produtos.js','fornecedores.js','vinculos.js','movimentacoes.js','lotes.js'])fs.copyFileSync(path.join(root,f),path.join(dir,f));
 if(migrar){
   const db=new DatabaseSync(path.join(dir,'estoque.db'));
   db.exec(`CREATE TABLE produtos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, codigo_barras TEXT UNIQUE, descricao TEXT NOT NULL, preco REAL NOT NULL DEFAULT 0, quantidade INTEGER DEFAULT 0, categoria TEXT NOT NULL, data_validade TEXT, imagem TEXT, ativo INTEGER NOT NULL DEFAULT 1);
     INSERT INTO produtos (id,nome,descricao,quantidade,categoria) VALUES (1,'Produto anterior','Teste',25,'Alimentos');
     CREATE TABLE movimentacoes (id INTEGER PRIMARY KEY, produto_id INTEGER NOT NULL REFERENCES produtos(id), tipo TEXT NOT NULL, quantidade INTEGER NOT NULL, observacao TEXT, data_hora DATETIME DEFAULT CURRENT_TIMESTAMP);
     INSERT INTO movimentacoes (id,produto_id,tipo,quantidade) VALUES (1,1,'entrada',25);`);
   db.close();
 }
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const child=spawn(process.execPath,['app.js'],{cwd:dir,env:{...process.env,PORT:String(port),ESTOQUE_AUTH_MODE:'demo',ESTOQUE_ADMIN_PASSWORD:''},stdio:['ignore','pipe','pipe']});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit')}fs.rmSync(dir,{recursive:true,force:true})});
 const base='http://127.0.0.1:'+port;
 for(let i=0;i<100;i++){try{if((await fetch(base)).ok)return base}catch{}if(child.exitCode!==null)throw new Error('Servidor encerrou');await new Promise(r=>setTimeout(r,30))}
 throw new Error('Servidor indisponível');
}
async function req(base,route,method='GET',data){const r=await fetch(base+route,{method,headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});return {status:r.status,result:await r.json()}}
const data=d=>new Date(Date.now()-3*3600000+d*86400000).toISOString().slice(0,10);
test('migração preserva produtos, saldos e histórico anteriores',async t=>{
 const b=await server(t,true);
 assert.equal((await req(b,'/produtos/1')).result.quantidade,25);
 assert.equal((await req(b,'/movimentacoes')).result[0].quantidade,25);
 assert.deepEqual((await req(b,'/lotes')).result,[]);
 const l=await req(b,'/lotes','POST',{produto_id:1,codigo:'LEGADO',data_validade:data(20),quantidade:5,origem:'saldo'});
 assert.equal(l.status,201);assert.equal((await req(b,'/produtos/1')).result.quantidade,25);
 assert.equal((await req(b,'/movimentacoes')).result.length,1);
});
test('lotes, saldo sem lote, filtros, saída e rollback',async t=>{
 const b=await server(t);
 const prod=await req(b,'/produtos','POST',{nome:'Teste',categoria:'Alimentos',descricao:'Fictício',quantidade:10,data_validade:data(5)});
 assert.equal(prod.status,201);const id=prod.result.id;
 const lot=(codigo,quantidade,dias,origem='entrada')=>req(b,'/lotes','POST',{produto_id:id,codigo,quantidade,data_validade:data(dias),origem});
 const balance=async()=> (await req(b,'/produtos/'+id)).result.quantidade;
 const movement=(quantidade,extra={})=>req(b,'/movimentacoes','POST',{produto_id:id,tipo:'saida',quantidade,...extra});
 const a=await lot('FUTURO',6,20);assert.equal(a.status,201);assert.equal(await balance(),16);
 const c=await lot('HOJE',4,0,'saldo');assert.equal(c.status,201);assert.equal(await balance(),16);
 const v=await lot('VENCIDO',3,-1,'saldo');assert.equal(v.status,201);assert.equal(await balance(),16);
 assert.equal((await lot('DUPLICADO SALDO',4,5,'saldo')).status,400);
 assert.equal((await lot('FUTURO',1,5)).status,400);assert.equal((await lot('EXPIRADO-NOVA-ENTRADA',1,-1)).status,400);assert.equal(await balance(),16);
 assert.equal((await req(b,'/lotes','POST',{produto_id:id,codigo:'INVALIDO',quantidade:2,data_validade:'2027-02-30'})).status,400);
 assert.deepEqual((await req(b,'/lotes/proximos-vencimento?dias=30')).result.map(x=>x.codigo),['HOJE','FUTURO']);
 assert.deepEqual((await req(b,'/lotes/proximos-vencimento?dias=0')).result.map(x=>x.codigo),['HOJE']);
 assert.deepEqual((await req(b,'/lotes/vencidos')).result.map(x=>x.codigo),['VENCIDO']);
 assert.equal((await req(b,'/lotes/proximos-vencimento?dias=-1')).status,400);
 assert.equal((await movement(4)).status,400);
 assert.equal((await movement(5,{lote_id:c.result.id,motivo:'venda'})).status,400);
 assert.equal((await movement(1,{lote_id:v.result.id,motivo:'venda'})).status,400);
 assert.equal((await movement(1,{lote_id:v.result.id,motivo:'perda'})).status,400);
 assert.equal(await balance(),16);
 assert.equal((await movement(2,{lote_id:c.result.id,motivo:'venda'})).status,201);
 assert.equal((await movement(3,{lote_id:v.result.id,motivo:'descarte',observacao:'Vencido'})).status,201);
 assert.equal((await movement(3)).status,201);
 assert.equal(await balance(),8);
 assert.deepEqual((await req(b,'/lotes/vencidos')).result,[]);
 assert.equal((await req(b,'/produtos/proximos-vencimento?dias=30')).result.length,0); // todo o saldo restante está em lotes
 const lotes=(await req(b,'/produtos/'+id+'/lotes')).result;
 assert.equal(lotes.reduce((s,l)=>s+l.quantidade,0),8);
 const historico=(await req(b,'/movimentacoes')).result;
 assert.equal(historico.find(x=>x.motivo==='descarte').codigo_lote,'VENCIDO');
 assert.equal(historico.filter(x=>x.tipo==='entrada'&&x.codigo_lote==='FUTURO').length,1);
 assert.equal((await req(b,'/produtos/estoque-baixo?limite=10')).result[0].quantidade,8);
});
