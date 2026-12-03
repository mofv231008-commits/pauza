(function () {
  'use strict';
  const master = window.PauzaRewards.master;
  const status = document.getElementById('wallet-status');
  const balance = document.getElementById('wallet-balance');
  let sequence = 0;
  async function display(wallet) {
    const current = ++sequence;
    balance.textContent = '';
    if (!wallet) { status.textContent = 'Подключи кошелёк, чтобы увидеть баланс PAUZA.'; return; }
    if (wallet.account.chain !== '-239') { status.textContent = 'Выбери основную сеть TON.'; return; }
    status.textContent = 'Проверяем баланс…';
    try {
      const response = await fetch('https://tonapi.io/v2/accounts/' + encodeURIComponent(wallet.account.address) + '/jettons/' + encodeURIComponent(master), {signal:AbortSignal.timeout(12000)});
      if (current !== sequence) return;
      if (response.status === 404) { status.textContent = 'PAUZA в этом кошельке пока не найдена.'; return; }
      if (!response.ok) throw Error();
      const result = await response.json();
      if (current !== sequence) return;
      if (result.jetton.address !== master || Number(result.jetton.decimals) !== 9) throw Error();
      balance.textContent = window.PauzaRewards.format(result.balance) + ' PAUZA';
      status.textContent = 'Баланс в основной сети TON';
    } catch (_) {
      if (current === sequence) status.textContent = 'Не удалось получить баланс. Попробуй позже.';
    }
  }
  const sdk = document.createElement('script');
  sdk.src = 'shared/vendor/tonconnect-ui-6.2.1.min.js';
  sdk.onerror = () => { status.textContent = 'Не удалось загрузить подключение кошелька.'; };
  sdk.onload = async () => {
    try {
      const ui = new TON_CONNECT_UI.TonConnectUI({
        manifestUrl:'https://mofv231008-commits.github.io/pauza/tonconnect-manifest.json',
        buttonRootId:'ton-connect', language:'ru',
        actionsConfiguration:{twaReturnUrl:'https://t.me/Pauzagame_bot/play'}
      });
      ui.onStatusChange(display);
      await ui.connectionRestored;
      display(ui.wallet);
    } catch (_) { sdk.onerror(); }
  };
  document.head.appendChild(sdk);
})();
