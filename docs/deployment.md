# Run Lunexa with Docker

Use this guide to test Lunexa in a container on your own computer. If you just want to explore a project, the [local setup](../README.md#quick-start) is simpler.

**Run one container with one Node.js process.** Lunexa keeps temporary project copies, GitHub access tokens, and request limits in that process. A second server won’t know what the first one is working on. Avoid multiple copies, serverless workers, and updates that run two versions at once.

Lunexa is still experimental. Test with public code first. Live GitHub sign-in, private projects, and browser storage failures still need more testing.

## 1. Build the image

Start Docker. From the folder that contains the [Dockerfile](../Dockerfile), run this command.

```sh
docker build -t lunexa:local .
```

The image includes Node.js 24 and uses the pnpm version in [package.json](../package.json). The app runs as a user without root access. The [Docker ignore file](../.dockerignore) keeps local settings and saved projects out of the build. Never pass keys or passwords as build arguments.

## 2. Create a settings file

Save a file called `lunexa.env` outside the project folder. Keep it private. Start with these three lines.

```dotenv
LUNEXA_BROWSER_STORAGE_EXPERIMENTAL=1
LUNEXA_ACCOUNT_EXPERIMENTAL=1
LUNEXA_SINGLE_INSTANCE=1
```

The production build needs all three settings to open the workspace. The last setting tells Lunexa that you’re running one server. Lunexa can’t check this for you.

## 3. Start the container

Replace `/path/to/lunexa.env` with the full path to your file.

```sh
docker run --rm --name lunexa \
  --env-file /path/to/lunexa.env \
  --cap-drop=ALL --security-opt=no-new-privileges \
  -p 127.0.0.1:3000:3000 lunexa:local
```

Open [localhost:3000](http://localhost:3000). Import a public project and open a source file. Reload the page in the same browser to check that your project is still there.

To stop the container, run `docker stop lunexa` in another terminal. If you change `lunexa.env`, stop the container and run the command above again.

## 4. Add the features you need

Add these settings to your private file. You can skip the features you don’t use.

| Feature | Settings |
| --- | --- |
| AI answers, maps, and drafts | Set `GEMINI_API_KEY`. Set `GEMINI_MODEL` only if you want a different model. |
| Accounts and recent links | Set `MONGODB_URI`. Use `MONGODB_DATABASE` to choose a database. Use an encrypted connection and a database account with only the access Lunexa needs. |
| GitHub sign-in | Set up MongoDB first. Then set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `NEXT_PUBLIC_APP_URL`. |

For local GitHub sign-in, set `NEXT_PUBLIC_APP_URL` to `http://localhost:3000`. In your GitHub OAuth app, set the callback URL to `http://localhost:3000/api/github/auth/callback`. This is where GitHub sends you after sign-in.

For a hosted test, use the same HTTPS address in both places. Keep the app URL free of paths. Add `/api/github/auth/callback` only to the callback URL.

Signing in and granting private repository access are separate steps. For private projects, connect a read-only token in **Settings**. Access expires after 30 minutes, when you sign out, or when the server restarts.

## Keep your saved projects

In browser mode, snapshots, conversations, and generated documents live in the browser you used to save them. Clearing site data can erase them. A recent link on another device won’t restore that work. Copy or download anything you need before clearing browser data.

MongoDB stores account sessions and recent links. Back it up separately. After a server restart, reopen your project in the same browser and reconnect GitHub if needed.

### Moving from local development

Lunexa won’t move old server files into your browser automatically. Before switching modes, take these steps.

1. Stop the local development server.
2. Make a private backup of the folder named by `REPOLENS_DATA_DIR`. If you didn’t set it, copy the project’s `.data` folder. It can contain private code and credentials.
3. Keep the original folder out of Docker. To read old work, use a copy of the backup with a trusted local development server. Leave the experimental flags unset and point `REPOLENS_DATA_DIR` at the copy.
4. Copy out any conversations or documents you want to keep. Importing a project again only gets the code.

Each snapshot is stored in `repos/<repository-id>.json`. Related conversations, documents, and overviews are under `repos/<repository-id>/`.

## Before a hosted test

Keep direct access to the container blocked. Put a reverse proxy in front of it to handle HTTPS and limit request sizes, timeouts, and traffic. Once HTTPS works, configure HSTS at the proxy so browsers keep using HTTPS.

Leave `LUNEXA_TRUST_PROXY` unset unless the proxy replaces untrusted `X-Forwarded-For` headers and users can’t reach the container directly. Only then set it to `1`. Otherwise, requests share a single rate limit. Restarting the server resets its limits.

The Dockerfile pins the Node.js image to a specific build. Review that version regularly for security updates.
