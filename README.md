# Lunexa

![Lunexa — Find your way through code. An Express import map connects index.js to express.js and three other files.](docs/images/lunexa.svg)

<p align="center">
  <a href="https://nextjs.org/"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-28282d?logo=nextdotjs&amp;logoColor=white"></a>
  <a href="https://react.dev/"><img alt="React 19" src="https://img.shields.io/badge/React-19-28282d?logo=react&amp;logoColor=61dafb"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&amp;logoColor=white"></a>
  <a href="#quick-start"><img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-28282d?logo=nodedotjs&amp;logoColor=83cd61"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-f69455"></a>
</p>

<p align="center">
  Paste a GitHub link to map a project, follow imports, and open the code behind each answer.
</p>

<p align="center">
  <strong><a href="#quick-start">Quick start</a></strong> &nbsp; · &nbsp;
  <a href="docs/userGuide.md">User guide</a> &nbsp; · &nbsp;
  <a href="docs/architecture.md">Architecture</a> &nbsp; · &nbsp;
  <a href="docs/deployment.md">Deploy</a> &nbsp; · &nbsp;
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

[![Express in Lunexa. The file tree is on the left, the map highlights request.js in the middle, and search results show createApplication on the right.](docs/images/workspace.png)](docs/images/workspace.png)

<p align="center"><sub>Exploring <a href="https://github.com/expressjs/express/tree/43fca52d28a422c8be48fd489cbd4f2d6152bab6">expressjs/express · 43fca52</a> &nbsp; · &nbsp; <a href="docs/images/workspace.png">View full size ↗</a></sub></p>

## Quick start

You can explore public repositories locally **without an account, database, or AI key**.

Install [Node.js 24](https://nodejs.org/) and [pnpm 12.23.0](https://pnpm.io/installation). Download or clone Lunexa, then run these commands in the project folder.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open **[localhost:3000](http://localhost:3000)**. If the port is busy, run `pnpm dev --port 3001` and open [localhost:3001](http://localhost:3001).

### Try it with Express

**Where does Express create an app?** Follow the example in the screenshot to find the function.

| Step | In Lunexa |
| :--- | :--- |
| **01 &nbsp; Open** | Paste `expressjs/express` and choose **Open overview**. |
| **02 &nbsp; Trace** | In **Architecture**, follow the arrow from `index.js` to `express.js`. |
| **03 &nbsp; Find** | Search for `createApplication`. Open the result in `lib/express.js` to read what happens when you call `express()`. |

## Explore a project

| I want to… | Start here |
| :--- | :--- |
| See how files fit together | [**Architecture**](docs/userGuide.md#follow-a-connection) · Follow imports and open the files behind a connection. |
| Get a project running | [**Onboarding**](docs/userGuide.md#find-your-way-around) · Find setup steps, commands, and a reading order. |
| Review a potential problem | [**Code Health**](docs/userGuide.md#find-your-way-around) · Check a finding against the source. |
| Understand a tricky function | [**Assistant**](docs/userGuide.md#ask-about-a-file) · Ask about the open file and check the cited lines. |
| Share what I learned | [**Export**](docs/userGuide.md#save-and-share-your-work) · Save a diagram or download a guide. |

> [!TIP]
> [Enable Gemini](docs/userGuide.md#turn-on-ai-features) for the assistant, search by meaning, explained diagrams, and documentation drafts. AI requests send relevant code to Gemini. Lunexa asks before sending private code.

## Project guides

| Using Lunexa | Building Lunexa |
| :--- | :--- |
| [User guide](docs/userGuide.md) · Navigate the workspace | [Architecture](docs/architecture.md) · Follow a repository through the app |
| [Data and privacy](docs/userGuide.md#where-your-data-goes) · See what gets saved | [Deployment](docs/deployment.md) · Run one server with Docker |
| [Troubleshooting](docs/userGuide.md#common-problems) · Fix common problems | [Contributing](CONTRIBUTING.md) · Make a change and run tests |

Browser storage is experimental and requires a single server process. Please [report security concerns privately](SECURITY.md).

---

Lunexa’s original code and documentation use the [MIT License](LICENSE). Bundled assets and libraries have [separate notices](docs/notices.md).
