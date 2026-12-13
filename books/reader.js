(async function () {
  'use strict';
  const byId = id => document.getElementById(id);
  Pauza.init();
  const mode = byId('mode');
  function syncMode() {
    mode.setAttribute('aria-checked', String(document.documentElement.dataset.theme === 'dark'));
  }
  mode.onclick = () => {
    Pauza.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    syncMode();
  };
  syncMode();
  window.addEventListener('pageshow', () => {
    Pauza.setTheme(Pauza.store.get('pz_theme', document.documentElement.dataset.theme));
    syncMode();
  });
  await Pauza.requireTelegram('books');
  let account = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
  if (!account) {
    try {
      const signedData = new URLSearchParams(sessionStorage.getItem('pz_reward_auth'));
      account = JSON.parse(signedData.get('user'))?.id;
    } catch { /* Device-local storage is available when the launch ID is absent. */ }
  }
  Pauza.back(() => { location.href = byId('back').href; });
  const prefix = 'pz_books_v1_' + (account || 'local') + '_';
  const load = id => {
    try { return JSON.parse(localStorage.getItem(prefix + id)) || {}; }
    catch { return {}; }
  };
  async function fetchFile(path) {
    const response = await fetch(path);
    if (!response.ok) throw Error();
    return response;
  }
  async function readBook(book) {
    // All editions are pinned so an existing bookmark keeps its page number.
    const source = new URL(book.source);
    const [owner, repo, , revision, ...file] = source.pathname.slice(1).split('/');
    const path = file.join('/');
    const mirrors = [
      'https://raw.githubusercontent.com/' + [owner,repo,revision,path].join('/'),
      'https://cdn.jsdelivr.net/gh/' + owner + '/' + repo + '@' + revision + '/' + path
    ];
    let raw;
    for (const url of mirrors) {
      try {
        raw = await (await fetchFile(url)).text();
        if (raw.length < 500) throw Error();
        break;
      } catch { raw = null; }
    }
    if (!raw) throw Error();
    if (path.endsWith('.txt')) return raw;
    if (owner === 'COST-ELTeC') {
      const match = raw.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) ||
        raw.match(/<\/front>([\s\S]*?)<\/text>/i);
      if (!match) throw Error();
      // Some editions have malformed XML. Keep their paragraph boundaries as plain text.
      return match[1].replace(/<\/(p|div|head)>/gi,'\n').replace(/<[^>]+>/g,'')
        .replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
        .replace(/&quot;/g,'"').replace(/&apos;/g,"'");
    }
    const doc = new DOMParser().parseFromString(raw,'application/xml');
    const body = doc.getElementsByTagNameNS('*','body')[0];
    if (!body) throw Error();
    body.querySelectorAll('note,ref,pb,sic,orig').forEach(node => node.remove());
    return Array.from(body.querySelectorAll('p,head')).filter(node => !node.querySelector('p'))
      .map(node => node.textContent.trim().replace(/\s+/g,' ')).join('\n');
  }
  try {
    const books = await (await fetchFile('catalog.json')).json();
    const id = new URLSearchParams(location.search).get('book');
    const book = books.find(item => item.id === id);
    if (!book) {
      function link(item, recent) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '?book=' + item.id;
        const title = document.createElement('strong');
        title.textContent = item.title;
        a.append(title, recent ? 'Страница ' + ((load(item.id).page || 0) + 1) : item.author);
        li.append(a);
        return li;
      }
      const history = books.filter(item => load(item.id).time).sort((a,b) => load(b.id).time-load(a.id).time);
      byId('recent').replaceChildren(...history.map(item => link(item,true)));
      byId('history').hidden = !history.length;
      function filter() {
        const term = byId('search').value.trim().toLocaleLowerCase('ru');
        const results = books.filter(b => (b.title+' '+b.author).toLocaleLowerCase('ru').includes(term));
        byId('list').replaceChildren(...results.map(item => link(item,false)));
        if (!results.length) byId('list').textContent = 'Книги не найдены';
      }
      byId('search').oninput = filter;
      filter();
      byId('shelf').hidden = false;
    } else {
      byId('back').href = './';
      byId('back').textContent = '← К книгам';
      const text = await readBook(book);
      const pages = [];
      let chunk = '';
      for (const line of text.split('\n')) {
        const paragraph = line.trim();
        if (!paragraph) continue;
        // Split very long paragraphs at word boundaries, keeping ordinary paragraphs together.
        for (const part of paragraph.match(/.{1,850}(?:\s+|$)|\S+/gu) || []) {
          if (chunk.length + part.length > 1000 && chunk) { pages.push(chunk); chunk = ''; }
          chunk += (chunk ? '\n' : '') + part.trim();
        }
      }
      if (chunk) pages.push(chunk);
      if (!pages.length) throw Error();
      const state = load(id);
      const valid = value => Number.isInteger(value) && value >= 0 && value < pages.length;
      let page = valid(state.page) ? state.page : 0;
      function save() {
        state.page = page;
        state.time = Date.now();
        try { localStorage.setItem(prefix + id, JSON.stringify(state)); }
        catch { byId('note').textContent = 'На этом устройстве сохранить место не удалось.'; }
      }
      function show() {
        byId('content').textContent = pages[page];
        byId('counter').textContent = (page+1) + ' / ' + pages.length;
        byId('prev').disabled = page === 0;
        byId('next').disabled = page === pages.length-1;
        byId('jump').hidden = !valid(state.mark);
        byId('note').textContent = valid(state.mark) ? 'Закладка на странице ' + (state.mark+1) : '';
        save();
        window.scrollTo(0,0);
      }
      byId('title').textContent = book.title;
      byId('author').textContent = book.author;
      byId('source').href = book.source;
      byId('prev').onclick = () => { if (page > 0) { page--; show(); } };
      byId('next').onclick = () => { if (page+1 < pages.length) { page++; show(); } };
      byId('mark').onclick = () => { state.mark = page; show(); };
      byId('jump').onclick = () => { if (valid(state.mark)) { page = state.mark; show(); } };
      byId('reader').hidden = false;
      show();
    }
    byId('loading').hidden = true;
  } catch {
    byId('loading').textContent = 'Не удалось загрузить книгу или каталог. Обнови страницу, чтобы повторить.';
  }
})();
