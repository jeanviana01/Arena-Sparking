  'use strict';
  const get = (id) => document.getElementById(id);
  const key = 'arenasparking.championship.v1';
  const publicFile = 'campeonato-resultados.json';
  const local = location.protocol === 'file:';
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  let state = { players: [], fights: [] };

  function validate(data) {
    if (!Array.isArray(data?.players) || !Array.isArray(data.fights)) throw new Error('Dados inválidos');
    const names = new Set();
    for (const player of data.players) {
      if (typeof player?.name !== 'string' || !player.name.trim() || names.has(player.name) ||
          typeof player.disqualified !== 'boolean' || typeof player.reason !== 'string') throw new Error('Participante inválido');
      names.add(player.name);
    }
    for (const fight of data.fights) {
      if (!fight || !names.has(fight.winner) || !names.has(fight.loser) || fight.winner === fight.loser) throw new Error('Combate inválido');
    }
    return data;
  }

  function notify(text, error = false) {
    get('notice').textContent = text;
    get('notice').toggleAttribute('data-error', error);
  }

  function save(next, text) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      notify('O navegador não conseguiu salvar os dados.', true);
      return false;
    }
    state = next;
    render();
    notify(text);
    return true;
  }

  function fillSelect(id, players) {
    const select = get(id);
    const previous = select.value;
    select.replaceChildren(new Option('Selecione um participante', '', true, true));
    select.options[0].disabled = true;
    for (const { name } of players) select.add(new Option(name, name));
    if (players.some(({ name }) => name === previous)) select.value = previous;
  }

  function renderList(id, entries, empty) {
    const list = get(id);
    list.replaceChildren();
    for (const text of entries.length ? entries : [empty]) {
      const item = document.createElement('li');
      item.textContent = text;
      list.append(item);
    }
  }

  function render() {
    const { players, fights } = state;
    const active = players.filter((player) => !player.disqualified);
    if (local) {
      fillSelect('winner', active);
      fillSelect('loser', active);
      fillSelect('status-player', players);
      get('save-fight').disabled = active.length < 2;
      get('save-status').disabled = players.length === 0;
    }

    const totals = new Map(players.map(({ name }) => [name, { wins: 0, losses: 0 }]));
    for (const { winner, loser } of fights) {
      totals.get(winner).wins++;
      totals.get(loser).losses++;
    }
    const ranked = active.map(({ name }) => ({ name, ...totals.get(name) }))
      .sort((a, b) => b.wins - a.wins || a.losses - b.losses || collator.compare(a.name, b.name));
    const table = get('ranking');
    table.replaceChildren();
    if (ranked.length === 0) {
      const cell = table.insertRow().insertCell();
      cell.colSpan = 4;
      cell.textContent = 'Nenhum participante classificado.';
    }
    let position = 0;
    ranked.forEach(({ name, wins, losses }, index) => {
      const previous = ranked[index - 1];
      if (!previous || previous.wins !== wins || previous.losses !== losses) position = index + 1;
      const row = table.insertRow();
      [position, name, wins, losses].forEach((value) => { row.insertCell().textContent = value; });
    });

    renderList('fights', [...fights].reverse().map(({ winner, loser }) => winner + ' venceu ' + loser), 'Nenhum combate registrado.');
    renderList('disqualified', players.filter((player) => player.disqualified)
      .map(({ name, reason }) => reason ? name + ' — ' + reason : name), 'Nenhum participante desclassificado.');
  }

  async function load() {
    if (local) {
      try {
        const saved = localStorage.getItem(key);
        if (saved !== null) state = validate(JSON.parse(saved));
        if (Array.isArray(state.january2027Selection)) {
          get('selection-nicks').value = state.january2027Selection.join('\n');
        }
        get('gestao').hidden = false;
      } catch {
        get('gestao').hidden = false;
        get('gestao').inert = true;
        notify('Não foi possível carregar os dados locais do campeonato.', true);
      }
    } else {
      try {
        const response = await fetch(publicFile, { cache: 'no-store' });
        if (!response.ok) throw new Error('Resultados indisponíveis');
        state = validate(await response.json());
      } catch {
        render();
        const warning = document.createElement('p');
        warning.className = 'muted';
        warning.textContent = 'Os resultados publicados estão indisponíveis no momento.';
        get('tabela').after(warning);
        return;
      }
    }
    render();
  }

  if (local) {
    get('participant-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = get('participant');
      const name = input.value.trim();
      if (!name || state.players.some((player) => collator.compare(player.name, name) === 0)) {
        notify('Informe um nick válido que ainda não esteja cadastrado.', true);
        return;
      }
      if (save({ ...state, players: [...state.players, { name, disqualified: false, reason: '' }] }, 'Participante adicionado.')) input.value = '';
    });
    get('fight-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const winner = get('winner').value;
      const loser = get('loser').value;
      const active = (name) => state.players.some((player) => player.name === name && !player.disqualified);
      if (winner === loser || !active(winner) || !active(loser)) {
        notify('Selecione dois participantes ativos e diferentes.', true);
        return;
      }
      if (save({ ...state, fights: [...state.fights, { winner, loser }] }, 'Combate registrado.')) {
        get('winner').value = '';
        get('loser').value = '';
      }
    });
    get('status-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const name = get('status-player').value;
      const disqualified = get('action').value === 'disqualify';
      const reason = get('reason');
      const player = state.players.find((entry) => entry.name === name);
      if (!player || player.disqualified === disqualified) {
        notify('Selecione um participante com situação compatível com essa ação.', true);
        return;
      }
      const players = state.players.map((entry) => entry === player
        ? { ...entry, disqualified, reason: disqualified ? reason.value.trim() : '' }
        : entry);
      if (save({ ...state, players }, disqualified ? 'Participante desclassificado.' : 'Participante reintegrado.')) reason.value = '';
    });
    get('selection-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = get('selection-nicks');
      const nicks = input.value.split(/\r?\n/).map((nick) => nick.trim().replace(/\s+/g, ' ')).filter(Boolean);
      const unique = nicks.every((nick, index) => nicks.findIndex((other) => collator.compare(other, nick) === 0) === index);
      if (nicks.length !== 8 || !unique || nicks.some((nick) => nick.length > 64)) {
        notify('Informe oito nicks diferentes, um por linha, com até 64 caracteres cada.', true);
        return;
      }
      if (save({ ...state, january2027Selection: nicks }, 'Oito selecionados confirmados. Exporte os resultados para publicar a seleção.')) {
        input.value = nicks.join('\n');
      }
    });
    get('export').addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = publicFile;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  load();
