// Reconhecimento de voz próprio do app (Whisper rodando no iPhone, sem servidor).
// Usado quando o reconhecimento do iPhone trava. O modelo é baixado uma vez e fica guardado.
const LIB='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
const MODELO='onnx-community/whisper-base';
let pronto=null;
export function carregar(progresso){
  if(!pronto)pronto=(async()=>{
    const {pipeline,env}=await import(LIB);
    env.allowLocalModels=false;
    const arquivos={};
    return pipeline('automatic-speech-recognition',MODELO,{
      dtype:{encoder_model:'q8',decoder_model_merged:'q8'},device:'wasm',
      progress_callback:p=>{if(p.status==='progress'&&p.total){arquivos[p.file]=[p.loaded,p.total];
        let a=0,b=0;for(const [x,y] of Object.values(arquivos)){a+=x;b+=y}progresso&&progresso(Math.round(a/b*100))}}});
  })().catch(e=>{pronto=null;throw e});
  return pronto;
}
export async function transcrever(audio16k,progresso){
  const asr=await carregar(progresso);
  const r=await asr(audio16k,{language:'portuguese',task:'transcribe',chunk_length_s:30});
  return (r&&r.text||'').trim();
}

// Grava do microfone até você parar de falar. Devolve Float32Array a 16 kHz.
let stream=null,ctx=null;
export async function gravar({aoFalar,aoTerminar}={}){
  if(!ctx||ctx.state==='closed')ctx=new (window.AudioContext||window.webkitAudioContext)();
  if(ctx.state==='suspended')await ctx.resume();
  if(!stream||stream.getAudioTracks().every(t=>t.readyState==='ended'))
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
  const src=ctx.createMediaStreamSource(stream);
  const proc=ctx.createScriptProcessor(4096,1,1);
  const partes=[];let falou=false,silencio=0,total=0;const taxa=ctx.sampleRate;
  // nível de ruído medido no começo para achar a fala
  let ruido=0.004,amostrasRuido=0;
  return new Promise(res=>{
    let fim=false;
    const acabar=()=>{if(fim)return;fim=true;proc.disconnect();src.disconnect();aoTerminar&&aoTerminar();
      if(!falou)return res(null);
      const n=partes.reduce((a,p)=>a+p.length,0),todo=new Float32Array(n);let o=0;for(const p of partes){todo.set(p,o);o+=p.length}
      res(reamostrar(todo,taxa,16000))};
    proc.onaudioprocess=e=>{
      const d=new Float32Array(e.inputBuffer.getChannelData(0));partes.push(d);total+=d.length;
      let s=0;for(let i=0;i<d.length;i++)s+=d[i]*d[i];const rms=Math.sqrt(s/d.length);
      if(!falou&&amostrasRuido<3){ruido=Math.max(ruido,rms*1.5);amostrasRuido++}
      const lim=Math.max(0.012,ruido*2.2);
      if(rms>lim){if(!falou){falou=true;aoFalar&&aoFalar()}silencio=0}
      else if(falou)silencio+=d.length;
      if(!falou&&partes.length>6)partes.shift();                 // guarda só um pouquinho antes da fala
      if(falou&&silencio>taxa*1.3)acabar();                         // 1,3 s de silêncio: terminou
      if(!falou&&total>taxa*7)acabar();                             // 7 s sem falar
      if(total>taxa*15)acabar();                                    // no máximo 15 s
    };
    src.connect(proc);proc.connect(ctx.destination);
    gravar.parar=acabar;
  });
}
function reamostrar(x,de,para){
  if(de===para)return x;
  const r=de/para,n=Math.floor(x.length/r),y=new Float32Array(n);
  for(let i=0;i<n;i++){const a=Math.floor(i*r),b=Math.max(a+1,Math.floor((i+1)*r));let s=0;for(let j=a;j<b;j++)s+=x[j]||0;y[i]=s/(b-a)}
  return y;
}
