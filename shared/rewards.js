(function () {
  'use strict';
  var initData = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
  try {
    if (initData) sessionStorage.setItem('pz_reward_auth', initData);
    else {
      var telegramLaunch = JSON.parse(sessionStorage.getItem('__telegram__initParams') || '{}');
      initData = window.Telegram?.WebApp?.initData || sessionStorage.getItem('pz_reward_auth') || telegramLaunch.tgWebAppData;
    }
  } catch (_) {}

  var master = '0:f9066af768d722a1f96f1126f11861cbbc4cc1c6908ad21ac11c016d03978b3d';
  function format(value) {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) throw Error('Неверный баланс');
    var n = BigInt(value), frac = String(n % 1000000000n).padStart(9,'0').replace(/0+$/, '');
    return String(n / 1000000000n) + (frac ? ',' + frac : '');
  }
  async function request(action, data) {
    if (!initData) throw new Error('Открой «Паузу» через Telegram.');
    var response = await fetch('https://pauza-bot.mofv231008.workers.dev/rewards/' + action, {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(Object.assign({initData:initData}, data)),
      signal: AbortSignal.timeout(10000), redirect:'error', keepalive:action === 'claim'
    });
    if (response.status === 401) throw new Error('Открой мини-приложение заново через Telegram.');
    if (response.status === 404 && action === 'start') throw Error('Сервер наград пока не поддерживает старт партии.');
    if (response.status === 400 && action === 'claim') {
      var rejected = new Error('Срок подтверждения партии истёк. Начни новую партию.');
      rejected.invalidRound = true;
      throw rejected;
    }
    if (!response.ok) throw new Error('Награды сейчас недоступны.');
    var result = await response.json();
    if (result.version !== 2 || result.jetton !== master || result.decimals !== 9 || ![result.balance,result.amount,result.claimed].every(v => typeof v === 'string' && /^\d+$/.test(v)) || typeof result.day !== 'string')
      throw new Error('Награды сейчас недоступны.');
    return result;
  }

  var account;
  try { account = JSON.parse(new URLSearchParams(initData).get('user')).id; } catch (_) {}
  var pendingKey = 'pz_pending_reward_' + account;
  function pending() {
    return account && window.Pauza.store.get(pendingKey, null);
  }
  async function settle(entry) {
    var data;
    try {
      data = await request('claim', entry);
    } catch (err) {
      if (err.invalidRound && pending()?.round.proof === entry.round.proof) window.Pauza.store.set(pendingKey, null);
      throw err;
    }
    if (pending()?.round.proof === entry.round.proof) window.Pauza.store.set(pendingKey, null);
    return data;
  }
  async function complete(game, round) {
    var entry = {game:game, round:round};
    if (account) window.Pauza.store.set(pendingKey, entry);
    return settle(entry);
  }
  var refreshTimer;
  var renderVersion = 0;
  function renderLevel(days) {
    var box = document.getElementById('console-level');
    if (!box) return;
    box.hidden = !Number.isSafeInteger(days) || days < 0;
    if (box.hidden) return;
    var progress = days % 5;
    var remaining = 5 - progress;
    document.getElementById('console-progress').value = progress;
    document.getElementById('console-next').textContent = 'До уровня ' + (2 + Math.floor(days / 5)) +
      ' — ' + remaining + ' ' + window.Pauza.plural(remaining, ['день','дня','дней']) + ' с наградой';
  }
  window.PauzaRewards = {
    studio:async function (data) {
      const response=await fetch('https://pauza-bot.mofv231008.workers.dev/rewards/studio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,initData}),redirect:'error',signal:AbortSignal.timeout(15000)});
      if(!response.ok){
        const reason=await response.clone().json().catch(()=>({}));
        if(reason.error==='duplicate_game'||reason.error==='duplicate_or_changed')throw Error('Такая игра уже есть в каталоге или на проверке, либо заявка изменилась. Обнови список.');
        if(reason.error==='unsafe_game')throw Error('Проверка кода заблокировала игру. Удали внешние скрипты, сетевые запросы, формы и динамическое выполнение кода.');
      }
      if(!response.ok) throw Error(({400:'Проверь поля игры, вопросы и комментарий.',401:'Открой PAUZA заново через Telegram.',403:'Нет доступа к этому действию.',404:'Игра или сервис мастерской недоступны.',409:'Версия изменилась или достигнут лимит черновиков. Обнови страницу.'})[response.status]||'Мастерская временно недоступна.');
      return response.json();
    },
    complete:complete,
    request:request, format:format, master:master,
    show:async function () {
      var panel = document.getElementById('reward-panel');
      if (!panel) return;
      var version = ++renderVersion;
      clearTimeout(refreshTimer);
      panel.hidden = false;
      try {
        var entry = pending();
        if (entry) {
          try { await settle(entry); }
          catch (err) { if (!err.invalidRound) throw err; }
        }
        var data = await request('status');
        if (version !== renderVersion) return;
        renderLevel(data.activeDays);
        if (data.resetZone === 'UTC') {
          var next = Date.parse(data.day + 'T00:00:00Z') + 86400000;
          refreshTimer = setTimeout(function () {
            if (!document.hidden && panel.getClientRects().length) window.PauzaRewards.show();
          }, Math.max(60000, next - Date.now() + 1000));
        }
        panel.hidden = false;
        document.getElementById('reward-reset').textContent = data.resetZone === 'UTC'
          ? 'Новая награда открывается в 00:00 UTC (03:00 по Москве).'
          : '';
        var screen = document.getElementById('console-display');
        if (screen) {
          var charge = data.claimed !== '0' ? 'Заряд 0/1' : data.available ? 'Заряд 1/1' : 'Фонд исчерпан';
          screen.textContent = Number.isSafeInteger(data.activeDays)
            ? charge + ' · Уровень ' + (1 + Math.floor(data.activeDays / 5)) : charge;
        }
        var link = document.getElementById('reward-play');
        document.getElementById('reward-balance').textContent = format(data.balance) + ' PAUZA';
        document.getElementById('reward-task').textContent = data.claimed !== '0'
          ? 'Сегодня начислено ' + format(data.claimed) + ' PAUZA.'
          : data.available && data.mission ? data.mission.title + ' · ' + data.mission.goal + ' Нужно 20 верных ответов из 25 за 5 минут. Награда — ' + format(data.amount) + ' PAUZA.'
          : data.available ? 'Заверши партию в любой игре и получи ' + format(data.amount) + ' PAUZA.'
          : 'Фонд этого запуска исчерпан.';
        link.hidden = data.claimed !== '0' || !data.available;
        link.href = data.mission ? 'daily/' : './?open=games';
      } catch (err) {
        if (version !== renderVersion) return;
        renderLevel(null);
        var screen = document.getElementById('console-display');
        if (screen) screen.textContent = 'Заряд неизвестен';
        document.getElementById('reward-play').hidden = true;
        document.getElementById('reward-balance').textContent = 'Баланс недоступен';
        document.getElementById('reward-task').textContent = pending()
          ? 'Партия сохранена для повторной отправки. Открой профиль ещё раз. ' + err.message
          : err.message;
      }
    }
  };
})();
