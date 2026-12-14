  'use strict';
  const storageKey = 'arenasparking.v1';
  const get = (id) => document.getElementById(id);
  const playerForm = get('player-form');
  const matchForm = get('match-form');
  const nickname = get('nickname');
  const winner = get('winner');
  const loser = get('loser');
  const feedback = get('feedback');
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  const percent = new Intl.NumberFormat('pt-BR', { style: 'percent' });
  const ranks = [
    { name: 'Zeno', style: 'zeno', minimum: 50 },
    { name: 'Anjo', style: 'anjo', minimum: 30 },
    { name: 'Deus da Destruição', style: 'destruicao', minimum: 20 },
    { name: 'Kaioshin', style: 'kaioshin', minimum: 10 },
    { name: 'Humano', style: 'humano', minimum: 3 },
    { name: 'Inseto', style: 'inseto', minimum: 0 }
  ];
  let state = { players: [], matches: [] };

  function rankBadge(rank) {
    const badge = document.createElement('span');
    badge.className = 'rank rank-' + rank.style;
    badge.textContent = rank.name;
    return badge;
  }

  function renderRankLadder() {
    ranks.forEach((rank, index) => {
      const item = document.createElement('li');
      item.className = 'rank-' + rank.style;
      const range = document.createElement('small');
      range.textContent = index === 0
        ? rank.minimum + '+ vitórias'
        : rank.minimum + '–' + (ranks[index - 1].minimum - 1) + ' vitórias';
      item.append(rankBadge(rank), range);
      get('rank-ladder').append(item);
    });
  }

  function message(text, error = false) {
    feedback.textContent = text;
    feedback.classList.toggle('error', error);
  }

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      const data = JSON.parse(saved);
      if (!Array.isArray(data.players) || !Array.isArray(data.matches)) throw new Error('Dados inválidos');
      state = data;
    }
  } catch {
    message('Não foi possível ler os dados salvos. Confira se o navegador permite armazenamento local.', true);
    playerForm.querySelector('button').disabled = true;
  }

  function save(next, confirmation) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      message('Não foi possível salvar. Confira se o navegador permite armazenamento local.', true);
      return false;
    }
    state = next;
    render();
    message(confirmation);
    return true;
  }

  function fillSelect(select, players) {
    const previous = select.value;
    select.replaceChildren(new Option('Selecione um jogador', ''));
    select.options[0].disabled = true;
    for (const player of players) select.add(new Option(player, player));
    select.value = players.includes(previous) ? previous : '';
    select.disabled = players.length < 2;
  }

  function render() {
    const { players, matches } = state;
    const alphabetical = [...players].sort(collator.compare);
    fillSelect(winner, alphabetical);
    fillSelect(loser, alphabetical);
    get('record').disabled = players.length < 2;
    get('match-help').hidden = players.length >= 2;
    get('player-count').textContent = players.length;
    get('match-count').textContent = matches.length;

    const totals = new Map(players.map((name) => [name, { name, wins: 0, losses: 0 }]));
    for (const match of matches) {
      totals.get(match.winner).wins++;
      totals.get(match.loser).losses++;
    }
    const ordered = [...totals.values()].sort((a, b) =>
      b.wins - a.wins || a.losses - b.losses || collator.compare(a.name, b.name));
    const ranking = get('ranking');
    ranking.replaceChildren();
    if (ordered.length === 0) {
      const cell = ranking.insertRow().insertCell();
      cell.colSpan = 6;
      cell.textContent = 'Nenhum jogador cadastrado.';
    }
    let position = 0;
    ordered.forEach(({ name, wins, losses }, index) => {
      const previous = ordered[index - 1];
      if (!previous || wins !== previous.wins || losses !== previous.losses) position = index + 1;
      const row = ranking.insertRow();
      const rate = wins + losses ? percent.format(wins / (wins + losses)) : '—';
      const rank = ranks.find((tier) => wins >= tier.minimum);
      [position, name, rankBadge(rank), wins, losses, rate].forEach((value, column) => {
        const cell = row.insertCell();
        if (column === 2) {
          cell.append(value);
          return;
        }
        cell.textContent = value;
        if (column === 3) cell.className = 'wins';
        if (column === 4) cell.className = 'losses';
      });
    });

    const history = get('history');
    history.replaceChildren();
    get('empty-history').hidden = matches.length > 0;
    for (let index = matches.length - 1; index >= 0; index--) {
      const match = matches[index];
      const entry = document.createElement('li');
      entry.className = 'split';
      const names = document.createElement('span');
      names.className = 'match-name';
      const victor = document.createElement('strong');
      victor.className = 'wins';
      victor.textContent = match.winner;
      names.append(victor, ' venceu ', match.loser);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'secondary';
      remove.textContent = 'Remover';
      remove.setAttribute('aria-label', 'Remover resultado: ' + names.textContent);
      remove.addEventListener('click', () => {
        if (!confirm('Remover este resultado? A classificação será atualizada.')) return;
        if (save({ ...state, matches: matches.filter((_, i) => i !== index) }, 'Resultado removido.')) {
          get('record').focus();
        }
      });
      entry.append(names, remove);
      history.append(entry);
    }
  }

  playerForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nickname.value.trim().replace(/\s+/g, ' ').normalize();
    if (!name) {
      message('Digite um apelido para o jogador.', true);
      nickname.focus();
      return;
    }
    if (state.players.some((player) => collator.compare(player, name) === 0)) {
      message('Já existe um jogador com esse apelido.', true);
      nickname.focus();
      return;
    }
    if (save({ ...state, players: [...state.players, name] }, name + ' entrou na arena.')) {
      playerForm.reset();
      nickname.focus();
    }
  });

  matchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const match = { winner: winner.value, loser: loser.value };
    if (match.winner === match.loser) {
      message('Escolha jogadores diferentes para a luta.', true);
      loser.focus();
      return;
    }
    if (!state.players.includes(match.winner) || !state.players.includes(match.loser)) return;
    if (save({ ...state, matches: [...state.matches, match] }, 'Resultado registrado.')) {
      winner.value = '';
      loser.value = '';
      winner.focus();
    }
  });

  renderRankLadder();
  render();
