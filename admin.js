  const get = (id) => document.getElementById(id);
  let adminToken = '';
  function report(message, error = false) {
    const status = get('status');
    status.textContent = message;
    status.toggleAttribute('data-error', error);
  }
  function render(data) {
    const { ranking, championship, waitlist } = data;
    const options = {
      arena: ranking.players,
      active: championship.players.filter((p) => !p.disqualified).map((p) => p.name),
      cup: championship.players.map((p) => p.name)
    };
    for (const select of document.querySelectorAll('[data-options]')) {
      const names = options[select.dataset.options];
      select.replaceChildren(new Option('Selecione um participante', '', true, true));
      select.options[0].disabled = true;
      for (const name of names) select.add(new Option(name, name));
    }
    const selected = championship.january2027Selection;
    get('selection-count').textContent = selected.length
      ? 'Selecionados: ' + selected.join(', ')
      : waitlist.length + ' na fila, em ordem de inscrição.';
    get('waiting').replaceChildren(...waitlist.map((name) => {
      const item = document.createElement('li');
      item.textContent = name;
      return item;
    }));
    get('select-next').disabled = selected.length > 0 || waitlist.length < 8;
  }
  get('login').addEventListener('submit', async (event) => {
    event.preventDefault();
    const token = new FormData(event.currentTarget).get('token');
    try {
      const data = await arenaApi.request('admin', { token });
      adminToken = token;
      render(data);
      get('admin').hidden = false;
      event.target.reset();
      report('Acesso administrativo liberado.');
    } catch (error) {
      adminToken = '';
      get('admin').hidden = true;
      report(error.message, true);
    }
  });
  for (const form of document.querySelectorAll('form[data-action]')) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.dataset.action === 'select-next' && !confirm('Confirmar e retirar da fila os oito primeiros inscritos?')) return;
      const body = Object.fromEntries(new FormData(form));
      if (form.dataset.action !== 'status') body.action = form.dataset.action;
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        const data = await arenaApi.request('admin', { body, token: adminToken });
        form.reset();
        render(data);
        report('Atualização salva no servidor.');
      } catch (error) {
        report(error.message, true);
      } finally {
        if (form.dataset.action !== 'select-next' || get('status').hasAttribute('data-error')) button.disabled = false;
      }
    });
  }
  if (!arenaApi.enabled) report('Configure a URL da API ou abra pelo endereço da prévia local.', true);
