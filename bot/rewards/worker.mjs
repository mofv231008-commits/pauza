// Mount handleRewards(request, env) on /rewards/status and /rewards/claim.
const encoder = new TextEncoder();
const hex = value => Uint8Array.from(value.match(/../g), byte => parseInt(byte, 16));
const telegramKey = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';

// Verify Telegram's production signature without distributing the bot token.
export async function playerId(raw, botId, publicKey, now) {
  if (typeof raw !== 'string' || raw.length > 8192) return null;
  try {
    const fields = new URLSearchParams(raw);
    if (new Set(fields.keys()).size !== fields.size) return null;
    const encoded = fields.get('signature');
    if (!encoded || !/^[A-Za-z0-9_-]{86}(==)?$/.test(encoded)) return null;
    const signature = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const age = now / 1000 - Number(fields.get('auth_date'));
    if (!Number.isFinite(age) || age < -30 || age > 3600) return null;
    fields.delete('hash');
    fields.delete('signature');
    fields.sort();
    const message = botId + ':WebAppData\n' + Array.from(fields, ([k,v]) => k + '=' + v).join('\n');
    const key = await crypto.subtle.importKey('raw', publicKey, 'Ed25519', false, ['verify']);
    if (!await crypto.subtle.verify('Ed25519', key, signature, encoder.encode(message))) return null;
    const {id} = JSON.parse(fields.get('user'));
    return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
  } catch { return null; }
}

export function solvesTower(moves) {
  if (!Array.isArray(moves) || moves.length < 7 || moves.length > 256) return false;
  const pegs = [[3, 2, 1], [], []];
  for (const move of moves) {
    if (!Array.isArray(move) || move.length !== 2) return false;
    const [from, to] = move;
    if (![from,to].every(n => Number.isInteger(n) && n >= 0 && n <= 2) || from === to) return false;
    const disc = pegs[from].pop();
    if (!disc || pegs[to].at(-1) < disc) return false;
    pegs[to].push(disc);
  }
  return pegs[1].length === 3 || pegs[2].length === 3;
}

const games = new Set('mannequin3d pyramid3d silenthouse nightshift deadfrequency lastlift ritualseal impostorroom typing voices cat wrongchat grandma unread spamfilter battery space race flight snake bounce tetris runner jumper slice hoops pong hockey frog ski fall golf bubbles asteroids copter lander hexagon orbit pinball neon glutton walls spamattack missile helix tank xonix tron defense tightrope boiler rpsread tower reaction moles tiles knives stick balloons catch aim colors zigzag billiards bowling darts penalty keepy wire archery dodge traffic lumber rope fishing burger rhythm estimate waterjug onestroke binary weighing 2048 match3 fifteen mines sudoku sort lines maze ten flood lights nonogram sokoban pipes jigsaw flow parking hanoi merge rotate cubes paint blocks10 binairo knight queens pegs riskdice chomp gomoku connect4 reversi battleship bulls mahjong solitaire checkers corners tictactoe dotsboxes nim morris durak dominoes mancala blackjack yahtzee ladders pairs simon shade arrows schulte diff digits missing stroop dots pattern shells odd mirror twins nback path order dobble morse word math hangman game24 anagram wordsearch capitals stress compare clock multiply flags proverbs antonyms chain spelling roman elements quiz truefalse riddles emojikino synonyms typer subwords currency dates fractions equation primes sequence change tug duel hockey2 pong2 race2 sumo snap math2'.split(' '));

async function roundKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify']);
}
function roundMessage(player, game, started) {
  return encoder.encode(['pauza-round-v1', player, game, started].join('|'));
}
export async function issueRound(secret, player, game, now) {
  const bytes = await crypto.subtle.sign('HMAC', await roundKey(secret), roundMessage(player, game, now));
  return {started:now, proof:Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('')};
}
export async function validRound(secret, player, game, round, now) {
  if ((!games.has(game) && !/^author_[0-9a-f-]{36}$/.test(game)) || !Number.isSafeInteger(round?.started) || now < round.started ||
      now - round.started > 3600000 || typeof round.proof !== 'string' || !/^[0-9a-f]{64}$/.test(round.proof)) return false;
  return crypto.subtle.verify('HMAC', await roundKey(secret), hex(round.proof), roundMessage(player, game, round.started));
}

export const grantSQL = `
  INSERT INTO pauza_rewards_v2(jetton, player, day, amount)
  SELECT ?1, ?2, ?3, ?4
  WHERE (SELECT COALESCE(SUM(amount), 0) FROM pauza_rewards_v2 WHERE jetton=?1) <= ?5 - ?4
  ON CONFLICT(jetton, player, day) DO NOTHING`;

export const JETTON = '0:f9066af768d722a1f96f1126f11861cbbc4cc1c6908ad21ac11c016d03978b3d';
export const DAILY_UNITS = 10000000000; // 10 PAUZA, decimals=9. Never use floats for money.
export function toUnits(value) {
  if (typeof value !== 'string' || !/^\d{1,7}(\.\d{1,9})?$/.test(value)) return null;
  const [whole, fraction=''] = value.split('.');
  const result = BigInt(whole) * 1000000000n + BigInt(fraction.padEnd(9, '0'));
  return result <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(result) : null;
}

export function rewardDay(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

const dailyGames = [
  {game:'binary', title:'Двоичный код', goal:'Переведи двоичные числа в десятичные.'},
  {game:'multiply', title:'Умножение', goal:'Вычисли произведения.'},
  {game:'change', title:'Сдача', goal:'Рассчитай сдачу с покупки.'}
];
export function dailyMission(day) {
  return dailyGames[Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) % dailyGames.length];
}
export function dailyQuestions(game, proof) {
  let seed = parseInt(proof.slice(0,8),16);
  function pick(max) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * max);
  }
  return Array.from({length:25}, () => {
    const a = 3 + pick(18), b = 3 + pick(12);
    if (game === 'multiply') return {text:a + ' × ' + b, answer:a*b};
    if (game === 'binary') {
      const n = 8 + pick(120);
      return {text:n.toString(2) + '₂', answer:n};
    }
    const cost = a * b + 10, paid = Math.ceil((cost + 1) / 50) * 50;
    return {text:'Цена ' + cost + ' ₽. Дали ' + paid + ' ₽.', answer:paid-cost};
  });
}
export function wonMission(game, round, answers, now, mission={game}) {
  if (!round || now < round.started || now - round.started > 300000 || !Array.isArray(answers) || answers.length > 25) return false;
  return missionQuestions(mission, round.proof).filter((q,i) => q.answer === answers[i]).length >= 20;
}

const studioSchema = [
  "CREATE TABLE IF NOT EXISTS studio_attention (player TEXT PRIMARY KEY, game TEXT NOT NULL, stamp INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS studio_time (game TEXT,player TEXT,seconds INTEGER NOT NULL,PRIMARY KEY(game,player))",
  "CREATE TABLE IF NOT EXISTS studio_bonus (game TEXT PRIMARY KEY,owner TEXT NOT NULL,amount INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS studio_games (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, author TEXT NOT NULL, html TEXT NOT NULL, goal TEXT NOT NULL, questions TEXT NOT NULL, state TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1)",
  "CREATE TABLE IF NOT EXISTS studio_plays (game TEXT NOT NULL, player TEXT NOT NULL, session TEXT NOT NULL, started INTEGER NOT NULL DEFAULT 0, completed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(game,player,session))"
];
async function studioTables(db) {
  await db.batch(studioSchema.map(sql => db.prepare(sql)));
}
const studioReservedTitles=new Set(["2048 за минуту", "24", "азбука морзе", "анаграммы", "антонимы", "астероиды", "бабушка кормит", "башня", "бегун", "бильярд", "бинарио", "близнецы", "блоки", "блоки 10×10", "больше-меньше", "боулинг", "броски", "бургерная", "быки и коровы", "было?", "валюты", "вертолет", "весовая", "викторина", "виселица", "вниз", "гексагон", "голосовые", "гольф", "гонка", "дартс", "даты истории", "двадцать одно", "двоичный пульт", "десятка", "дом тишины", "домино", "дроби", "дровосек", "дубль", "дурак", "дуэль", "загадки", "заливка", "запомни число", "заряд 1%", "защита базы", "звездолет", "зеркало", "зигзаг", "змеи и лестницы", "змейка", "калах", "камень, ножницы…", "кино в эмодзи", "колбы", "косынка", "кот на клавиатуре", "котельная", "который час", "крестики-нолики", "кроты", "кубики", "лабиринт", "линии", "лишний", "ловец", "лук", "маджонг", "манекен", "мельница", "мертвая частота", "морской бой", "мостик", "на глаз", "найди икс", "наперегонки", "наперстки", "нарезка", "не жадничай", "не тот чат", "неон", "непрочитанные", "ножи", "ночная смена", "обжора", "одним росчерком", "орбита", "орфография", "отличия", "отскок", "оттенок", "пазл", "парковка", "пары", "пенальти", "перелей", "перетягивание", "переход", "печатает…", "печать", "пинбол", "пинг-понг", "пинг-понг вдвоем", "плитки", "поворот", "повтори", "подмена", "покер на костях", "покраска", "полет", "порядок", "посадка", "последний лифт", "пословицы", "правда или ложь", "провод", "продолжи ряд", "простые числа", "прыгун", "пузыри", "путь", "пятнашки", "пять в ряд", "равновесие", "ракеты", "реакция", "реверси", "римские цифры", "ритм", "русский бильярд 3d", "рыбалка", "сапер", "свет", "световой след", "светофор", "сдача", "синонимы", "сколько точек", "скоропечать", "слалом", "слияние", "слова из слова", "слово", "снап", "соедини", "солитер", "спам или нет", "спам-атака", "спираль", "спички", "стены", "столицы", "стрелки", "судоку", "сумо", "счет", "счет вдвоем", "танчики", "тарзанка", "территория", "тир", "точки и квадраты", "три в ряд", "трубы", "уворот", "уголки", "ударения", "узор", "умножение", "ферзи", "филворд", "флаги", "ханойская башня", "ход конем", "хоккей", "хоккей вдвоем", "цвет слова", "цвета", "цепочка", "чего не хватает", "чеканка", "четыре в ряд", "шарики", "шашки", "шоколадная ловушка", "шульте", "элементы", "японский рисунок", "ящики"]);
function inspectGame(source) {
  // Workshop games run offline and communicate scores through postMessage.
  if (/<\s*(?:iframe|object|embed|base|form)\b|<script\b[^>]*\bsrc\s*=|<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(source))
    return 'В игре есть внешнее содержимое, форма или перенаправление.';
  if (/\b(?:eval|Function|fetch|importScripts|WebSocket|XMLHttpRequest|EventSource|sendBeacon|import)\s*\(|\bdocument\s*\.\s*cookie\b|\blocation\s*\.\s*(?:replace|assign)\s*\(/.test(source))
    return 'В коде обнаружены сетевые запросы, доступ к cookies или динамическое выполнение кода.';
  return '';
}

async function studioApi(db, player, admin, body, reply) {
  await studioTables(db);
  // Existing databases already contain studio_games. One additive migration keeps old drafts playable.
  const hasCard = async () => db.prepare("SELECT name FROM pragma_table_info('studio_games') WHERE name='card'").first();
  if (!await hasCard()) {
    try { await db.prepare("ALTER TABLE studio_games ADD COLUMN card TEXT NOT NULL DEFAULT '{}'").run(); }
    catch (err) { if (!await hasCard()) throw err; }
  }
  // Retire only the owner's coverless release once its illustrated replacement is live.
  await db.prepare(`UPDATE studio_games AS old SET state='archived',revision=revision+1
    WHERE old.owner='671097519' AND old.state='published' AND trim(old.title)='Лови сигнал'
    AND COALESCE(json_extract(old.card,'$.cover'),'')=''
    AND EXISTS (SELECT 1 FROM studio_games newer WHERE newer.owner=old.owner AND newer.state='published'
      AND trim(newer.title)=trim(old.title) AND length(json_extract(newer.card,'$.cover'))>0)`).run();
  const {action,id,revision} = body;
  const rows = async (sql,...args) => (await db.prepare(sql).bind(...args).all()).results;
  if (action === 'catalog') return reply(200, {games:await rows("SELECT id,title,author,json_extract(card,'$.cover') AS cover,json_extract(card,'$.genre') AS genre,json_extract(card,'$.published') AS published FROM studio_games WHERE state='published' ORDER BY published DESC,rowid DESC")});
  if (action === 'list') {
    const games = await rows("SELECT id,title,author,json_extract(card,'$.genre') AS genre,json_extract(card,'$.cover') AS cover,goal,state,note,revision FROM studio_games WHERE owner=? AND state!='archived' ORDER BY rowid DESC",player);
    const stats = await rows("SELECT game,COUNT(*) AS opened,SUM(finished>0) AS finished,SUM(rounds>1) AS replayed FROM (SELECT game,player,SUM(started) AS rounds,SUM(completed) AS finished FROM studio_plays WHERE game IN (SELECT id FROM studio_games WHERE owner=?) GROUP BY game,player) GROUP BY game",player);
    const queue = admin ? await rows("SELECT id,title,goal,author,json_extract(card,'$.genre') AS genre,json_extract(card,'$.cover') AS cover,revision FROM studio_games WHERE state='review'") : [];
    const engagement=await rows("SELECT g.id, (SELECT COUNT(*) FROM studio_time t WHERE t.game=g.id AND seconds>=120) AS qualified, EXISTS(SELECT 1 FROM studio_bonus b WHERE b.game=g.id) AS awarded FROM studio_games g WHERE owner=? AND state='published'",player);
    return reply(200,{games,stats,queue,engagement,cardVersion:1});
  }
  if (action === 'save') {
    const {title,author,html,goal,questions} = body;
    if (![title,author,html,goal].every(x=>typeof x==='string') || !title.trim() || title.length>80 || !author.trim() || author.length>60 || !html.trim() || html.length>90000 || goal.length>300 ||
       !Array.isArray(questions) || questions.length>100 || questions.some(q=>!q || typeof q.text!=='string' || !q.text.trim() || q.text.length>200 || !Number.isSafeInteger(q.answer)) || (questions.length && (questions.length<25 || !goal.trim() || new Set(questions.map(q=>q.text.trim())).size!==questions.length))) return reply(400,{error:'fields'});
    const genres = new Set('story 3d horror meme arcade skill puzzle board memory words duo math'.split(' '));
    const cover=body.cover||'', genre=body.genre||'';
    if ((genre && !genres.has(genre)) || typeof cover!=='string' || cover.length>75000 || (cover && !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(cover))) return reply(400,{error:'cover'});
    const key=id || crypto.randomUUID();
    const values=[title.trim(),author.trim(),html,goal,JSON.stringify(questions),JSON.stringify({genre,cover})];
    const result=id ? await db.prepare("UPDATE studio_games SET title=?,author=?,html=?,goal=?,questions=?,card=?,state='draft',revision=revision+1 WHERE id=? AND owner=? AND revision=? AND state IN ('draft','changes')").bind(...values,key,player,revision).run() :
      await db.prepare("INSERT INTO studio_games(title,author,html,goal,questions,card,id,owner,state) SELECT ?,?,?,?,?,?,?,?,'draft' WHERE (SELECT COUNT(*) FROM studio_games WHERE owner=?)<50").bind(...values,key,player,player).run();
    return reply(result.meta.changes?200:409,{id:key});
  }
  const game=await db.prepare('SELECT * FROM studio_games WHERE id=?').bind(String(id||'')).first();
  if (!game || game.state==='archived') return reply(404,{});
  const reviewer = admin && game.state==='review';
  if (game.state!=='published' && game.owner!==player && !reviewer) return reply(404,{});
  if (action==='play' && inspectGame(game.html)) return reply(422,{error:'unsafe_game'});
  if (action==='play') return reply(200,{title:game.title,html:game.html,state:game.state});
  if (action==='edit' && (game.owner===player || reviewer)) return reply(200,{...JSON.parse(game.card),title:game.title,author:game.author,html:game.html,goal:game.goal,questions:JSON.parse(game.questions),revision:game.revision});
  if(action==='heartbeat'){
    if(game.state!=='published' || player===game.owner)return reply(200,{});
    const active=await db.prepare("SELECT 1 AS ok FROM studio_plays WHERE game=? AND player=? AND session=? AND started=1 AND completed=0").bind(id,player,String(body.session||'')).first();
    if(!active)return reply(200,{});
    const stamp=Date.now();
    await db.batch([
      db.prepare(`INSERT INTO studio_time(game,player,seconds)
        SELECT ?1,?2,CAST((?3-stamp)/1000 AS INTEGER) FROM studio_attention
        WHERE player=?2 AND game=?1 AND ?3-stamp BETWEEN 10000 AND 25000
        ON CONFLICT(game,player) DO UPDATE SET seconds=MIN(120,seconds+excluded.seconds)`).bind(id,player,stamp),
      db.prepare("INSERT INTO studio_attention(player,game,stamp) VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET game=excluded.game,stamp=excluded.stamp WHERE excluded.stamp>stamp").bind(player,id,stamp),
      db.prepare("INSERT OR IGNORE INTO studio_bonus(game,owner,amount) SELECT ?,?,100000000000 WHERE (SELECT COUNT(*) FROM studio_time WHERE game=? AND seconds>=120)>=20").bind(id,game.owner,id)
    ]);
    return reply(200,{});
  }
  if (action==='event' && /^[0-9a-f-]{36}$/.test(body.session) && ['open','start','finish'].includes(body.event)) {
    if(game.state==='published') {
      if(body.event==='open') await db.prepare('INSERT OR IGNORE INTO studio_plays(game,player,session) VALUES(?,?,?)').bind(id,player,body.session).run();
      else if(body.event==='start') await db.prepare('UPDATE studio_plays SET started=1 WHERE game=? AND player=? AND session=?').bind(id,player,body.session).run();
      else await db.prepare('UPDATE studio_plays SET completed=1 WHERE game=? AND player=? AND session=? AND started=1').bind(id,player,body.session).run();
    }
    return reply(200,{});
  }
  const submit=action==='submit' && game.owner===player && game.state==='draft';
  if(submit && (!JSON.parse(game.card).genre || !JSON.parse(game.card).cover)) return reply(400,{error:'missing_card'});
  const review=admin && game.state==='review' && ['publish','changes'].includes(action);
  if (!submit && !review) return reply(403,{});
  const note=typeof body.note==='string'?body.note.trim().slice(0,500):'';
  if (action==='changes' && !note) return reply(400,{});
  let titleKey='', fingerprint='';
  if(submit || action==='publish'){
    if(inspectGame(game.html)) return reply(422,{error:'unsafe_game'});
    titleKey=game.title.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
    const scripts=Array.from(game.html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi),m=>m[1]).join('\n').trim();
    const bytes=await crypto.subtle.digest('SHA-256',encoder.encode((scripts||game.html).replace(/\r\n?/g,'\n').trim()));
    fingerprint=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
    const others=await rows("SELECT title FROM studio_games WHERE id!=? AND state IN ('published','review')",id);
    if(studioReservedTitles.has(titleKey))return reply(409,{error:'duplicate_game'});
    if(others.some(x=>x.title.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()===titleKey))return reply(409,{error:'duplicate_game'});
  }
  const changed=await db.prepare("UPDATE studio_games SET card=CASE WHEN ?=1 THEN json_set(card,'$.published',?,'$.hash',?,'$.titleKey',?) ELSE json_set(card,'$.hash',?,'$.titleKey',?) END,state=?,note=?,revision=revision+1 WHERE id=? AND revision=? AND state=? AND (?=0 OR NOT EXISTS (SELECT 1 FROM studio_games other WHERE other.id!=? AND other.state IN ('review','published') AND (json_extract(other.card,'$.hash')=? OR json_extract(other.card,'$.titleKey')=? OR other.html=?)))")
    .bind(action==='publish'?1:0,Date.now(),fingerprint,titleKey,fingerprint,titleKey,submit?'review':action==='publish'?'published':'changes',note,id,revision,game.state,submit||action==='publish'?1:0,id,fingerprint,titleKey,game.html).run();
  return reply(changed.meta.changes?200:409,changed.meta.changes?{}:{error:'duplicate_or_changed'});
}
async function scheduledMission(db,day) {
  // Reserve every fourth UTC day for an approved author challenge.
  const n=Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
  if(n%4) return dailyMission(day);
  await studioTables(db);
  await db.prepare('CREATE TABLE IF NOT EXISTS studio_calendar(day TEXT PRIMARY KEY,game TEXT)').run();
  await db.prepare("INSERT OR IGNORE INTO studio_calendar(day,game) SELECT ?, (SELECT id FROM studio_games WHERE state='published' AND questions!='[]' ORDER BY id LIMIT 1 OFFSET (? % MAX(1,(SELECT COUNT(*) FROM studio_games WHERE state='published' AND questions!='[]'))))").bind(day,Math.floor(n/4)).run();
  const g=await db.prepare('SELECT g.* FROM studio_calendar c JOIN studio_games g ON c.game=g.id WHERE c.day=?').bind(day).first();
  return g?{game:'author_'+g.id,title:g.title,goal:g.goal,bank:JSON.parse(g.questions)}:dailyMission(day);
}
function missionQuestions(mission,proof) {
  if(!mission.bank) return dailyQuestions(mission.game,proof);
  let seed=parseInt(proof.slice(0,8),16);
  const bank=mission.bank.slice();
  for(let i=bank.length-1;i>0;i--) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=seed%(i+1);
    [bank[i],bank[j]]=[bank[j],bank[i]];
  }
  return bank.slice(0,25);
}

export async function handleRewards(request, env) {
  const headers = {'Content-Type':'application/json', 'Cache-Control':'no-store', 'Vary':'Origin'};
  const reply = (status, body) => Response.json(body, {status, headers});
  const origin = request.headers.get('Origin');
  if (!origin || ![env.PAUZA_ORIGIN, env.PAUZA_PAGES_ORIGIN].includes(origin)) return reply(403, {});
  headers['Access-Control-Allow-Origin'] = origin;
  headers['Access-Control-Allow-Headers'] = 'Content-Type';
  headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (request.method !== 'POST') return reply(405, {});
  const path = new URL(request.url).pathname;
  if (!['/rewards/status','/rewards/start','/rewards/claim','/rewards/studio'].includes(path)) return reply(404, {});
  const amount = DAILY_UNITS, budget = toUnits(env.PAUZA_BUDGET);
  const botId = env.PAUZA_BOT_ID || String(env.BOT_TOKEN || '').split(':')[0];
  const jetton = JETTON;
  if (env.PAUZA_REWARDS_ENABLED !== 'true' || !env.REWARDS_DB || !/^\d+$/.test(botId)
      || budget === null || budget < amount || budget > 100000000000)
    return reply(503, {error:'disabled'});
  const body = await request.text();
  if (body.length > (path === '/rewards/studio' ? 600000 : 16384)) return reply(413, {error:'size'});
  let payload;
  try { payload = JSON.parse(body); } catch { return reply(400, {error:'json'}); }
  const now = Date.now();
  const player = await playerId(payload?.initData, botId, hex(telegramKey), now);
  if (!player) return reply(401, {error:'telegram'});
  const day = rewardDay(now);
  const db = env.REWARDS_DB;
  try {
  if (path === '/rewards/studio') return await studioApi(db,player,String(env.PAUZA_REVIEWERS||'').split(',').map(s=>s.trim()).includes(player),payload,reply);
  const mission = await scheduledMission(db,day);
  let round, questions;
  if (path === '/rewards/start' && payload.mission === true && payload.game === mission.game) {
    round = await issueRound(env.BOT_TOKEN, player, payload.game, now);
    questions = missionQuestions(mission,round.proof).map(q => q.text);
  }
  if (path === '/rewards/claim') {
    const valid = payload.game === mission.game && await validRound(env.BOT_TOKEN, player, payload.game, payload.round, now)
      && rewardDay(payload.round.started) === day && wonMission(payload.game, payload.round, payload.answers, now, mission);
    if (!valid) return reply(400, {error:'round'});
    await db.prepare(grantSQL).bind(jetton, player, day, amount, budget).run();
  }
  const status = await db.prepare(`SELECT COUNT(CASE WHEN player=?2 THEN 1 END) AS days, COALESCE(SUM(CASE WHEN player=?2 THEN amount END),0) AS balance,
    COALESCE(MAX(CASE WHEN player=?2 AND day=?3 THEN amount END),0) AS claimed,
    COALESCE(SUM(amount),0) AS used FROM pauza_rewards_v2 WHERE jetton=?1`).bind(jetton,player,day).first();
  await db.prepare(studioSchema[2]).run();
  const bonus=await db.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM studio_bonus WHERE owner=?").bind(player).first();
  return reply(200, {round, questions, mission:{game:mission.game,title:mission.title,goal:mission.goal}, activeDays:status.days, version:2, resetZone:"UTC", decimals:9, jetton, balance:String(BigInt(status.balance)+BigInt(bonus.total)), claimed:String(status.claimed),
    available:status.used <= budget - amount, amount:String(amount), day});
  } catch { return reply(503, {error:'database'}); }
}

// Adapter for pauza-bot, which already has a D1 binding and a Telegram bot secret.
export function handlePilot(request, env) {
  return handleRewards(request, {
    REWARDS_DB: env.DB,
    PAUZA_REVIEWERS: env.PAUZA_REVIEWERS,
    BOT_TOKEN: env.BOT_TOKEN,
    PAUZA_ORIGIN: 'https://mofv231008-commits.github.io',
    PAUZA_PAGES_ORIGIN: 'https://pauzagame.pages.dev',
    PAUZA_BUDGET: '100',
    PAUZA_REWARDS_ENABLED: env.PAUZA_REWARDS_ENABLED ?? 'true'
  });
}
