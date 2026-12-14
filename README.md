# ArenaSparking

Plataforma de torneios com inscrição, fila de espera, chaves, resultados e painel de gestão. O site usa HTML, CSS e JavaScript. A API usa Node.js e SQLite.

[Ver demonstração](https://jeanviana01.github.io/Arena-Sparking/)

## Rodar com API

Com Node.js 24 ou mais recente, execute no PowerShell a partir da raiz.

```powershell
$env:ARENA_ADMIN_TOKEN = 'troque-por-uma-chave-longa-e-aleatoria'
npm start
```

- Site em http://127.0.0.1:4173/
- Gestão em http://127.0.0.1:4173/admin.html

O servidor usa `data/arena.sqlite` por padrão. A demonstração no GitHub Pages armazena os cadastros no navegador e não os importa para a API.

## Hospedar

Use o [Dockerfile](Dockerfile) ou Node.js 24 com HTTPS e uma instância da API. Configure `ARENA_ADMIN_TOKEN` como segredo, `ARENA_DATABASE` no volume persistente e `ARENA_ORIGINS` com as origens autorizadas do frontend, separadas por vírgula. No Docker, monte o volume em `/app/data` com permissão de escrita para o usuário `node`. Configure `HOST` e `PORT` conforme o provedor.
