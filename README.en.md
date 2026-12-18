# SubWatch · VPN / Proxy Subscription Usage Manager

**A local-first subscription usage dashboard.** Add multiple HTTPS subscription URLs, then manually check their traffic and expiry information. There is no backend, and SubWatch does not receive your subscription URLs.

> **Scope first:** This MVP does not log in to provider panels with an account and password. It only attempts to read usage information headers exposed by a subscription URL. If a provider shows usage only inside a logged-in panel, or the browser cannot read the headers cross-origin, that provider cannot be queried by this version. Provider APIs are not guessed or hard-coded.

## Languages / 语言 / 言語

- [简体中文](README.md)
- [English](README.en.md)
- [日本語](README.ja.md)

## Project overview

SubWatch is for people who want to check several VPN/proxy subscriptions without opening each provider page. Add HTTPS subscription URLs you are authorized to use to one local dashboard and refresh them manually when needed. It is a small browser-based utility, not a VPN client, subscription converter, or provider account portal.

### How it works

1. Create a local vault passphrase, then add one or more HTTPS subscription URLs.
2. SubWatch encrypts the saved records in this browser. Click refresh on one entry or refresh all when you want updated information.
3. The browser requests each subscription host directly. The app reads available traffic and expiry fields from response headers and displays the parsed results.

Illustrative response-header shape (providers do not all expose these fields):

```http
subscription-userinfo: upload=123456; download=789012; total=5000000; expire=1893456000
```

### Who it is for

- **Works best when:** a provider exposes usage information in HTTPS subscription response headers and allows the browser page to read them.
- **Not for:** services that show usage only after a username/password panel login, or require CAPTCHA, MFA, or anti-bot checks to obtain it. This version does not automate sign-in or bypass those controls.

## Features

- Add one URL or many. Each line may be `Name | https://...` or just a URL.
- Manually refresh one or all entries. View remaining traffic, upload/download, total quota, expiry, last check time, and error status.
- Subscription records are encrypted with AES-GCM and stored in this browser's `localStorage`. A key is derived locally with PBKDF2-SHA-256 (600,000 iterations).
- An adapter interface is provided. The built-in generic adapter reads response headers only and never reads subscription response bodies.

## Install and run

Requires Node.js 20.19+ (or 22.12+) and npm. From the extracted project directory:

```bash
npm ci
npm run dev
```

Open the local address shown in the terminal, usually `http://127.0.0.1:5173`, and create a vault passphrase of at least 12 characters. This is a local vault passphrase, not your provider password. It cannot be recovered if forgotten.

Run tests and build the production bundle:

```bash
npm test
npm run build
npm run preview
```

## Supported scope and limitations

- Supports only HTTPS subscription URLs that you are authorized to access. Provider-panel username/password login is not supported.
- Reads `subscription-userinfo` / `subscription-info`, or individual `upload`, `download`, `total`, and `expire` headers (also accepts an `x-` prefix). Header conventions vary by provider, so compatibility is not guaranteed.
- Traffic values are parsed as bytes. `expire` may be Unix seconds, Unix milliseconds, or a parseable date; `0` means no expiry was provided.
- The browser sends requests directly to the host in the subscription URL. For cross-origin access, the provider must allow the page origin and expose usage headers via `Access-Control-Expose-Headers`. This project does not use a server-side proxy to bypass CORS or network restrictions.
- No automatic refresh, cross-device sync, or response-body parsing. The body may contain node or access credentials.

## Security and privacy

- The vault passphrase is used only to derive a local encryption key. It is not stored or uploaded. The app does not collect provider account passwords or send tokens to third parties.
- Subscription URLs often contain secret tokens. Requests go directly to the HTTPS URL you entered, including its path and query parameters; browser cookies/HTTP credentials are omitted, redirects are rejected, and no Referer is set.
- AES-GCM protects data at rest in this browser. It does not protect against malicious extensions, malware, or same-origin scripts while the vault is unlocked. Do not unlock on shared devices, and never screenshot, post in an issue, or commit real subscription URLs.
- Clearing site data, uninstalling the browser, or changing devices may erase local records. Back up original subscription URLs securely. A forgotten vault passphrase cannot be recovered.
- The app does not bypass CAPTCHA, Cloudflare, MFA, anti-bot protections, CORS, or provider restrictions. Any future account/password adapter must be based on public, authorized provider API documentation; see [`docs/adapters.md`](docs/adapters.md).

## Upload to GitHub

### Using the GitHub website

1. Extract `subwatch-mvp.zip` and open the `subwatch-mvp` project folder.
2. Sign in to GitHub. Select **+ → New repository**, choose a repository name, and choose **Public** or **Private** as you prefer.
3. Create an empty repository. Do not pre-generate a README, license, or `.gitignore`; those files are already included.
4. In the new repository, select **Add file → Upload files**. Upload the files and folders from inside the extracted project directory (do not upload `node_modules` or `dist`). Add a commit message and select **Commit changes**.

### Using Git

Run these commands from the extracted `subwatch-mvp` project directory. Create an empty repository on GitHub first, then replace the remote URL with your own:

```bash
git init
git add .
git commit -m "Initial SubWatch MVP"
git branch -M main
git remote add origin https://github.com/<your-username>/<repository-name>.git
git push -u origin main
```

`.gitignore` excludes `node_modules/`, `dist/`, and build caches. **Never commit real subscription URLs, vault data, or passwords to GitHub**, even in a Private repository.

## Development tests

```bash
npm test
npm run build
```

See [`docs/adapters.md`](docs/adapters.md) for the adapter interface and security boundaries. License: [MIT](LICENSE).
