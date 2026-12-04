(async function () {
  const $ = id => document.getElementById(id);
  const status = $('status'), start = $('start'), form = document.querySelector('form');
  const api = window.PauzaRewards;
  let mission, round, questions, answers, timer;
  Pauza.init();
  await Pauza.requireTelegram();
  function stop(message, retry) {
    clearInterval(timer);
    form.hidden = true;
    start.hidden = !retry;
    status.textContent = message;
  }
  async function send() {
    form.hidden = true;
    clearInterval(timer);
    try {
      const result = await api.request('claim', {game:mission.game, round, answers});
      stop(result.claimed !== '0' ? 'Задание дня выполнено. На игровом балансе учтено ' + api.format(result.claimed) + ' PAUZA.' : 'Фонд исчерпан.', false);
    } catch (err) {
      stop(err.invalidRound ? 'Задание не засчитано. Нужно минимум 20 верных ответов за пять минут в текущие сутки UTC.' : err.message, true);
    }
  }
  function tick() {
    const left = Math.ceil((round.started + 300000 - Date.now()) / 1000);
    if (left <= 0) return stop('Время вышло. Можно попробовать ещё раз.', true);
    $('clock').textContent = 'Осталось ' + Math.floor(left/60) + ':' + String(left%60).padStart(2,'0');
  }
  function next() {
    $('prompt').textContent = (answers.length+1) + '/25 · ' + questions[answers.length];
    $('answer').value = '';
    $('answer').focus();
  }
  form.onsubmit = event => {
    event.preventDefault();
    answers.push($('answer').valueAsNumber);
    if (answers.length === questions.length) send(); else next();
  };
  start.onclick = async () => {
    start.hidden = true;
    try {
      const data = await api.request('start',{game:mission.game,mission:true});
      if (data.claimed !== '0' || !data.available || !data.questions) return stop('Попытка недоступна. Проверь задание дня в профиле.', false);
      round=data.round; questions=data.questions; answers=[];
      form.hidden=false; next(); timer=setInterval(tick,250); tick();
    } catch(err) { stop(err.message,true); }
  };
  try {
    const data=await api.request('status');
    mission=data.mission;
    if (!mission) return stop('Сервер ещё не включил задания дня.', false);
    document.querySelector('h1').textContent=mission.title;
    stop(data.claimed !== '0' ? 'Сегодня награда уже получена.' : !data.available ? 'Фонд исчерпан.' : mission.goal+' Ответь на 25 вопросов за пять минут. Для 10 PAUZA нужно минимум 20 верных ответов.',data.available && data.claimed==='0');
  } catch(err) { stop(err.message,false); }
})();
