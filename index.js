  'use strict';
  const storageKey = 'arenasparking.v1';
  const get = (id) => document.getElementById(id);
  get('open-rules').addEventListener('click', () => get('rules-dialog').showModal());
  const profileKey = 'arenasparking.profile.v1';
  const gameNick = get('game-nick');
  const steamNick = get('steam-nick');
  const profileStatus = get('profile-status');
  let registeredGameNick = '';

  function showProfileStatus(message, error = false) {
    profileStatus.textContent = message;
    profileStatus.toggleAttribute('data-error', error);
  }

  function withRegisteredPlayer(current, profile) {
    const playerExists = current.players.some((name) => collator.compare(name, profile.gameNick) === 0);
    const players = playerExists ? current.players : [...current.players, profile.gameNick];
    return { ...current, players, profile };
  }

  try {
    const profile = arenaApi.enabled
      ? JSON.parse(localStorage.getItem(profileKey))
      : JSON.parse(localStorage.getItem(storageKey))?.profile ?? JSON.parse(localStorage.getItem(profileKey));
    if (profile && typeof profile.gameNick === 'string' && typeof profile.steamNick === 'string') {
      gameNick.value = profile.gameNick;
      steamNick.value = profile.steamNick;
      registeredGameNick = profile.gameNick;
    }
  } catch {
    showProfileStatus('Não foi possível ler o cadastro salvo.', true);
  }

  get('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const profile = { gameNick: gameNick.value.trim().replace(/\s+/g, ' '), steamNick: steamNick.value.trim() };
    if (!profile.gameNick || !profile.steamNick) {
      showProfileStatus('Preencha os dois nicks para salvar.', true);
      (profile.gameNick ? steamNick : gameNick).focus();
      return;
    }
    if (arenaApi.enabled) {
      const submit = get('profile-form').querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const updated = await arenaApi.request('register', { body: profile });
        registeredGameNick = profile.gameNick;
        try { localStorage.setItem(profileKey, JSON.stringify(profile)); } catch { /* Ranking stays shared. */ }
        gameNick.value = profile.gameNick;
        steamNick.value = profile.steamNick;
        rankIndex = ranks.length - 1;
        showOfficialRanking(updated);
        showProfileStatus('Cadastro salvo. Você entrou no rank Inseto.');
      } catch (error) {
        showProfileStatus(error.message, true);
      } finally {
        submit.disabled = false;
      }
      return;
    }
    try {
      const saved = localStorage.getItem(storageKey);
      const current = saved === null ? { players: [], matches: [] } : JSON.parse(saved);
      if (!Array.isArray(current?.players) || !Array.isArray(current.matches)) throw new Error('Classificação inválida');
      const updated = withRegisteredPlayer(current, profile);
      if (updated.players === current.players) {
        showProfileStatus('Nick já está sendo utilizado.', true);
        gameNick.focus();
        return;
      }
      localStorage.setItem(storageKey, JSON.stringify(updated));
      registeredGameNick = profile.gameNick;
      gameNick.value = profile.gameNick;
      steamNick.value = profile.steamNick;
      rankIndex = ranks.length - 1;
      showOfficialRanking(updated);
      showProfileStatus('Cadastro salvo. Você entrou no rank Inseto.');
    } catch {
      showProfileStatus('Não foi possível salvar o cadastro neste navegador.', true);
    }
  });

  async function animateCombat() {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;
    const canvas = get('hero-combo').querySelector('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;

    // Each pose has its own beat. Keep a short blend between drawings to retain crisp contacts.
    const choreography = [
      ['arena-impacto.png', 125],
      ['arena-contra-ataque.png', 130],
      ['arena-prepara-chute.png', 95],
      ['arena-chute.png', 155],
      ['arena-recuo.png', 120]
    ];
    const frames = await Promise.all(choreography.map(async ([src, duration]) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return { image, duration };
    }));
    const duration = frames.reduce((sum, frame) => sum + frame.duration, 0);
    let inView = false;
    let request = 0;
    let timeInLoop = 0;
    let previousTime;

    function draw(time) {
      if (previousTime !== undefined) timeInLoop = (timeInLoop + time - previousTime) % duration;
      previousTime = time;
      let frameTime = timeInLoop;
      let index = 0;
      while (frameTime >= frames[index].duration) frameTime -= frames[index++].duration;

      const frame = frames[index];
      const next = frames[(index + 1) % frames.length];
      const blend = Math.max(0, (frameTime - (frame.duration - 38)) / 38);
      context.globalAlpha = 1;
      context.drawImage(frame.image, 0, 0, canvas.width, canvas.height);
      if (blend > 0) {
        context.globalAlpha = blend;
        context.drawImage(next.image, 0, 0, canvas.width, canvas.height);
      }
      canvas.hidden = false;
      request = requestAnimationFrame(draw);
    }

    function updatePlayback() {
      const active = inView && !document.hidden && !reducedMotion.matches;
      if (active && !request) request = requestAnimationFrame(draw);
      if (!active) {
        cancelAnimationFrame(request);
        request = 0;
        previousTime = undefined;
      }
      if (reducedMotion.matches) canvas.hidden = true;
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      updatePlayback();
    });
    observer.observe(canvas.closest('.hero'));
    document.addEventListener('visibilitychange', updatePlayback);
    reducedMotion.addEventListener('change', updatePlayback);
  }

  animateCombat().catch(() => { /* Keep the original banner if a frame is unavailable. */ });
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

  function demoState() {
    const roster = [
      ['NebulaX', 'ShinKairo', 'AtlasKi', 'LunaOmega', 'OrionPrime'],
      ['AstraVeloz', 'VentoCeleste', 'LyraKi', 'PrismaZero', 'NoxAzul'],
      ['RupturaRoxa', 'MagmaPulse', 'KuroVortex', 'RaioSolar', 'FuriaNova'],
      ['MikaAstral', 'RyuDoVale', 'LuaCrescente', 'TaroZen', 'EcoEstelar'],
      ['KaiRelampago', 'BiaCometa', 'NoiteViva', 'KenAero', 'SoraFlash'],
      ['MiniKi', 'DaniDash', 'Faísca', 'PingoNinja', 'Boltinho']
    ];
    const winsByRank = [
      [63, 59, 55, 52, 50], [46, 42, 38, 34, 30], [28, 26, 24, 22, 20],
      [18, 16, 14, 12, 10], [8, 7, 6, 4, 3], [2, 2, 1, 1, 0]
    ];
    const players = roster.flat();
    const remainingWins = winsByRank.flat();
    const matches = [];
    for (let round = 0; round < Math.max(...remainingWins); round++) {
      players.forEach((winner, index) => {
        if (round >= remainingWins[index]) return;
        const offset = 1 + (round % (players.length - 1));
        const loser = players[(index + offset) % players.length];
        matches.push({ winner, loser });
      });
    }
    return { players, matches };
  }

  function rankBadge(rank) {
    const badge = document.createElement('span');
    badge.className = 'rank rank-' + rank.style;
    badge.textContent = rank.name;
    return badge;
  }

  function renderRankLadder() {
    const electricFrame = document.querySelector('.stats .ki-arcs');
    ranks.forEach((rank, index) => {
      const item = document.createElement('li');
      item.className = 'rank-' + rank.style;
      const range = document.createElement('small');
      range.textContent = index === 0
        ? rank.minimum + '+ vitórias'
        : rank.minimum + '–' + (ranks[index - 1].minimum - 1) + ' vitórias';
      item.append(electricFrame.cloneNode(true), rankBadge(rank), range);
      get('rank-ladder').append(item);
    });
  }

  if (!arenaApi.enabled) try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      const data = JSON.parse(saved);
      if (!Array.isArray(data.players) || !Array.isArray(data.matches)) throw new Error('Dados inválidos');
      state = data;
    }
    const legacyNick = registeredGameNick.trim().replace(/\s+/g, ' ');
    if (legacyNick && steamNick.value.trim()) {
      const updated = withRegisteredPlayer(state, { gameNick: legacyNick, steamNick: steamNick.value.trim() });
      if (updated.players !== state.players) {
        localStorage.setItem(storageKey, JSON.stringify(updated));
        state = updated;
      }
    }
  } catch (error) {
    console.warn("Não foi possível ler os dados da arena.", error);
  }

  function orderedPlayers() {
    const { players, matches } = state;
    get('player-count').textContent = players.length;
    get('match-count').textContent = matches.length;

    const totals = new Map(players.map((name) => [name, { name, wins: 0, losses: 0 }]));
    for (const match of matches) {
      totals.get(match.winner).wins++;
      totals.get(match.loser).losses++;
    }
    return [...totals.values()].sort((a, b) =>
      b.wins - a.wins || a.losses - b.losses || collator.compare(a.name, b.name));
  }

  function renderRankWindow(ordered, rankIndex, limit, highlightedName) {
    const activeRank = ranks[rankIndex];
    get('rank-window').className = 'rank-window rank-' + activeRank.style;
    get('current-rank').textContent = activeRank.name;
    const ranking = get('ranking');
    ranking.replaceChildren();
    let position = 0;
    let playerCount = 0;
    ordered.forEach(({ name, wins, losses }, index) => {
      const previous = ordered[index - 1];
      if (!previous || wins !== previous.wins || losses !== previous.losses) position = index + 1;
      const rank = ranks.find((tier) => wins >= tier.minimum);
      if (rank !== activeRank) return;
      playerCount++;
      if (playerCount > limit) return;
      const row = ranking.insertRow();
      if (name === highlightedName) {
        row.className = 'my-ranking-row';
        row.tabIndex = -1;
      }
      const rate = wins + losses ? percent.format(wins / (wins + losses)) : '—';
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
    get('more-players').hidden = playerCount <= limit;
    if (ranking.rows.length === 0) {
      const cell = ranking.insertRow().insertCell();
      cell.colSpan = 6;
      cell.textContent = 'Nenhum jogador neste rank.';
    }
  }

  const historyPageSize = 5;
  let historyPages = 1;

  function renderMatchHistory() {
    const { matches } = state;
    const history = get('history');
    const visibleCount = Math.min(matches.length, historyPages * historyPageSize);
    while (history.children.length > visibleCount) history.lastElementChild.remove();
    const next = matches.length - history.children.length;
    const end = matches.length - visibleCount;
    get('empty-history').hidden = matches.length > 0;
    for (let index = next - 1; index >= end; index--) {
      const match = matches[index];
      const entry = document.createElement('li');
      entry.className = 'split';
      const names = document.createElement('span');
      names.className = 'match-name';
      const victor = document.createElement('strong');
      victor.className = 'wins';
      victor.textContent = match.winner;
      names.append(victor, ' venceu ', match.loser);
      entry.append(names);
      history.append(entry);
    }
    get('more-history').hidden = end === 0;
    get('less-history').hidden = historyPages === 1;
  }

  let officialState = state;
  let showDemo = new URLSearchParams(location.search).get('demo') === '1' || state.players.length === 0;
  if (showDemo) state = demoState();
  get('demo-notice').hidden = !showDemo;
  get('demo-link').hidden = showDemo;
  renderRankLadder();
  let ordered = orderedPlayers();
  let rankIndex = 0;
  const playerPageSize = 5;
  let playerLimit = playerPageSize;
  function showOfficialRanking(updated) {
    state = officialState = updated;
    showDemo = false;
    get('demo-notice').hidden = true;
    get('demo-link').hidden = false;
    ordered = orderedPlayers();
    playerLimit = playerPageSize;
    renderRankWindow(ordered, rankIndex, playerLimit);
    historyPages = 1;
    get('history').replaceChildren();
    renderMatchHistory();
  }
  function findRegisteredPlayer() {
    const nick = registeredGameNick.trim().replace(/\s+/g, ' ');
    return ordered.find(({ name }) => collator.compare(name, nick) === 0);
  }

  function selectPlayerRank(player) {
    rankIndex = ranks.findIndex(({ minimum }) => player.wins >= minimum);
    const rank = ranks[rankIndex];
    const sameRank = ordered.filter(({ wins }) => ranks.find(({ minimum }) => wins >= minimum) === rank);
    const numberInRank = sameRank.indexOf(player) + 1;
    playerLimit = Math.ceil(numberInRank / playerPageSize) * playerPageSize;
    return rank;
  }
  function changeRank(direction) {
    rankIndex = (rankIndex + direction + ranks.length) % ranks.length;
    playerLimit = playerPageSize;
    renderRankWindow(ordered, rankIndex, playerLimit);
  }
  get('previous-rank').addEventListener('click', () => changeRank(-1));
  get('next-rank').addEventListener('click', () => changeRank(1));
  get('more-players').addEventListener('click', () => {
    playerLimit += playerPageSize;
    renderRankWindow(ordered, rankIndex, playerLimit);
  });
  get('view-my-ranking').addEventListener('click', () => {
    const nick = registeredGameNick.trim().replace(/\s+/g, ' ');
    if (!nick) {
      showProfileStatus('Salve seu cadastro para consultar seu ranking.', true);
      gameNick.focus();
      return;
    }
    if (showDemo && officialState.players.length) showOfficialRanking(officialState);
    const player = showDemo ? undefined : findRegisteredPlayer();
    if (!player) {
      showProfileStatus('Seu nick salvo ainda não aparece na classificação oficial.', true);
      return;
    }
    const rank = selectPlayerRank(player);
    renderRankWindow(ordered, rankIndex, playerLimit, player.name);
    const row = get('ranking').querySelector('.my-ranking-row');
    showProfileStatus('Posição ' + row.cells[0].textContent + ' na classificação geral · ' + rank.name + '.');
    row.focus();
  });
  const initialPlayer = showDemo ? undefined : findRegisteredPlayer();
  if (initialPlayer) selectPlayerRank(initialPlayer);
  renderRankWindow(ordered, rankIndex, playerLimit, initialPlayer?.name);
  renderMatchHistory();
  const moreHistory = get('more-history');
  const lessHistory = get('less-history');
  moreHistory.addEventListener('click', () => {
    historyPages++;
    renderMatchHistory();
    if (moreHistory.hidden) lessHistory.focus();
  });
  lessHistory.addEventListener('click', () => {
    historyPages--;
    renderMatchHistory();
    if (lessHistory.hidden) moreHistory.focus();
  });
  if (arenaApi.enabled) {
    get('profile-description').textContent = 'Um nick novo entra no rank Inseto da classificação compartilhada.';
    arenaApi.request('ranking').then((data) => {
      officialState = data;
      const explicitDemo = new URLSearchParams(location.search).get('demo') === '1';
      if (explicitDemo || data.players.length === 0) return;
      showOfficialRanking(data);
      const player = findRegisteredPlayer();
      if (player) {
        selectPlayerRank(player);
        renderRankWindow(ordered, rankIndex, playerLimit, player.name);
      }
    }).catch((error) => showProfileStatus(error.message, true));
  }
