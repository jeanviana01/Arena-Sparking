  'use strict';
  const ranking = document.getElementById('ranking');
  const demoNames = ['Akira do Trovão', 'Hana da Aurora', 'Ryo Punho Solar', 'Mei Vento de Jade',
    'Takeshi Rocha', 'Yuna Faísca', 'Daichi do Ki', 'Sora Vento Norte'];
  const demo = {
    players: demoNames.map((name) => ({ name })),
    fights: [[0, 7], [3, 4], [1, 6], [2, 5], [0, 3], [1, 2], [2, 3], [0, 1]]
      .map(([winner, loser]) => ({ winner: demoNames[winner], loser: demoNames[loser] }))
  };

  function buildRounds({ players, fights }) {
    const size = Math.max(8, 2 ** Math.ceil(Math.log2(players.length || 1)));
    let seeds = [0];
    for (let width = 2; width <= size; width *= 2) {
      seeds = seeds.flatMap((seed) => [seed, width - 1 - seed]);
    }

    const byName = new Map(players.map((player) => [player.name, player]));
    const encounters = new Map(players.map(({ name }) => [name, new Map()]));
    for (const fight of fights) {
      if (fight.winner === fight.loser || !byName.has(fight.winner) || !byName.has(fight.loser)) continue;
      encounters.get(fight.winner).set(fight.loser, fight.winner);
      encounters.get(fight.loser).set(fight.winner, fight.winner);
    }

    // undefined marks an undecided slot. null marks a confirmed empty slot.
    let slots = seeds.map((seed) => players[seed] ?? null);
    const rounds = [];
    while (slots.length > 1) {
      const matches = [];
      for (let i = 0; i < slots.length; i += 2) {
        const first = slots[i];
        const second = slots[i + 1];
        const eligible = (player) => player?.disqualified ? null : player;
        const left = eligible(first);
        const right = eligible(second);
        let winner;
        if (left !== undefined && right !== undefined) {
          if (left === null || right === null) winner = left ?? right;
          else winner = byName.get(encounters.get(left.name).get(right.name));
        }
        matches.push({ first, second, winner });
      }
      rounds.push(matches);
      slots = matches.map((match) => match.winner);
    }
    return rounds;
  }

  function makeSlot(player, champion = false) {
    const slot = document.createElement('div');
    slot.className = champion ? 'bracket-slot bracket-champion' : 'bracket-slot';
    if (!player) slot.setAttribute('data-empty', '');
    if (player?.disqualified) {
      slot.setAttribute('data-disqualified', '');
      slot.title = 'Desclassificado';
    }
    slot.textContent = player?.name ?? (player === null ? 'Sem adversário' : 'A definir');
    if (champion) {
      const arcs = document.querySelector('.scoreboard > .scoreboard-arcs').cloneNode(true);
      arcs.querySelector('defs').remove();
      slot.prepend(arcs);
    }
    return slot;
  }

  function makeRound(matches, side, label) {
    const column = document.createElement('div');
    column.className = 'bracket-round';
    column.dataset.side = side;
    column.setAttribute('role', 'group');
    column.setAttribute('aria-label', label);
    for (const { first, second } of matches) {
      const match = document.createElement('div');
      match.className = 'bracket-match';
      match.append(makeSlot(first), makeSlot(second));
      column.append(match);
    }
    return column;
  }

  function render(data) {
    if (!Array.isArray(data?.players) || !Array.isArray(data.fights)) throw new Error('Classificação inválida');
    const showDemo = data.players.length === 0 && data.fights.length === 0;
    document.getElementById('demo-note').hidden = !showDemo;
    const rounds = buildRounds(showDemo ? demo : data);
    const final = rounds.pop();
    const [{ first, second, winner }] = final;
    const bracket = document.createElement('div');
    bracket.className = 'bracket';
    bracket.style.setProperty('--columns', rounds.length * 2 + 1);
    rounds.forEach((matches, index) => {
      bracket.append(makeRound(matches.slice(0, matches.length / 2), 'left', 'Lado esquerdo · fase ' + (index + 1)));
    });

    const center = document.createElement('div');
    center.className = 'bracket-final';
    const finalTitle = document.createElement('h3');
    finalTitle.textContent = 'Final';
    const championTitle = document.createElement('h3');
    championTitle.textContent = 'Campeão';
    center.append(championTitle, makeSlot(winner, true), finalTitle, makeSlot(first), makeSlot(second));
    bracket.append(center);

    for (let index = rounds.length - 1; index >= 0; index--) {
      const matches = rounds[index];
      bracket.append(makeRound(matches.slice(matches.length / 2), 'right', 'Lado direito · fase ' + (index + 1)));
    }
    ranking.replaceChildren(bracket);
  }

  async function load() {
    try {
      let data;
      if (arenaApi.enabled) {
        data = await arenaApi.request('championship');
        waiting = data.waitlist;
        renderWaitlist();
      } else if (location.protocol === 'file:') {
        const saved = localStorage.getItem('arenasparking.championship.v1');
        data = saved ? JSON.parse(saved) : { players: [], fights: [] };
      } else {
        const response = await fetch('./campeonato-resultados.json', { cache: 'no-store' });
        if (!response.ok) throw new Error('Resultados indisponíveis');
        data = await response.json();
      }
      render(data);
      applyWaitlistSelection(data.january2027Selection);
    } catch {
      ranking.textContent = 'A classificação está indisponível no momento.';
    }
  }

  const waitlistKey = 'arenasparking.championship.waitlist.2027-01';
  const waitlistForm = document.getElementById('waitlist-form');
  const waitlistNick = document.getElementById('waitlist-nick');
  const waitlistStatus = document.getElementById('waitlist-status');
  const waitlistEntries = document.getElementById('waitlist-entries');
  const waitlistEmpty = document.getElementById('waitlist-empty');
  const waitlistMore = document.getElementById('waitlist-more');
  const waitlistLess = document.getElementById('waitlist-less');
  const nickCollator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  const waitlistPageSize = 5;
  let waitlistLimit = waitlistPageSize;
  let waiting = [];
  let selected = [];

  function isSelected(nick) {
    return selected.some((entry) => nickCollator.compare(entry, nick) === 0);
  }

  function applyWaitlistSelection(nicks) {
    if (!Array.isArray(nicks) || nicks.length !== 8 ||
        nicks.some((nick, index) => typeof nick !== 'string' || !nick.trim() ||
          nicks.slice(0, index).some((other) => nickCollator.compare(other, nick) === 0))) return;
    selected = nicks;
    renderWaitlist();
  }

  function waitlistMessage(text, error = false) {
    waitlistStatus.textContent = text;
    waitlistStatus.toggleAttribute('data-error', error);
  }

  function renderWaitlist() {
    const pending = waiting.filter((nick) => !isSelected(nick));
    waitlistEntries.replaceChildren();
    waitlistEmpty.hidden = pending.length > 0;
    waitlistMore.hidden = pending.length <= waitlistLimit;
    waitlistLess.hidden = waitlistLimit <= waitlistPageSize || pending.length <= waitlistPageSize;
    for (const nick of pending.slice(0, waitlistLimit)) {
      const entry = document.createElement('li');
      entry.textContent = nick;
      waitlistEntries.append(entry);
    }
  }

  waitlistMore.addEventListener('click', () => {
    waitlistLimit += waitlistPageSize;
    renderWaitlist();
    if (waitlistMore.hidden) waitlistLess.focus();
  });
  waitlistLess.addEventListener('click', () => {
    waitlistLimit = Math.max(waitlistPageSize, waitlistLimit - waitlistPageSize);
    renderWaitlist();
    if (waitlistLess.hidden) waitlistMore.focus();
  });

  if (!arenaApi.enabled) try {
    const saved = localStorage.getItem(waitlistKey);
    if (saved !== null) {
      const entries = JSON.parse(saved);
      if (!Array.isArray(entries) || entries.some((nick) => typeof nick !== 'string' || !nick.trim())) {
        throw new Error('Lista inválida');
      }
      waiting = entries;
    }
  } catch {
    waitlistMessage('Não foi possível carregar a lista deste navegador.', true);
    waitlistForm.querySelector('button').disabled = true;
  }
  renderWaitlist();

  waitlistForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const nick = waitlistNick.value.trim().replace(/\s+/g, ' ');
    if (isSelected(nick)) {
      waitlistMessage('Esse nick já foi selecionado para o próximo campeonato.', true);
      return;
    }
    if (!nick || waiting.some((entry) => nickCollator.compare(entry, nick) === 0)) {
      waitlistMessage(nick ? 'Esse nick já está na lista de espera.' : 'Informe seu nick do jogo.', true);
      waitlistNick.focus();
      return;
    }
    if (arenaApi.enabled) {
      const submit = waitlistForm.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const data = await arenaApi.request('waitlist', { body: { nick } });
        waiting = data.waitlist;
        renderWaitlist();
        waitlistNick.value = '';
        waitlistMessage('Nick adicionado à lista de espera.');
      } catch (error) {
        waitlistMessage(error.message, true);
      } finally {
        submit.disabled = false;
      }
      return;
    }
    const next = [...waiting, nick];
    try {
      localStorage.setItem(waitlistKey, JSON.stringify(next));
    } catch {
      waitlistMessage('Não foi possível salvar o nick neste navegador.', true);
      return;
    }
    waiting = next;
    renderWaitlist();
    waitlistNick.value = '';
    waitlistMessage('Nick adicionado à lista de espera.');
  });
  if (arenaApi.enabled) document.getElementById('waitlist-description').textContent = 'As inscrições entram na fila compartilhada do próximo campeonato.';
  load();
