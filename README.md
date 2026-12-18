# ChatSnap

[简体中文](./README.zh-CN.md)

**ChatSnap** adds quick message sharing to DeepSeek Harness (DSH). Choose individual messages, copy a polished conversation image, and paste it directly into your favorite messaging app.

Version **0.1.1** · DSH **`^0.3.0-rc.1`** · MIT license

## Installation

### Recommended: install by package name

Open **Plugins → Add plugin** in DSH and enter the npm package name. Select the official npm registry or the mainland China mirror, then install and enable ChatSnap.

```text
dsh-chatsnap
```

For a fixed version, use `dsh-chatsnap@0.1.1`. Newly published versions can take time to synchronize to mirrors. Select the official npm registry if the version is not available from your mirror yet.

### GitHub and offline installation

Open the same Add plugin dialog and enter the Git address if GitHub is available on your network.

```text
git+https://github.com/WilisonKing/ChatSnap.git#v0.1.1
```

To pin a specific release commit, replace `COMMIT` with its full 40-character SHA.

```text
git+https://github.com/WilisonKing/ChatSnap.git#COMMIT
```

The complete commit form also makes a Git installation eligible for DSH's Git update mechanism. Branch and tag installations require manual updates. DSH also accepts an ordinary GitHub HTTPS URL or `github:WilisonKing/ChatSnap`.

If GitHub connection checks time out, download the installation archive `dsh-chatsnap-0.1.1.tgz` from [GitHub Releases](https://github.com/WilisonKing/ChatSnap/releases) and enter its absolute local file path in **Add plugin**. The archive contains the prebuilt client and has no runtime package dependencies.

If you installed the original Git-only version `@chatsnap/dsh-chatsnap@0.1.0`, remove that old package before installing `dsh-chatsnap` to avoid installing the same conversation extension twice.

For local development, install the absolute directory that contains the built package, using the same **Add plugin** dialog. Current DSH compatibility is declared in `engines.dsh`.

## Use

1. Open a conversation. Hover over a user message or a finalized assistant answer and click the share icon in its action row, or click the share icon in the conversation header.
2. Select one or more messages. Shift-click to select a range. Use **Select all loaded** or **Select this exchange** for a larger selection.
3. Click **Copy image** in the toolbar above the composer and paste with Ctrl+V (or ⌘V) into a client that supports image pasting.
4. Open the arrow next to the main button to choose another format. PNG remains the primary action by default. Enable **Remember last copy format** in Preview to make your latest successful clipboard format the primary action.

The **Messages** dialog also lists eligible replies that have no separate action row in DSH. Selection follows transcript order and supports noncontiguous choices. Load older history in DSH to select earlier messages. Selections are isolated by conversation and retained while scrolling or switching between open conversations.

| Action | Formats |
| --- | --- |
| Copy to clipboard | PNG image, plain text, Markdown, formatted HTML with a text alternative |
| Download | PNG, TXT, Markdown, PDF, Word (DOCX), HTML, JSON |

Open **Preview** to choose a clean light, dark, or chat-bubble template, set the image width, edit the export title, or toggle timestamps, image embedding, and the ChatSnap credit. The largest previews show the first 60 selected messages. Export uses the full selection.

## Privacy and limitations

- Rendering and file generation take place in the current browser. ChatSnap makes zero model requests and does not upload exported content to external services.
- Eligible content consists of durable user messages and settled assistant replies. Reasoning, system messages, tool calls/results, uncommitted messages, and interrupted answers are excluded.
- Durable message images are read through DSH's authorized Session attachment API. External or local-path Markdown images are represented by their descriptions. Ordinary file attachments appear by name. Image-size and total-byte limits can result in image placeholders and a visible notice.
- Long-image dimensions and pixel budgets are bounded for browser safety. Use paginated PDF for larger selections. PDF pages contain rendered images, while DOCX contains editable document text and tables. Math markup is retained as source text.
- Clipboard support depends on the browser, operating system, and paste target. A failed clipboard write offers retry and file download when generation succeeds. Document formats are downloaded as files.
- Preferences are stored in browser-local storage. Message selections and export titles stay in memory. Review the selected text before sharing sensitive information.

## Development

Node.js 22 or newer and npm are needed to build the project.

```sh
npm ci
npm run build
npm test
npm run check
npm pack --dry-run
```

`src/` contains readable source modules. `client.js` is the self-contained, generated DSH client artifact. The build uses the host's React runtime and bundles the export dependencies locally. `index.js`, `cordis.patch.yml`, `locale/`, and `icon.svg` form the DSH bundle entry and display resources.

### Publish a release

1. Create a Git repository with this directory as the package root.
2. Run the build and checks. Commit the source, `package-lock.json`, generated `client.js`, and generated `THIRD_PARTY_NOTICES.txt`.
3. Create a Git tag matching the package version, such as `v0.1.1`, and push the commit and tag to your repository.
4. Run `npm pack` and publish the archive to npm with an authorized maintainer account. Attach the same archive to the matching GitHub Release.

The manifest declares the DSH bundle patch and the client export. The checked-in client artifact has no installation-time build step, and the package has no `prepare` lifecycle script. Keep these files current when releasing a new version. Git installations do not require npm publication.

## License

[MIT](./LICENSE). Bundled third-party license notices are in [THIRD_PARTY_NOTICES.txt](./THIRD_PARTY_NOTICES.txt).
