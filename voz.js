// Entende frases faladas em português e devolve os campos do lançamento.
// Ex.: "Meu assessor, gastei R$ 500,00 abastecendo o carro" ->
//      {type:'out', amount:50000, cat:'Transporte', desc:'Abastecendo o carro'}
(function(root){
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');

const NUM={zero:0,um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,
  catorze:14,quatorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,vinte:20,trinta:30,quarenta:40,cinquenta:50,
  sessenta:60,setenta:70,oitenta:80,noventa:90,cem:100,cento:100,duzentos:200,duzentas:200,trezentos:300,trezentas:300,
  quatrocentos:400,quatrocentas:400,quinhentos:500,quinhentas:500,seiscentos:600,seiscentas:600,setecentos:700,setecentas:700,
  oitocentos:800,oitocentas:800,novecentos:900,novecentas:900};

// "dois mil e trezentos" -> 2300 ; aceita dígitos misturados ("2 mil e 300")
function words2num(tokens){
  let total=0,cur=0,any=false;
  for(const t of tokens){
    if(t==='e')continue;
    if(t==='mil'){total+=(cur||1)*1000;cur=0;any=true;continue}
    if(/^\d+$/.test(t)){cur+=+t;any=true;continue}
    if(t in NUM){cur+=NUM[t];any=true;continue}
    return null;
  }
  return any?total+cur:null;
}
// número escrito com dígitos: 500 | 500,00 | 1.500,50 | 1500.5 | 45,9
function digits2cents(s){
  s=s.replace(/\s/g,'');
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  const v=Math.round(parseFloat(s)*100);return v>0?v:null;
}

const NUMW='(?:\\d+|'+Object.keys(NUM).join('|')+'|mil)';
const SEQ=NUMW+'(?:\\s+(?:e\\s+)?'+NUMW+')*';

function findAmount(t){
  // 1) R$ 1.500,00 / 1.500,00 reais / 45,90
  let m=t.match(/r\$\s*(\d[\d.]*(?:,\d{1,2})?)/)||t.match(/(\d[\d.]*,\d{1,2})/)||t.match(/\b(\d{1,3}(?:\.\d{3})+)\b/);
  if(m){let c=digits2cents(m[1]);
    // "... reais e 50 centavos"
    const ce=t.slice(m.index+m[0].length).match(new RegExp('^\\s*(?:reais|real)?\\s*e\\s+('+SEQ+')\\s+centavos?'));
    if(ce){const n=words2num(ce[1].split(/\s+/));if(n!=null&&n<100)c+=n;return {cents:c,raw:m[0]+ce[0]}}
    if(c)return {cents:c,raw:m[0]};}
  // 2) por extenso ou "2 mil e 300 reais", "trinta reais e cinquenta centavos"
  m=t.match(new RegExp('\\b('+SEQ+')\\s+(?:reais|real|conto|contos|pila|pilas)(?:\\s+e\\s+('+SEQ+')\\s+centavos?)?'));
  if(m){const r=words2num(m[1].split(/\s+/));if(r){let c=r*100;
    if(m[2]){const n=words2num(m[2].split(/\s+/));if(n!=null&&n<100)c+=n}
    return {cents:c,raw:m[0]}}}
  // 3) "50 centavos"
  m=t.match(new RegExp('\\b('+SEQ+')\\s+centavos?'));
  if(m){const n=words2num(m[1].split(/\s+/));if(n)return {cents:n,raw:m[0]}}
  // 4) qualquer número solto (o maior "mil" etc.)
  m=t.match(new RegExp('\\b('+SEQ+')\\b'));
  if(m){const raw=m[1];
    if(/^\d[\d.]*$/.test(raw)){const c=digits2cents(raw);if(c)return {cents:c,raw}}
    const n=words2num(raw.split(/\s+/));if(n)return {cents:n*100,raw}}
  return null;
}

const IN_WORDS=/\b(recebi|ganhei|entrou|entraram|caiu|cairam|vendi|me pagaram|me pagou|recebimento|salario|reembolso|reembolsaram|rendeu|rendimento|deposito|depositaram|pix recebido|freela|freelance|comissao|bonus|decimo terceiro|13o)\b/;
const OUT_WORDS=/\b(gastei|paguei|comprei|torrei|saiu|sairam|pagar|paguei|gasto|despesa|conta de|abasteci|almocei|jantei)\b/;

const CAT_OUT=[
  ['Transporte',/\b(gasolina|combustivel|abastec\w*|posto|etanol|alcool|diesel|uber|99|taxi|onibus|metro|passagem|estacionamento|pedagio|carro|moto|oficina|mecanico|ipva|bicicleta|patinete|trem)\b/],
  ['Mercado',/\b(mercado|supermercado|feira|hortifruti|atacad\w*|acougue|padaria|sacolao)\b/],
  ['Alimentação',/\b(almoc\w*|janta\w*|jantei|cafe|lanche\w*|pipocas?|doces?|chocolate|salgad\w*|restaurante|ifood|pizza|hamburguer|comida|comi|lanchonete|sorvete|acai|marmita|delivery|bar|cerveja|bebida)\b/],
  ['Moradia',/\b(aluguel|condominio|iptu|casa|apartamento|reforma|moveis?|faxina|diarista)\b/],
  ['Contas',/\b(luz|energia|agua|internet|celular|telefone|gas|conta|fatura|netflix|spotify|assinatura|streaming|plano|tarifa|seguro)\b/],
  ['Saúde',/\b(farmacia|remedio\w*|medic\w*|consulta|dentista|exame|hospital|plano de saude|academia|psicolog\w*|terapia)\b/],
  ['Lazer',/\b(cinema|show|festa|viagem|passeio|jogo|ingresso|balada|hotel|praia|role)\b/],
  ['Compras',/\b(roupa\w*|tenis|sapato|shopping|presente|loja|amazon|shopee|mercado livre|eletronico|celular novo|perfume|maquiagem)\b/],
  ['Educação',/\b(curso|faculdade|escola|livro\w*|mensalidade|material escolar|aula\w*|apostila)\b/]];
const CAT_IN=[
  ['Salário',/\b(salario|pagamento do trabalho|holerite|decimo terceiro|13o|ferias)\b/],
  ['Vendas',/\b(vendi|venda\w*)\b/],
  ['Reembolso',/\b(reembols\w*|devolu\w*|estorno|ressarc\w*)\b/],
  ['Investimentos',/\b(rend\w*|investiment\w*|dividend\w*|juros|cdb|tesouro|poupanca)\b/],
  ['Extra',/\b(freela\w*|extra|bico|comissao|bonus|presente|premio)\b/]];

const PAY=[['Pix',/\bpix\b/],['Crédito',/\b(credito|cartao de credito|no cartao|parcel\w*)\b/],['Débito',/\b(debito|cartao de debito)\b/],
  ['Dinheiro',/\b(dinheiro|em especie|cash)\b/],['Boleto',/\bboleto\b/]];

const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());

// Deixa só o essencial da fala: "com pipocas, não sei o quê" -> "pipocas"
function resumir(s){
  s=' '+s.replace(/[.!?;:]/g,' , ')+' ';
  // corta no primeiro "enchimento" (o que vem depois costuma ser conversa)
  s=s.split(/,|\b(?:nao sei (?:o que|oque|o que la|direito|bem)|sei la|tipo assim|alguma coisa|qualquer coisa|e tal|essas coisas|esses negocios|um negocio|entendeu|sabe|porque|pois|so que|mas|que eu|que a gente|que nos|pra mim|pra gente|pra nos|aquela coisa|ne)\b/)
    .map(x=>x&&x.trim()).find(x=>x&&/[a-z]{3}/.test(x.replace(/\b(com|no|na|em|de|do|da|pra|para|o|a|um|uma|e)\b/g,'')))||'';
  s=' '+s+' ';
  // frases de moldura
  s=s.replace(/\b(eu\s+)?(tenho|temos|tem|tenho que|temos que|preciso|precisamos|vou|vamos|quero|queria)\s+(que\s+)?(pagar|cadastrar|anotar|lancar|colocar|por)?\b/g,' ')
     .replace(/\b(a|uma|essa|minha|nossa)?\s*conta\s+(do|da|de|dos|das)\b/g,' ')
     .replace(/\b(para|pra|a)\s+pagar\b/g,' ').replace(/\b(que\s+)?vence\b/g,' ')
     .replace(/\b(sao|e|com)?\s*(as\s+)?(parcelas?|prestac\w*)\s+de\b/g,' ')
     .replace(/\b(no\s+)?valor\s+de\b|\breferente\s+(a|ao|a os)\b/g,' ')
     .replace(/\b(ai|tipo|entao|la|ali|aqui|rapidinho|so|ja|tambem|mesmo|agora|hoje|umas?|uns|algumas?|algum|coisas?|negocio|basicamente|praticamente|tipo)\b/g,' ')
     .replace(/\s+/g,' ').trim()
     .replace(/^((com|no|na|nos|nas|em|de|do|da|dos|das|pra|para|pro|por|um|uma|o|a|os|as|e|reais|real|que)\s+)+/,'')
     .replace(/(\s+(com|no|na|nos|nas|em|de|do|da|dos|das|pra|para|por|e|reais|real|que|o|a|os|as))+$/,'').trim();
  // no máximo 4 palavras; se passar, corta antes de uma nova oração
  let w=s.split(' ').filter(Boolean);
  if(w.length>4){const i=w.findIndex((x,j)=>j>=1&&/^(que|quando|pra|para|e|porque|com|pois)$/.test(x));if(i>0)w=w.slice(0,i);if(w.length>4)w=w.slice(0,4)}
  return w.join(' ').replace(/(\s+(com|no|na|em|de|do|da|pra|para|por|e|o|a))+$/,'');
}

function parse(text,now){
  now=now||new Date();
  const orig=String(text||'').trim();
  let t=norm(orig).replace(/[!?;]/g,' ').replace(/\s+/g,' ');
  // tira o nome de chamada
  t=t.replace(/^\s*(ei|oi|ola|e ai)?[\s,]*(meu\s+)?assessor[\s,.:]*/,'');
  const res={text:orig};
  const amt=findAmount(t);
  if(amt){res.amount=amt.cents}
  const isIn=IN_WORDS.test(t)&&!/\b(gastei|paguei|comprei)\b/.test(t);
  res.type=isIn?'in':'out';
  for(const [c,re] of (isIn?CAT_IN:CAT_OUT))if(re.test(t)){res.cat=c;break}
  for(const [p,re] of PAY)if(re.test(t)){res.pay=p;break}
  const d=new Date(now);
  if(/\banteontem\b/.test(t)){d.setDate(d.getDate()-2);res.date=iso(d)}
  else if(/\bontem\b/.test(t)){d.setDate(d.getDate()-1);res.date=iso(d)}
  else{const dm=t.match(/\bdia (\d{1,2})\b/);if(dm&&+dm[1]>=1&&+dm[1]<=31){const x=new Date(now.getFullYear(),now.getMonth(),+dm[1]);if(x>now)x.setMonth(x.getMonth()-1);res.date=iso(x)}}
  // descrição: só o essencial (sem valor, verbos, enchimento)
  let s=t;
  if(amt)s=s.replace(amt.raw,' ');
  s=s.replace(/\br\$\s*/g,' ')
    .replace(/\b(hoje|ontem|anteontem|dia \d{1,2}|agora|agorinha)\b/g,' ')
    .replace(/\b(no|na|pelo|pela|com|em|de|via)\s+(pix|debito|credito|cartao de credito|cartao de debito|cartao|dinheiro|boleto)\b/g,' ')
    .replace(/\b(pix|debito|credito)\b/g,' ')
    .replace(/^\s*(eu\s+)?(gastei|paguei|comprei|torrei|recebi|ganhei|entrou|entraram|caiu|vendi|me pagaram|me pagou|foi|foram|saiu|deu)\b/,' ')
    .replace(/\s+/g,' ').trim()
    .replace(/^((com|no|na|nos|nas|em|de|do|da|pra|para|pro|por|um|uma|o|a|os|as|e|reais|real)\s+)+/,'')
    .replace(/(\s+(com|no|na|em|de|do|da|pra|para|por|e|reais|real))+$/,'').trim();
  s=resumir(s).replace(/^(abasteci|abastecendo|abastecer)\b.*/,'combustível');
  if(s){
    // recupera acentos da frase original quando possível
    const words=orig.split(/\s+/);const map={};words.forEach(w=>{const k=norm(w).replace(/[^a-z0-9]/g,'');if(k&&!map[k])map[k]=w.replace(/[.,!?;:]+$/,'')});
    s=s.split(' ').map(w=>map[w]&&norm(map[w])===w?map[w]:w).join(' ');
    res.desc=(s.charAt(0).toUpperCase()+s.slice(1)).slice(0,80);
  }
  return res;
}
root.parseFala=parse;
if(typeof module!=='undefined')module.exports=parse;
})(typeof window!=='undefined'?window:globalThis);
