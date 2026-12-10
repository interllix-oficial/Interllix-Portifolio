# Interllix — versão de portfólio (HTML, CSS e JS)

Plataforma de gestão e cooperação para microempreendedores (projeto de TCC).
Esta versão **não precisa de servidor nem de banco de dados**: o site é só HTML, CSS e JavaScript.
O antigo backend (Spring Boot + MySQL) foi substituído por uma **API de demonstração que roda dentro do navegador**,
com dados fictícios salvos no `localStorage`. Tudo o que a pessoa cadastra ou edita continua lá ao recarregar a página.

## Como ver
- Abra o `index.html` (duplo clique funciona), ou publique esta pasta (veja abaixo).
- Na tela de login há um bloco **"Versão de demonstração"**: um clique entra na conta de exemplo de cada perfil.

| Perfil | E-mail | Senha |
|---|---|---|
| MEI Premium (Studio Bela) | `mei@interllix.demo` | `Demo@1234` |
| MEI Gratuito (Barbearia do Zé) | `mei.gratis@interllix.demo` | `Demo@1234` |
| Cliente | `cliente@interllix.demo` | `Demo@1234` |
| Afiliado | `afiliado@interllix.demo` | `Demo@1234` |
| Influenciador | `influenciador@interllix.demo` | `Demo@1234` |
| Administrador | `admin@interllix.demo` | `Demo@1234` |

O selo **"Demonstração"** (parte de baixo da tela) explica a versão e tem o botão **Restaurar dados de exemplo**.

## Como publicar (grátis)
**GitHub Pages:** coloque o conteúdo desta pasta num repositório → *Settings → Pages* → *Deploy from a branch* → `main` / `(root)`.
Os caminhos são relativos, então funciona também em `usuario.github.io/nome-do-repo/`.

**Netlify:** arraste esta pasta em *Add new site → Deploy manually*. Não há build nem variáveis de ambiente.

## O que tem aqui
- `index.html`, `assets/` — o site pronto (HTML, CSS e JS compilados).
- `fonte/` — o código-fonte (React) e a API simulada.
  - `fonte/src/demo/` — a API de demonstração: `nucleo.js` (roteador + banco em `localStorage`) e um módulo por área
    (`auth-admin`, `mei-agenda`, `mei-suprimentos`, `mei-financeiro`, `afiliados`, `comunidade`), cada um com seus dados de exemplo.
  - `fonte/teste/` — testes em Node dessa API (`node teste/integrado.test.mjs`).
  - `fonte/build.sh` — regenera o site: precisa de Node e do pacote `esbuild` (`npm i -D esbuild react react-dom chart.js`).

## Observações
- Pagamentos (Pix/boleto), e-mails, WhatsApp e login são **simulados**. Nada é cobrado nem enviado.
- Os dados ficam só no navegador de quem visita; cada visitante vê a sua própria cópia.
