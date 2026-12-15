# HellHunter Tools

Small web tools that do one job each, at **tools.hellhunter.dev**.

Most sites that answer "what is my IP" or "give me a UUID" are full of adverts
and trackers, and you cannot tell what happens to what you type in. These
tools are the opposite: everything is computed in your browser, and the source
is here so you can check that yourself.

> Status: live at <https://tools.hellhunter.dev>, with seventeen tools so far (UUID
> generator, password generator, random numbers and picks, QR codes, What's my IP,
> subnet calculator, Base64/URL/hex, URL parser, JWT decoder, hashes, unit converter, JSON and YAML,
> regex tester, text diff, Unicode inspector, a clock with stopwatch and
> timer, Unix time and time zones).

## Promises

1. **It runs in your browser.** What you type, paste or drop into a tool is
   not sent anywhere. A tool that cannot work in the browser alone is marked
   "Asks a server" before you open it, and says what it sends.
2. **No adverts, no tracking, no analytics, no cookies.** Nothing you enter
   is stored. Your browser keeps a copy of the site's own files, so that the
   tools open without a connection after a first visit.
3. **No third parties.** Fonts, scripts and icons are served from this site.
   No CDN, no embedded widgets.
4. **The browser enforces it.** The site ships a Content Security Policy that
   allows network requests to the addresses of the marked tools only, so any
   other tool cannot send your data out even if its code tried to. See [below](#the-content-security-policy).
5. **Open source.** The site you use is built from this repository.

### Tools that ask a server

A few things cannot be worked out in a browser alone. A tool that has to ask
this site's server carries the mark "Asks a server" on the start page and on
its own page, with what it asks and why, and the
[privacy page](https://tools.hellhunter.dev/privacy) lists all of them with
their addresses. No tool asks any other server. In the code the mark is the
`asksServer` entry of the tool in [src/lib/tools.ts](src/lib/tools.ts); the
site's texts and the addresses the policy allows are taken from it.

At the moment there is one such tool, What's my IP. A browser does not know
its own public IP address, so it has to ask a server. That page makes two requests, to `ipv4.tools.hellhunter.dev`
and `ipv6.tools.hellhunter.dev`. Each name can be reached over one address
family only, and each answers with the address the request came from and
nothing else. The requests carry no cookies and nothing you typed. The
endpoint is a few lines of web server configuration in
this repository ([nginx/site.conf](nginx/site.conf)), not a program.

### What the server sees

Like any web server, the one in front of this site keeps a log of the
requests it gets. It is kept to protect the server and is not used for
statistics or profiles. It cannot contain what you enter into a tool, because
that is never sent.

What the log holds for each request, and after how many days it is deleted,
is in the [privacy policy on hellhunter.dev](https://hellhunter.dev/privacy/#logs),
which is valid for this site too; the foot of every page links to it, to the
[terms](https://hellhunter.dev/terms/) and to the
[contact page](https://hellhunter.dev/contact/). The example
configurations in [deploy/](deploy/) write exactly those fields and delete
the log after that time ([docs/DEPLOY.md](docs/DEPLOY.md)).

### Check it yourself

The site has a page, [Privacy and how to check it](https://tools.hellhunter.dev/privacy)
(`/privacy`, linked at the top of every page), with the steps to test each
promise: the network tab, the policy header, the browser's storage, and
building the commit the site names and comparing the files. A build of the
same commit gives the same files, byte for byte.

Next to it is an about page (`/about`): why the site exists, and that it is a
personal, non-commercial project. What changed with each release is on
`/changelog`, linked at the foot of every page.

### The Content Security Policy

Every page and file of the site carries this header (it is set in
[nginx/security-headers.conf](nginx/security-headers.conf)):

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self';
font-src 'self';
connect-src https://ipv4.tools.hellhunter.dev https://ipv6.tools.hellhunter.dev;
worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

In words: the pages may load scripts, styles, images and fonts from this
site only, may run no inline code, may send no form, and may make a network
request only to the addresses of the tools that ask a server (today the two
of What's my IP).
No other request is possible from a page, not even to this site's own name. A tool may
compute in the background with code of this site (`worker-src 'self'`; the
hash tool does, so that a large file does not freeze the page, and the regex
tester does, so that a slow expression can be stopped), and the policy binds
that code too. You can read
the header in your browser's network tab, or with
`curl -sI https://tools.hellhunter.dev/`.

One file has a different policy: `/sw.js`, the service worker that keeps the
site's files in the browser for use without a connection
([src/sw.js](src/sw.js), set in [nginx/site.conf](nginx/site.conf)):

```
default-src 'none'; connect-src 'self'; frame-ancestors 'none'
```

The reason: a browser binds a service worker by the policy sent with the
worker's own file, not by the pages' policy, and the worker has to fetch the
site's files to keep them. Under the pages' policy it could fetch nothing.
So it may ask this site and nothing else, not even the addresses of the
tools that ask a server. It handles requests for the site's own files only
and never sees what is entered into a tool. The pages' policy is unchanged
by this: `fetch('/')` from a page is still refused.

What a policy cannot do: stop a plain link to another site. The only links
that leave the site are the ones to this repository and to the privacy
policy, the terms and the contact page on hellhunter.dev, and none of them
carries anything you entered.

## Written with AI

Yes, this is an AI vibe-coding project: most of the code is written with an
AI assistant. Nothing goes in unchecked, though. Every change is reviewed by
a human, the logic is covered by tests, and each tool is tried in a browser
before it is merged. The promises above do not rest on trust in the AI or in
me: the source is open and the browser enforces them.

## How it is built

The setup is kept small, to keep maintenance low:

- One static site: Vite, React, TypeScript, Tailwind. Each tool is a page.
- Served by nginx in a container (non-root, pinned images, security headers),
  behind the existing nginx reverse proxy.
- CI on every change: lint, tests, the build, a check that the built
  site refers to no other host, and a smoke test of the running container.
  The image is scanned for known vulnerabilities, and Dependabot proposes
  updates.
- Care with packages from npm, see [below](#packages-from-npm): no install
  scripts, a waiting period for new releases, npm only in a container, and
  a check of the locked packages in CI.
- Two runtime dependencies besides React, each for a job the browser cannot
  do and that is too large to write well here:
  - [@noble/hashes](https://github.com/paulmillr/noble-hashes), for the hash
    tool. The browser's own hashing needs the whole file in memory; this
    package takes it piece by piece, is audited and has no dependencies of
    its own.
  - [yaml](https://github.com/eemeli/yaml), for the JSON and YAML tool. A
    browser has no YAML reader. This package reads YAML 1.2, says where an
    error is, keeps comments when it formats, and has no dependencies of its
    own. It is loaded only on that tool's page, in background code. JSON is
    formatted by code of this site (`src/lib/json.ts`), so that no number is
    rounded on the way.
  The QR codes are made by code of this site too (`src/lib/qr.ts`); a decoder
  package reads them back in the tests and is not part of the site.
- The tools are TypeScript, because they have to run in the browser. Python
  is for scripts and checks around the build. Python in
  the browser (Pyodide) was ruled out: it costs a download of several
  megabytes per visit.

## This repository

The public repository, <https://github.com/HellHunt3r/tools>, is a
published copy of the code with one commit per release of the site. The work
is done elsewhere and each release is copied over, so the history there is
the list of releases. The commit named at the foot of every page of the site
is one of them. What each release changed is in [CHANGELOG.md](CHANGELOG.md),
which the site shows as its What's new page.

Pull requests are not accepted for now, and there is no issue tracker. To
report a security problem, see [SECURITY.md](SECURITY.md).

## Working on it

npm runs in a container ([compose.dev.yml](compose.dev.yml)), not on your
machine itself; [Packages from npm](#packages-from-npm) says why. You need
Docker with its compose plugin, and no Node.

```sh
mkdir -p node_modules dist     # once, so that the two folders are yours
alias n='docker compose -f compose.dev.yml run --rm node'

n npm ci                       # install what package-lock.json names
n npm test                     # unit tests
n npm run lint
n npm run build                # type check and build into dist/
docker compose -f compose.dev.yml up dev    # the site on http://localhost:9073
```

The container can read the checkout and write `node_modules` and `dist`,
nothing else. It runs as the user with id 1000; if `id -u` gives you another
number, set `DEV_UID` and `DEV_GID`. After a change of the node image in the
`Dockerfile`, `docker compose -f compose.dev.yml build` brings the container
up to date.

Adding a tool takes three steps: an entry in `src/lib/tools.ts`, a component
in `src/tools/`, and a line in `src/tools/index.ts`. A test fails when the
three do not match. Logic goes into `src/lib/` with tests; the component
only shows it.

How a page looks, reads and behaves is written down in
[`docs/DESIGN.md`](docs/DESIGN.md): where actions sit, what an empty result
shows, which button may be primary, how a tool with decimal numbers lets the
visitor choose between `1,234.5` and `1.234,5`. A new tool follows it and
uses the shared pieces in `src/components/`.

Each entry has one group and one or more tags. The group is the tool's
section on the start page and decides which tools are offered under it as
"More in …". The tags (`TAGS` in `src/lib/tools.ts`) are words the search
finds a tool by: topics that run across the groups, such as `security` or
`linux`. Give a tool every tag that fits, and add a new tag
only when several tools would carry it.

## Packages from npm

A package is other people's code that runs during the build and the tests,
and a bad release of one is the most likely way for something malicious to
get in. The aim is to miss no important update and to install no malicious
one:

- **No install scripts.** [.npmrc](.npmrc) has `ignore-scripts=true`, so no
  package runs code while it is installed, in the image build, in CI and in
  development alike. No package used here needs one. Should one ever need
  it, it is named here with the reason, and its script is run for that
  package alone (`npm rebuild <package> --ignore-scripts=false`).
- **A waiting period.** Dependabot proposes a new release when it is seven
  days old ([.github/dependabot.yml](.github/dependabot.yml)); a malicious
  release is usually found and pulled before that. Security updates do not
  wait.
- **npm in a container only.** The site's image is built in a container
  anyway. During development npm runs in the container of
  [compose.dev.yml](compose.dev.yml), which sees the checkout read-only and
  none of the rest of the machine: no keys, no tokens.
- **Checked in CI.** A pull request fails when a locked package has a known
  high or critical vulnerability (`npm audit --audit-level=high`) or lacks a
  valid signature of the registry (`npm audit signatures`).
- **Exact versions.** `package-lock.json` names every package with its
  version and checksum, and `npm ci` installs exactly that.

To add or update a package by hand, take a release that is at least seven
days old, through the container. The `deps` service is the one that may
write `package.json` and `package-lock.json`:

```sh
alias deps='docker compose -f compose.dev.yml run --rm deps'
week_ago="$(date -u -d '7 days ago' +%Y-%m-%d)"     # macOS: date -u -v-7d +%Y-%m-%d

deps npm install --before "$week_ago" some-package          # add
deps npm update  --before "$week_ago" some-package          # update one
```

Then read what changed in `package-lock.json` before you commit it. A fix
for a vulnerability does not wait the seven days.

## Running it in a container

```sh
BUILD_COMMIT=$(git rev-parse HEAD) OS_UPDATES_DATE=$(date -u +%F) docker compose up --build -d
```

The site is then on http://localhost:9080 (`TOOLS_PORT` picks another port).
`OS_UPDATES_DATE` makes the first build of a day install the newest fixes
for the image's operating system packages.
The container runs nginx as a normal user, with a read-only filesystem, no
capabilities and fixed bounds on memory, processes and the size of its log
([compose.yml](compose.yml)).
The site itself has no settings. In production it sits behind a web server
that ends TLS: [docs/DEPLOY.md](docs/DEPLOY.md) has the steps, with example
configurations for nginx and Apache.

## Licence

The code is under the [MIT licence](LICENSE): you may use, copy, change and
share it, as long as the copyright notice and the licence text stay with it.

The licence covers the code, not the name. A copy must not present itself as
HellHunter Tools or as this site.

One file is not under the MIT licence. The passphrase word list ([src/lib/eff-large-wordlist.txt](src/lib/eff-large-wordlist.txt))
is the [EFF Long Wordlist](https://www.eff.org/dice) of the Electronic
Frontier Foundation, used unchanged apart from the dice numbers being left
out, under [Creative Commons Attribution 3.0 US](https://creativecommons.org/licenses/by/3.0/us/).
