(function () {
  'use strict';
  var initData = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
  try {
    if (initData) sessionStorage.setItem('pz_reward_auth', initData);
    else initData = sessionStorage.getItem('pz_reward_auth');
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
      signal: AbortSignal.timeout(10000), redirect:'error'
    });
    if (response.status === 401) throw new Error('Открой мини-приложение заново через Telegram.');
    if (!response.ok) throw new Error('Награды сейчас недоступны.');
    var result = await response.json();
    if (result.version !== 2 || result.jetton !== master || result.decimals !== 9 || ![result.balance,result.amount,result.claimed].every(v => typeof v === 'string' && /^\d+$/.test(v)) || typeof result.day !== 'string')
      throw new Error('Награды сейчас недоступны.');
    return result;
  }

  window.PauzaRewards = {
    request:request, format:format, master:master,
    show:async function () {
      var panel = document.getElementById('reward-panel');
      if (!panel) return;
      panel.hidden = false;
      try {
        var data = await request('status');
        panel.hidden = false;
        document.getElementById('reward-reset').textContent = data.resetZone === 'UTC'
          ? 'Новая награда открывается в 00:00 UTC (03:00 по Москве).'
          : '';
        var link = document.getElementById('reward-play');
        document.getElementById('reward-balance').textContent = 'Начислено в игре: ' + format(data.balance) + ' PAUZA';
        document.getElementById('reward-task').textContent = data.claimed !== '0'
          ? 'Сегодня начислено ' + format(data.claimed) + ' PAUZA.'
          : data.available ? 'Заверши партию в любой игре и получи ' + format(data.amount) + ' PAUZA.'
          : 'Фонд этого запуска исчерпан.';
        link.hidden = data.claimed !== '0' || !data.available;
        link.href = './?open=games';
      } catch (_) { document.getElementById('reward-task').textContent = initData ? 'Начисления сейчас недоступны.' : 'Для начислений открой игру через Telegram.'; }
    }
  };
})();
