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
  if (!games.has(game) || !Number.isSafeInteger(round?.started) || now < round.started ||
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
export function wonMission(game, round, answers, now) {
  if (!round || now < round.started || now - round.started > 300000 || !Array.isArray(answers) || answers.length > 25) return false;
  return dailyQuestions(game, round.proof).filter((q,i) => q.answer === answers[i]).length >= 20;
}

export async function handleRewards(request, env) {
  const headers = {'Content-Type':'application/json', 'Cache-Control':'no-store', 'Vary':'Origin'};
  const reply = (status, body) => Response.json(body, {status, headers});
  if (request.headers.get('Origin') !== env.PAUZA_ORIGIN || !env.PAUZA_ORIGIN) return reply(403, {});
  headers['Access-Control-Allow-Origin'] = env.PAUZA_ORIGIN;
  headers['Access-Control-Allow-Headers'] = 'Content-Type';
  headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (request.method !== 'POST') return reply(405, {});
  const path = new URL(request.url).pathname;
  if (!['/rewards/status','/rewards/start','/rewards/claim'].includes(path)) return reply(404, {});
  const amount = DAILY_UNITS, budget = toUnits(env.PAUZA_BUDGET);
  const botId = env.PAUZA_BOT_ID || String(env.BOT_TOKEN || '').split(':')[0];
  const jetton = JETTON;
  if (env.PAUZA_REWARDS_ENABLED !== 'true' || !env.REWARDS_DB || !/^\d+$/.test(botId)
      || budget === null || budget < amount || budget > 100000000000)
    return reply(503, {error:'disabled'});
  const body = await request.text();
  if (body.length > 16384) return reply(413, {error:'size'});
  let payload;
  try { payload = JSON.parse(body); } catch { return reply(400, {error:'json'}); }
  const now = Date.now();
  const player = await playerId(payload?.initData, botId, hex(telegramKey), now);
  if (!player) return reply(401, {error:'telegram'});
  const day = rewardDay(now);
  const db = env.REWARDS_DB;
  try {
  const mission = dailyMission(day);
  let round, questions;
  if (path === '/rewards/start' && payload.mission === true && payload.game === mission.game) {
    round = await issueRound(env.BOT_TOKEN, player, payload.game, now);
    questions = dailyQuestions(mission.game,round.proof).map(q => q.text);
  }
  if (path === '/rewards/claim') {
    const valid = payload.game === mission.game && await validRound(env.BOT_TOKEN, player, payload.game, payload.round, now)
      && rewardDay(payload.round.started) === day && wonMission(payload.game, payload.round, payload.answers, now);
    if (!valid) return reply(400, {error:'round'});
    await db.prepare(grantSQL).bind(jetton, player, day, amount, budget).run();
  }
  const status = await db.prepare(`SELECT COUNT(CASE WHEN player=?2 THEN 1 END) AS days, COALESCE(SUM(CASE WHEN player=?2 THEN amount END),0) AS balance,
    COALESCE(MAX(CASE WHEN player=?2 AND day=?3 THEN amount END),0) AS claimed,
    COALESCE(SUM(amount),0) AS used FROM pauza_rewards_v2 WHERE jetton=?1`).bind(jetton,player,day).first();
  return reply(200, {round, questions, mission, activeDays:status.days, version:2, resetZone:"UTC", decimals:9, jetton, balance:String(status.balance), claimed:String(status.claimed),
    available:status.used <= budget - amount, amount:String(amount), day});
  } catch { return reply(503, {error:'database'}); }
}

// Adapter for pauza-bot, which already has a D1 binding and a Telegram bot secret.
export function handlePilot(request, env) {
  return handleRewards(request, {
    REWARDS_DB: env.DB,
    BOT_TOKEN: env.BOT_TOKEN,
    PAUZA_ORIGIN: 'https://mofv231008-commits.github.io',
    PAUZA_BUDGET: '100',
    PAUZA_REWARDS_ENABLED: env.PAUZA_REWARDS_ENABLED ?? 'true'
  });
}
