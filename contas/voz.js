// Entende frases faladas sobre contas da casa (cadastrar ou quitar).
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

const MESES=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const numOf=s=>{s=s.trim();if(/^\d+$/.test(s))return +s;const n=words2num(s.split(/\s+/));return n};
// apelidos falados -> nome da sugestão
const ALIAS=[[/\b(parcelas?|prestac\w*|financ\w*)\b.*\b(carro|moto|veiculo)\b|\b(carro|moto|veiculo)\b.*\b(parcelas?|prestac\w*|financ\w*)\b/,'Financiamento do carro'],[/\b(luz|energia|conta de luz|enel|cemig|copel|light|celesc|cpfl)\b/,'Energia elétrica'],[/\b(agua|sabesp|saneamento|esgoto)\b/,'Água e esgoto'],
 [/\b(internet|wi-?fi|banda larga|fibra)\b/,'Internet'],[/\b(celular|telefone|plano do celular)\b/,'Celular'],[/\bgas\b/,'Gás'],
 [/\b(fatura|cartao)\b/,'Fatura do cartão'],[/\b(plano de saude|convenio|unimed|amil|bradesco saude|sulamerica|hapvida)\b/,'Plano de saúde'],
 [/\b(dentista|odonto\w*)\b/,'Plano odontológico'],[/\b(netflix|disney|hbo|max|prime video|globoplay|streaming)\b/,'Streaming'],[/\b(spotify|deezer|musica)\b/,'Música'],
 [/\b(icloud|google one|armazenamento)\b/,'iCloud / armazenamento'],[/\b(imposto de renda|irpf|leao)\b/,'Imposto de Renda'],[/\b(das|mei)\b/,'DAS do MEI'],
 [/\b(faxina|faxineira|diarista)\b/,'Diarista'],[/\b(condominio)\b/,'Condomínio'],[/\b(aluguel)\b/,'Aluguel'],[/\b(academia|smart fit|crossfit)\b/,'Academia'],
 [/\b(financiamento (do|da) (casa|apartamento|apto|imovel))\b/,'Financiamento do imóvel'],[/\b(financiamento (do|da) (carro|moto|veiculo))\b/,'Financiamento do carro'],
 [/\b(seguro (do|da) (carro|moto|veiculo)|seguro auto)\b/,'Seguro do carro'],[/\b(seguro (da|de) (casa|residencia)|seguro residencial)\b/,'Seguro residencial'],
 [/\b(pedagio|sem parar|tag)\b/,'Pedágio / tag'],[/\b(revisao|manutencao do carro)\b/,'Revisão do carro'],[/\b(racao)\b/,'Ração'],[/\b(veterinario|plano do pet)\b/,'Plano do pet']];
const STOP=new Set('o a os as de do da dos das e em no na nos nas um uma uns umas pra para por com que eu meu minha nosso nossa todo toda todos cada mes meses ano vez vezes dia reais real r conta contas paguei quitei ja foi pago paga pagar pagamos vence vencimento cadastra cadastrar cadastre coloca colocar coloque adiciona adicionar anota anotar tenho temos mais ou menos cerca aproximadamente parcela parcelas faltam restam sempre ai'.split(' '));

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

// contas: lista [{id,nome}]; sug: [{nome,cat,rep,par,mes,var,kind}]; now: Date
function parse(text,{now=new Date(),sug=[],contas=[],p1='',p2=''}={}){
  let t=' '+norm(text).replace(/[.,!?;:](?!\d)/g,' ').replace(/\s+/g,' ')+' ';
  t=t.replace(/\b(ok |ei |oi )?(meu )?assessor\b/g,' ');
  const r={};
  // quitar?
  r.quitar=/\b(paguei|quitei|quitamos|pagamos|ja pago|ja paga|foi paga|foi pago|ta paga|esta paga|recebi|recebemos|caiu o|caiu a|marca como paga?|marcar como paga?|da baixa|dar baixa|baixa n[ao])\b/.test(t);
  if(/\b(ontem)\b/.test(t)){const d=new Date(now);d.setDate(d.getDate()-1);r.dataPg=d}
  r.anoQueVem=/\bano que vem|proximo ano\b/.test(t);
  // intervalo de meses: "de janeiro a outubro" = começa em janeiro, 10 parcelas
  const rg=t.match(new RegExp('\\b(?:de|desde|entre)\\s+('+MESES.join('|')+')\\s+(?:a|ate|e|para)\\s+('+MESES.join('|')+')\\b'));
  if(rg){const a=MESES.indexOf(rg[1])+1,b=MESES.indexOf(rg[2])+1;r.mes=a;r.par=((b-a+12)%12)+1;r.parcelado=r.par>1;r.intervalo=true;t=t.replace(rg[0],' ')}
  // mês
  const mm=t.match(new RegExp('\\b(?:em|de|no mes de|todo|a partir de|comeca em|comecando em)?\\s*('+MESES.join('|')+')\\b'));
  if(mm&&!r.mes){r.mes=MESES.indexOf(mm[1])+1;t=t.replace(mm[0],' ')}
  // dia
  const DPRE='\\b(?:todo |no |vence |vencimento |com vencimento |que vence )?dia ';
  const dm=t.match(new RegExp(DPRE+'(\\d{1,2})\\b'))||t.match(new RegExp(DPRE+'('+SEQ.split('\\d+|').join('')+')\\b'));
  if(dm){const n=numOf(dm[1]);if(n>=1&&n<=31){r.dia=n;t=t.replace(dm[0],' ')}}
  // parcelas
  let pm=t.match(new RegExp('\\b(?:faltam|restam|falta|resta)\\s+('+SEQ+')\\s+(?:parcelas?|meses|prestacoes)\\b'));
  if(pm){r.par=numOf(pm[1]);r.parcelado=true;t=t.replace(pm[0],' ')}
  else if(!r.intervalo&&(pm=t.match(new RegExp('\\b(?:por|durante|de|sao|serao)\\s+('+SEQ+')\\s+meses\\b')))){const n=numOf(pm[1]);if(n>1&&n<=480){r.par=n;r.parcelado=true;t=t.replace(pm[0],' ')}}
  else if(!r.intervalo){pm=t.match(new RegExp('\\b(?:em|de|parcelad[oa] em)\\s+('+SEQ+')\\s*(?:vezes|x|parcelas?|prestacoes)\\b'))||t.match(new RegExp('\\b('+SEQ+')\\s*(?:x|parcelas|prestacoes)\\b'))||t.match(/\b(\d+)x\b/);
    if(pm){const n=numOf(pm[1]);if(n>1&&n<=480){r.par=n;r.parcelado=true;t=t.replace(pm[0],' ')}}}
  // repetição
  const REP=[[/\b(todo ano|todos os anos|anual|anualmente|por ano|uma vez por ano|1 vez por ano)\b/,12],[/\b(semestral|a cada (6|seis) meses|de (6|seis) em (6|seis) meses)\b/,6],
    [/\b(trimestral|a cada (3|tres) meses|de (3|tres) em (3|tres) meses)\b/,3],[/\b(bimestral|a cada (2|dois) meses|de (2|dois) em (2|dois) meses)\b/,2],
    [/\b(todo mes|todos os meses|mensal|mensalmente|por mes)\b/,1],[/\b(so (esse|este|nesse|neste) mes|uma vez so|so uma vez|unica|avulsa|nao repete)\b/,0]];
  for(const [re,v] of REP){const m=t.match(re);if(m){r.rep=v;t=t.replace(m[0],' ');break}}
  r.var=/\b(mais ou menos|em media|cerca de|uns|umas|aproximadamente|varia|variavel|por volta de)\b/.test(t);
  r.auto=/\bdebito automatico\b/.test(t);
  // quem paga
  // quem paga: nome da pessoa 1, da pessoa 2 ou casal (as duas juntas também contam como casal)
  const nm=x=>x?norm(x).split(' ')[0].replace(/[^a-z0-9]/g,''):'';
  const n1=nm(p1),n2=nm(p2),PESS='(?:(?:do|da|de|pro|pra|para|pela|pelo|o|a|e)\\s+)?';
  const reCasal=/\b((d?o )?casal|nos dois|nos duas|os dois|as duas|a gente|em conjunto|conjunt[oa]|juntos|dividid[oa]|meio a meio|dos dois|das duas)\b/;
  const re1=n1?new RegExp('\\b'+PESS+n1+'(?:\\s+(?:que\\s+)?paga)?\\b'):null,re2=n2?new RegExp('\\b'+PESS+n2+'(?:\\s+(?:que\\s+)?paga)?\\b'):null;
  const h1=(re1&&re1.test(t))||/\b(eu pago|eu que pago|minha conta|por minha conta|fica comigo|sou eu|minha|meu)\b/.test(t),h2=re2&&re2.test(t);
  if(reCasal.test(t)||(h1&&h2&&re1&&re1.test(t)))r.who='casal';else if(h2)r.who='p2';else if(h1)r.who='p1';
  t=t.replace(new RegExp(reCasal.source,'g'),' ');if(re1)t=t.replace(new RegExp(re1.source,'g'),' ');if(re2)t=t.replace(new RegExp(re2.source,'g'),' ');
  t=t.replace(/\b(eu pago|eu que pago|por minha conta|fica comigo|meio a meio|debito automatico|mais ou menos|em media|cerca de|aproximadamente|por volta de)\b/g,' ');
  // valor
  const a=findAmount(t);if(a){r.valor=a.cents;t=t.replace(a.raw,' ')}
  // conta existente (para quitar) ou sugestão
  const nt=t;
  let alias=null;for(const [re,n] of ALIAS)if(re.test(nt)){alias=n;break}
  if(!alias&&ALIAS[0][0].test(norm(text)))alias=ALIAS[0][1];
  const words=s=>norm(s).split(/[^a-z0-9]+/).filter(w=>w&&!STOP.has(w));
  const tw=new Set(words(nt));
  const score=nome=>{if(alias&&norm(alias)===norm(nome))return 2;const w=words(nome);if(!w.length||!tw.size)return 0;let h=0;w.forEach(x=>{if(tw.has(x)||[...tw].some(y=>y.length>3&&(y.startsWith(x)||x.startsWith(y))))h++});
    const P=h/w.length,Rc=h/tw.size;return P&&Rc?2*P*Rc/(P+Rc):0};
  let best=null,bs=0;for(const c of contas){const s=score(c.nome);if(s>bs){bs=s;best=c}}
  if(best&&bs>=0.6)r.conta=best.id;
  let sb=null,ss=0;for(const s of sug){const v=(alias&&s.nome===alias)?2:score(s.nome);if(v>ss){ss=v;sb=s}}
  if(sb&&(ss>=2||ss>=0.6&&words(sb.nome).every(x=>tw.has(x))))r.sug=sb;
  // nome: sugestão + "do X" (carro/casa), ou o que sobrou da frase
  const rest=[...tw].filter(w=>!/^\d+$/.test(w));
  if(r.sug){r.nome=r.sug.nome;
    const bm=nt.match(/\b(?:do|da)\s+([a-z0-9]+)\b/g)||[];
    for(const x of bm){const w=x.split(' ')[1];if(!STOP.has(w)&&!words(r.sug.nome).includes(w)&&!/^(carro|casa|moto|apartamento|apto|imovel|veiculo)$/.test(w)){r.bem=w[0].toUpperCase()+w.slice(1);break}}}
  else{const p2n='';
    let x=nt.replace(/\b(comprei|compramos|peguei|pegamos|financiei|parcelei|fiz|fizemos|e uma|eh uma|uma conta|conta)\b/g,' ').replace(/\b(paguei|quitei|quitamos|pagamos|ja pago|ja paga|foi paga|foi pago|recebi|recebemos|caiu|cadastra|cadastrar|cadastre|coloca|coloque|adiciona|anota|anotar|todo|toda|reais|real|r\$|parcelas?|prestac\w*|vezes)\b/g,' ');
    if(p2n)x=x.replace(new RegExp('\\b(a |o )?'+p2n+'( paga)?\\b','g'),' ');
    x=resumir(x);
    if(x){const map={};text.split(/\s+/).forEach(w=>{const k=norm(w).replace(/[^a-z0-9]/g,'');if(k&&!map[k])map[k]=w.replace(/[.,!?;:]+$/,'')});
      x=x.split(' ').map(w=>map[w]&&norm(map[w])===w?map[w]:w).join(' ');r.nome=x[0].toUpperCase()+x.slice(1)}}
  if(!r.bem){const bm=nt.match(/\b(?:carro|moto|veiculo|caminhonete)\s+([a-z0-9]+)\b/);if(bm&&!STOP.has(bm[1])&&!/^(novo|velho|parcela|financiamento|seguro)$/.test(bm[1]))r.bem=bm[1][0].toUpperCase()+bm[1].slice(1)}
  r.receber=!r.quitar?/\b(salario|recebo|receber|recebimento|entrada|renda|pagamento que recebo|13o|decimo terceiro|ferias)\b/.test(norm(text)):/\b(recebi|recebemos|caiu)\b/.test(norm(text));
  return r;
}
root.parseConta=parse;
})(typeof window!=='undefined'?window:globalThis);
