import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync('bot/rewards/worker.mjs','utf8')+'\nexport {studioApi,scheduledMission,missionQuestions}';
const {studioApi,scheduledMission,missionQuestions}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const sql=new DatabaseSync(':memory:');
function prepare(query,args=[]){const st=sql.prepare(query);return {bind:(...args)=>prepare(query,args),run:()=>({meta:st.run(...args)}),first:()=>st.get(...args),all:()=>({results:st.all(...args)})}}
const db={prepare,batch:xs=>xs.forEach(x=>x.run())},call=(action,body={},owner='1',admin=false)=>studioApi(db,owner,admin,{action,...body},(status,data)=>({status,...data}));
const game={genre:'arcade',cover:'data:image/jpeg;base64,/9j/AAAA',title:'A',author:'B',html:'test',goal:'count',questions:Array.from({length:25},(_,i)=>({text:String(i),answer:i}))};
const {id}=await call('save',game);
assert.equal((await call('catalog')).games.length,0);
assert.equal((await call('play',{id})).html,'test');
for(const action of ['play','edit']){
  assert.equal((await call(action,{id},'2')).status,404);
  assert.equal((await call(action,{id},'3',true)).status,404);
}
assert.equal((await call('submit',{id,revision:1})).status,200);
assert.equal((await call('play',{id},'3',true)).status,200);
assert.equal((await call('play',{id},'2')).status,404);
assert.equal((await call('publish',{id,revision:2})).status,403);
assert.equal((await call('changes',{id,revision:2,note:'fix'},'3',true)).status,200);
assert.equal((await call('save',{...game,id,revision:3})).status,200);
assert.equal((await call('submit',{id,revision:4})).status,200);
assert.equal((await call('publish',{id,revision:5},'3',true)).status,200);
assert.equal((await call('play',{id},'2')).status,200);
const published=(await call('catalog')).games;assert.equal(published.length,1);assert.equal(published[0].genre,'arcade');assert.equal(published[0].cover,game.cover);assert.ok(published[0].published>0);
for(const session of [crypto.randomUUID(),crypto.randomUUID()])for(const event of ['open','start','finish'])await call('event',{id,session,event});
const [s]=(await call('list')).stats;assert.deepEqual([s.opened,s.finished,s.replayed],[1,1,1]);
const mission=await scheduledMission(db,new Date(20800*86400000).toISOString().slice(0,10));assert.equal(mission.game,'author_'+id);
assert.equal(missionQuestions(mission,'12345678').length,25);
console.log('Studio draft, test, review, publish, analytics and mission checks passed.');
for(const [title,html,status] of [['A','another game',409],['Different title',game.html,409],['External game','<script src="external.js"></script>',422]]){
  const draft=await call('save',{...game,title,html});
  assert.equal((await call('submit',{id:draft.id,revision:1})).status,status);
}
for(const [id,cover] of [['old',''],['keep',game.cover]]){
 sql.prepare("INSERT INTO studio_games(id,owner,title,author,html,goal,questions,state,card) VALUES(?,'671097519','Лови сигнал','Автор','test','','[]','published',?)").run(id,JSON.stringify({cover}));
}
assert.equal((await call('play',{id:'old'})).status,404);
assert.equal((await call('play',{id:'keep'})).status,200);
const realNow=Date.now;
try {
  let stamp=1900000000000;
  Date.now=()=>stamp;
  const session=crypto.randomUUID();
  for(let user=10;user<30;user++)for(const event of ['open','start'])await call('event',{id,session,event},String(user));
  const pulse=player=>call('heartbeat',{id,session},String(player));
  for(let tick=0;tick<=9;tick++){
    await pulse('1');
    for(let user=10;user<30;user++)assert.equal((await pulse(user)).status,200);
    stamp+=15000;
  }
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM studio_bonus WHERE game=? AND amount=100000000000").get(id).n,1);
  assert.equal((await call('list')).engagement.find(g=>g.id===id).qualified,20);
} finally {Date.now=realNow}
