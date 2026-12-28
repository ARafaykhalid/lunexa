# How Lunexa works

[Home](../README.md) / [User guide](userGuide.md) / Architecture

When you open a GitHub project, Lunexa downloads a copy of its files. That copy is a **snapshot**. You can search it, draw a map, and read files without running the project’s code.

## From a GitHub link to a workspace

```mermaid
flowchart TD
    A[Repository link] --> B[Resolve branch and commit]
    B --> C[Download GitHub archive]
    C --> D[Filter files and remove sensitive values]
    D --> E[Snapshot]
    E --> F[File viewer and search]
    E --> G[Architecture and code health]
    E --> H[Onboarding guide]
    E --> I[Selected source excerpts]
    I --> J[Gemini, when enabled]
    J --> K[Check citations against excerpts]
    K --> L[Answer with source links]
```

### 1. Find the right version

The [GitHub importer](../src/lib/github/importRepository.ts) reads the owner, project, and branch from the link. If the link has no branch, it uses the default branch. It then looks up the commit, which identifies a specific version of the code.

This matters when you follow a citation. Line 42 in your snapshot might be a different line on GitHub after someone changes the file.

### 2. Choose which files to read

The [archive reader](../src/lib/indexing/archive.ts) checks each file as it arrives. The [filter rules](../src/lib/indexing/exclusions.ts) skip files such as private keys, compiled programs, and build output. For `.env.example`, Lunexa keeps variable names and removes their values.

| Limit | What happens when the project goes over it |
| --- | --- |
| 512 KiB for one file | Lunexa skips the contents of that file. |
| 12 MiB of source text | Files that no longer fit are marked as excluded. |
| 20,000 files or 100 MiB of declared file sizes | Lunexa stops reading and marks the import as partial. |
| 50 MiB for the compressed download | The import stops with an error. |

A partial snapshot can still be useful. If a file is missing, its connections may also be missing from the map.

### 3. Build the views

The [analysis tools](../src/lib/analysis) read filenames, package lists, and source text. Each view answers a different question.

- **Overview** shows the main technologies and a map. For a public default branch, Lunexa can look up a published map using the owner and project name. A published map has a date, but its exact commit may be unknown. Other options include a Gemini map and a map built from detected imports.
- **Architecture** uses the snapshot. It looks for imports, API calls, component use, package references, and database model access. It shows a selection of up to 48 nodes. A line between two files is a clue you can check in the source.
- **Code health** looks for patterns worth reviewing, such as repeated blocks. The score only covers the checks that ran.
- **Onboarding** builds a reading guide from the files it found. It leaves out steps when it can’t find supporting evidence.

### 4. Find evidence for an answer

For a general question, Lunexa [searches the snapshot](../src/lib/retrieval) for relevant code. When you attach a file, [the assistant](../src/lib/gemini/answer.ts) uses that file alone. It sends up to 50,000 characters. For a large file, it tries to include the beginning, the end, and the area around the selected line.

The server checks that each citation points to a path and line range the model received. It drops claims with no valid citations. This check catches missing references. It can’t tell whether the model understood the code correctly.

## Where data lives

| Location | What it holds |
| --- | --- |
| Development server | By default, snapshots and saved work live under `.data`. |
| Browser storage, when enabled | IndexedDB, the browser’s local database, holds snapshots and saved work. |
| MongoDB, when accounts are enabled | Sign-in sessions and recent project links. |
| Server memory in browser mode | Temporary project copies, access tokens, request limits, and locks that keep writes from overlapping. |

In browser mode, a recent link can appear on another device even though the files are still on the first device. A server restart clears its temporary copies. Reopen the project in the original browser to load the saved snapshot.

See [deployment and recovery](deployment.md) for setup details or [contributing](../CONTRIBUTING.md) to work on the code.
