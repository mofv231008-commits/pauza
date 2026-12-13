(async()=>{
function inspectGame(source) {
  // Workshop games run offline and communicate scores through postMessage.
  if (/<\s*(?:iframe|object|embed|base|form)\b|<script\b[^>]*\bsrc\s*=|<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(source))
    return 'В игре есть внешнее содержимое, форма или перенаправление.';
  if (/\b(?:eval|Function|fetch|importScripts|WebSocket|XMLHttpRequest|EventSource|sendBeacon|import)\s*\(|\bdocument\s*\.\s*cookie\b|\blocation\s*\.\s*(?:replace|assign)\s*\(/.test(source))
    return 'В коде обнаружены сетевые запросы, доступ к cookies или динамическое выполнение кода.';
  return '';
}

  const $=s=>document.querySelector(s), msg=$('#msg'), form=$('#editor');
  const api=(action,data={})=>PauzaRewards.studio({action,...data});
  const states={draft:'Черновик',review:'На проверке',changes:'Нужны правки',published:'Опубликована'};
  function run(fn){return async e=>{try{msg.textContent='';await fn(e)}catch(err){msg.textContent=err.message}}}
  function button(parent,label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=run(fn);parent.append(b)}
  function line(parent,tag,text){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
  let editing=null, cover='', cardVersion=0;
  function preview(value){
    cover=value;
    const img=$('#cover-preview');img.hidden=!value;
    if(value)img.src=value;else img.removeAttribute('src');
  }
  $('#cover-file').onchange=run(async e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>12*1024*1024)throw Error('Выбери изображение до 12 МБ.');
    const url=URL.createObjectURL(file),img=new Image();
    try {
      img.src=url;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=400;canvas.height=250;
      const scale=Math.max(400/img.width,250/img.height),ctx=canvas.getContext('2d');
      ctx.fillStyle='#292724';ctx.fillRect(0,0,400,250);
      ctx.drawImage(img,(400-img.width*scale)/2,(250-img.height*scale)/2,img.width*scale,img.height*scale);
      let output=canvas.toDataURL('image/jpeg',0.78);
      if(output.length>75000)output=canvas.toDataURL('image/jpeg',0.5);
      if(output.length>75000)throw Error('Выбери изображение попроще.');
      preview(output);
    } finally {URL.revokeObjectURL(url)}
  });
  async function edit(g){
    const d=g?await api('edit',{id:g.id}):{html:await (await fetch('template.html')).text(),title:'',author:'',goal:'',questions:[]};
    editing=g?{id:g.id,revision:d.revision}:null;
    for(const k of ['title','author','goal','html'])form.elements[k].value=d[k];
    form.elements.bank.value=d.questions.map(q=>q.text+' | '+q.answer).join('\n');
    form.elements.genre.value=d.genre||'';$('#cover-file').value='';preview(d.cover||'');
    form.hidden=false;form.scrollIntoView();
  }
  async function list(){
    const data=await api('list');const {games,stats,queue}=data;cardVersion=data.cardVersion||0;
    const mine=$('#mine'),review=$('#review div');mine.replaceChildren();review.replaceChildren();
    if(!games.length)line(mine,'p','У тебя пока нет черновиков.');
    function card(g,parent){
      const el=document.createElement('article');parent.append(el);
      if(g.cover){const img=document.createElement('img');img.className='cover';img.alt='';img.src=g.cover;el.append(img)}
      if(g.genre){const option=Array.from(form.elements.genre.options).find(o=>o.value===g.genre);if(option)line(el,'small',option.textContent)}
      line(el,'strong',g.title+' · '+g.author);
      const a=line(el,'a','Открыть игру');a.href='?game='+g.id;
      if(g.state==='published'){
        const share=line(el,'input','');share.readOnly=true;share.value='https://t.me/Pauzagame_bot/play?startapp=studio_'+g.id;share.setAttribute('aria-label','Ссылка на опубликованную игру');share.onclick=()=>share.select();
      }
      return el;
    }
    for(const g of games){
      const el=card(g,mine);line(el,'p',states[g.state]+(g.note?' · '+g.note:''));
      if(['draft','changes'].includes(g.state))button(el,'Редактировать',()=>edit(g));
      if(g.state==='draft')button(el,'Отправить на проверку',async()=>{if(!g.cover||!g.genre){await edit(g);throw Error('Выбери раздел, добавь обложку и сохрани черновик.')}await api('submit',{id:g.id,revision:g.revision});form.hidden=true;await list()});
      if(g.state==='published'){
        const progress=data.engagement?.find(x=>x.id===g.id);
        if(progress)line(el,'p',progress.awarded?'Бонус автора: 100 PAUZA начислены.':'Бонус автора: '+progress.qualified+'/20 игроков провели в игре по 2 минуты. Награда — 100 PAUZA.');
        const s=stats.find(x=>x.game===g.id)||{};line(el,'p','Игроков открыли: '+(s.opened||0)+' · завершили партию: '+(s.finished||0)+' · начали повторную: '+(s.replayed||0))}
    }
    $('#review').hidden=!queue.length;
    $('#review h2').textContent = 'На проверке · ' + queue.length;
    for(const g of queue){const el=card(g,review);
      button(el,'Посмотреть материалы',async()=>{const d=await api('edit',{id:g.id});line(el,'pre',d.html);line(el,'p',d.goal);for(const q of d.questions)line(el,'small',q.text+' → '+q.answer)});
      const note=line(el,'textarea','');note.placeholder='Комментарий автору';
      for(const [action,label] of [['changes','Вернуть на правки'],['publish','Одобрить и опубликовать']])button(el,label,async()=>{await api(action,{id:g.id,revision:g.revision,note:note.value});await list()});
    }
  }
  $('#create').onclick=run(()=>edit(null));
  $('#file').onchange=run(async e=>{const f=e.target.files[0];if(f){const text=await f.text();if(text.length>90000)throw Error('Файл слишком большой.');form.elements.html.value=text}});
  form.onsubmit=run(async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(form));const questions=d.bank.trim()?d.bank.trim().split(/\r?\n/).map(row=>{const m=row.match(/^(.+)\s*\|\s*(-?\d+)\s*$/);if(!m)throw Error('Проверь формат вопросов.');return {text:m[1].trim(),answer:Number(m[2])}}):[];delete d.bank;
    if(!cardVersion && (cover||d.genre))throw Error('Для обложек и разделов нужно обновить код pauza-bot.');await api('save',{...d,...editing,cover,questions});form.hidden=true;await list();msg.textContent='Черновик сохранён.'});
  const id=new URLSearchParams(location.search).get('game');
  if(id)$('#desk').hidden=true;
  Pauza.init();await Pauza.requireTelegram();
  await run(async()=>{
    if(!id)return list();
    const game=await api('play',{id});const warning=inspectGame(game.html);if(warning)throw Error(warning);$('#player').hidden=false;$('#player h2').textContent=game.title+(game.state==='published'?'':' · тестовая версия');
    const frame=$('iframe');let session=crypto.randomUUID(),started=false,finished=false;
    let pending=Promise.resolve();
    function record(event){const key=session;if(game.state==='published')pending=pending.then(()=>api('event',{id,event,session:key})).catch(()=>{})}
    let lastInput=0, sending=false;
    const channel=crypto.randomUUID();
    setInterval(async()=>{
      if(sending || !started || finished || document.hidden || Date.now()-lastInput>30000 || game.state!=='published')return;
      sending=true;
      try{await api('heartbeat',{id,session})}catch{}finally{sending=false}
    },15000);
    record('open');
    window.addEventListener('message',e=>{if(e.source!==frame.contentWindow)return;
      if(e.data?.activity===channel){lastInput=Date.now();return}
      if(e.data?.pauzaGame==='start'){if(finished){session=crypto.randomUUID();record('open')}if(!started||finished)record('start');started=true;finished=false}
      if(e.data?.pauzaGame==='finish'&&started&&!finished){finished=true;record('finish')}
    });
    frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;unsafe-inline&apos;; style-src &apos;unsafe-inline&apos;; img-src data: blob:; media-src data: blob:; form-action &apos;none&apos;; base-uri &apos;none&apos;">'+ '<script>for(const event of ["pointerdown","keydown","touchstart"])addEventListener(event,e=>{if(e.isTrusted)parent.postMessage({activity:'+JSON.stringify(channel)+'},"*")},{capture:true,passive:true})<\/script>'+game.html;
  })();
})();
