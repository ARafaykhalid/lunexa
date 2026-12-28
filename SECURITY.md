# Security and privacy

## Before you import a project

Only import code you have permission to use. Start with a public project if you’re trying Lunexa for the first time.

- Keep `.env.local`, `.data`, and backups private. They may contain tokens or source code.
- Use a read-only GitHub token with access to just the repositories you need. Disconnect it in **Settings** when you’re done.
- Check what you’re sending before you turn on AI features. Lunexa skips many sensitive files, but a secret can still appear in a regular source file.
- On a shared computer, remember that browser storage may keep a copy of your work. See [where data is saved](docs/userGuide.md#where-your-data-goes).

## Report a security issue

If you find a way to access someone else’s files, stop testing and keep the details private.

On the repository’s GitHub page, look under **Security** for **Report a vulnerability**. If that option is missing, ask a maintainer for a private contact method. Leave the details out of public issues and pull requests.

In your private report, include the version you tested, what happened, and how to repeat it using a harmless example. Leave out real credentials and private source code.

If you exposed a token, revoke it with the service that issued it. Replace it anywhere you used it.
