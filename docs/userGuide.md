# Using Lunexa

[Home](../README.md) / User guide

Start with the [local setup](../README.md#quick-start). You can use a GitHub link or just the owner and project name, such as `expressjs/express`.

Lunexa saves a copy of the project when you import it. This copy is called a **snapshot**. If someone pushes changes to GitHub, import the project again to see them.

## Find your way around

On a computer, the file list is on the left. The middle shows the map, a file, or a report. Use the panel on the right to search or ask a question. **Focus** hides both side panels. Choose **Show panels** to bring them back.

On a phone, switch between **Files**, **Content**, and **Tools**.

| What you want to know | Where to go |
| --- | --- |
| Which languages and tools does this project use? | **Overview** shows the map, languages, folders, and packages Lunexa found. |
| What uses this file? | **Architecture** lets you switch between folders and files, filter the map, and inspect connections. |
| Where is a function defined? | **Search** lets you look for text or names such as functions and classes. Use a path or file extension to narrow the results. |
| What should I review? | **Code health** lets you filter findings by severity and links to the lines worth checking. |
| How do I get started? | **Onboarding** lists setup steps, commands, and files to read when the project includes that information. |
| What does this code do? | **Assistant** answers questions and links to source lines. |
| How do I share what I learned? | **Documentation** helps you draft a guide for the project, a file, or a function. |

## Follow a connection

Try this with `expressjs/express`. Open **Architecture** and find `request.js`. Hover over it or press **Tab** until it has focus. The highlighted arrows show which files connect to it.

Select the file to see its details. Use **Source evidence** to check where a connection comes from. If a file seems to be missing, clear the filter and try **Include tests & examples**.

Use **+** and **−** to zoom. Drag the background to move around. Choose **Fit** to see the whole map. On Overview, use **Component list** if a label is too small to tap.

### Why the maps can differ

**Overview** gives you a broad view. For a public project on its default branch, Lunexa can send the project name and owner to an external service to look for a published map. Check its date. It may describe an older version of the code. **Refresh map** checks for an update.

**Architecture** uses the files in your snapshot. It looks for links such as one file importing another. It can miss links that the program creates while it runs. Use the source links to check a connection before you change code.

## Ask about a file

Open a file and choose **Ask**. Try a question such as “What does this function return if the input is empty?” Press **Enter** to send it or **Shift+Enter** to add a line.

Check the path next to **Context** before you send a question. The file stays attached for follow-up questions. Choose **Remove** to ask about the whole project again.

Lunexa sends up to 50,000 characters from the selected file. For larger files, it uses excerpts and tells you when it only read part of the file. Open the file near the lines you care about and use **Ask** there.

A citation means the line exists in the source Lunexa sent. The answer can still be wrong. Check the code before you rely on it.

## Turn on AI features

Copy [.env.example](../.env.example) to `.env.local` if you don’t already have one. Keep any settings you’ve already added.

1. Set `GEMINI_API_KEY` in `.env.local`. To use the default model, clear the example value after `GEMINI_MODEL=`.
2. Stop the development server with **Ctrl+C** and run `pnpm dev` again.
3. Open a project and select **Assistant**.

Gemini powers chat, AI maps, documentation drafts, and optional search by meaning. These features send your request and relevant source code to Gemini. Private projects require your consent first. Your provider may charge for requests.

## Save and share your work

- Open **Onboarding** and choose **Download .md** to save a guide you can read in a text editor.
- On a map that offers **Copy Mermaid**, copy the diagram as text. Paste it into a Markdown code block marked `mermaid` to share it on GitHub.
- Use **Export PNG** when available to save a generated map as an image.

Check for private filenames and code before you share anything.

## Where your data goes

| Mode | What gets saved |
| --- | --- |
| Local development, by default | The server saves snapshots and generated work in `.data`. Set `REPOLENS_DATA_DIR` to use a different folder. |
| Experimental browser mode | Your browser saves snapshots and generated work. MongoDB stores account sessions and recent project links for signed-in users. The server keeps a temporary copy while you work. |

Keep `.env.local`, `.data`, and their backups private. They can contain tokens or private code. Lunexa skips many sensitive files, but it can’t catch every secret written into source code.

Switching modes doesn’t move your old work. Before you switch, read [how to keep your saved projects](deployment.md#keep-your-saved-projects).

## Common problems

| Problem | What to check |
| --- | --- |
| Some files are missing or marked as excluded | Lunexa skips binary files, build output, and files larger than 512 KiB. An import can also stop early at 20,000 files or 12 MiB of source text. |
| An import hits a GitHub limit | In local development, open **Settings** and check **GitHub access**. You can also set `GITHUB_TOKEN` on the server. |
| The assistant is unavailable | Check `GEMINI_API_KEY` and restart the server. You can still use **Search**. |
| The workspace is unavailable | For a first local run, leave the experimental flags unset and use `pnpm dev`. For Docker, follow the [deployment guide](deployment.md). |
