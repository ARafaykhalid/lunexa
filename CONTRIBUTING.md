# Contributing to Lunexa

A clear bug report, a better example, or a small fix can all help someone explore their first project.

## Report a problem

Search the repository’s issues first. If you find the same problem, add any new details there. Otherwise, open an issue with a short title and these details.

- What did you click or type? Include a small public repository that shows the problem if you can.
- What did you expect? What happened instead?
- Which browser, operating system, and Node.js version did you use?
- Can you make it happen again after a reload?

For example, “The map loses its zoom level when I open a file in Firefox” gives someone a clear place to start.

Remove tokens, private code, and account details from logs and screenshots. Follow the [security guide](SECURITY.md) for anything that could expose someone’s data.

## Make a change

1. Fork the repository on GitHub. Clone your fork and open its folder.
2. Install Node.js 24 and pnpm 12.23.0.
3. Create a branch with a short name that describes your change.

```sh
git switch -c fix/mapZoom
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000) and try a public project. The [user guide](docs/userGuide.md) walks through the main features. Most changes don’t need a Gemini key or a database.

## Find the right file

| If you’re changing… | Start here |
| --- | --- |
| Pages or API routes | [src/app](src/app) |
| The workspace, maps, or side panel | [src/components/layout](src/components/layout) |
| Buttons, dialogs, or other shared controls | [src/components/ui](src/components/ui) |
| Fonts, spacing, or colors | [src/styles](src/styles) |
| Imports and file filters | [src/lib/github](src/lib/github) and [src/lib/indexing](src/lib/indexing) |
| Analysis, search, or AI answers | [src/lib/analysis](src/lib/analysis), [src/lib/retrieval](src/lib/retrieval), and [src/lib/gemini](src/lib/gemini) |

Read [how Lunexa works](docs/architecture.md) if your change touches more than one area.

## Check your work

- Keep each pull request focused on one change. For a bug fix, add a test that shows what went wrong.
- Use camelCase for file names and functions. Keep React component names in PascalCase and follow Next.js naming rules for routes.
- Import controls from `@/components/ui`. Try UI changes with a keyboard, on a narrow screen, and in light and dark themes. The [component showcase](http://localhost:3000/design-system) runs during development.
- Treat imported code as untrusted text. Keep secrets on the server. Use small test fixtures instead of private repositories or live credentials.

Run the checks from the project folder.

```sh
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

Use `pnpm test:watch` to rerun tests as you edit.

## Open a pull request

Push your branch to your fork. In the pull request, explain the problem, what changed, and how you tested it. Include a screenshot for visible changes. Mention any checks you couldn’t run so reviewers know what still needs attention.
