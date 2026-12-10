# Deploying the site

The site is one container. A web server on the host ends TLS and passes
requests to it; the container never faces the internet directly.

```
visitor ──HTTPS──▶ nginx or Apache on the host ──HTTP──▶ container on 127.0.0.1:9080
```

In these steps the site is `tools.example.com`. This repository is built for
`tools.hellhunter.dev`: that name is written into the What's my IP page
(`src/lib/myip.ts`) and the Content Security Policy
(`nginx/security-headers.conf`). To run a copy under another name, change
it in those two places.

## 1. DNS

Three records, all pointing to the server:

| Name | Records | For |
|---|---|---|
| `tools.example.com` | A and AAAA | the site |
| `ipv4.tools.example.com` | A only | What's my IP over IPv4 |
| `ipv6.tools.example.com` | AAAA only | What's my IP over IPv6 |

The two extra names must each have one kind of record only. That is what
makes a browser reach them over one address family, so that the answer is the
visitor's IPv4 or IPv6 address. A CNAME is fine only if its target has that
one kind of record too.

The server needs a public IPv6 address, and the firewall must let ports 80
and 443 in over both families.

## 2. The container

On the server, with Docker and its compose plugin installed:

```sh
git clone https://github.com/HellHunt3r/hellhunter-tools.git
cd hellhunter-tools
BUILD_COMMIT=$(git rev-parse HEAD) docker compose up --build --detach --wait
```

This builds the image from the checked-out commit, starts the container and
returns once its health check passes. The container listens on
`127.0.0.1:9080`; set `TOOLS_PORT` to use another port, here and in the proxy
configuration. It runs as a normal user with a read-only filesystem and no
capabilities, restarts with the server, and has no settings and no data to
back up.

## 3. The web server on the host

Use the example that matches the server:

- nginx: [deploy/host-nginx.conf.example](../deploy/host-nginx.conf.example)
- Apache: [deploy/host-apache.conf.example](../deploy/host-apache.conf.example)

Each file starts with its install steps, including the `certbot` command for
one certificate that covers the three names. Two things in them matter:

- **The access log is kept here**, by the web server on the host, in its
  usual place, so that tools such as fail2ban can read it. The container
  writes none, so nothing is logged twice. The README tells visitors that
  this log exists.
- **`X-Forwarded-For` is set by the proxy** for the two What's my IP names,
  and what a visitor sent under that name is dropped. The container answers
  with the address in that header and believes it only from private
  addresses, so its port must stay bound to `127.0.0.1`.

## 4. Check it

```sh
curl -sI https://tools.example.com/ | grep -i -E 'HTTP|content-security|strict-transport'
curl -4 https://ipv4.tools.example.com/    # your IPv4 address
curl -6 https://ipv6.tools.example.com/    # your IPv6 address
curl -s -H 'X-Forwarded-For: 203.0.113.7' https://ipv4.tools.example.com/   # still your address, not 203.0.113.7
```

Then open the site, and What's my IP on it: both addresses appear when your
connection has both. The footer of every page names the commit the site was
built from.

## Updating

```sh
git pull --ff-only
BUILD_COMMIT=$(git rev-parse HEAD) docker compose up --build --detach --wait
```

This fetches the newest commit, builds the image and replaces the container;
it fails if the new one does not pass its health check. The site is
unavailable for a moment while the container is replaced. The footer of the
site then names the new commit.

The public repository gets one commit per release, so the newest commit of
its `main` branch is the newest release.

### How an update reaches visitors

A visitor's browser keeps a copy of the site's files, so that the tools open
without a connection (the service worker, `src/sw.js`, served as `/sw.js`).
That copy does not hold anyone on an old version:

- A page is always asked from the server first. The kept copy is shown only
  when the server gives no answer within three seconds. So the next page a
  visitor opens after a deploy is the new one, without a reload.
- `/sw.js` names the commit and the files of its build, so every deploy
  changes it. The browser asks for it on each visit, never from a cache,
  fetches the new files in the background and deletes the old copy.
- A page that was open during the deploy stays as it is until the visitor
  opens another page. If it then needs a file of the old build that it had
  not loaded yet, the tool says that it could not load; opening the page
  again fixes it. This was so before the service worker too.

During the moment the container is replaced, a returning visitor is shown the
kept copy instead of an error.

The way out, should the kept copy ever cause trouble: replace the code in
`src/sw.js` with a worker that deletes every cache and unregisters itself
(`caches.keys()` with `caches.delete`, then `self.registration.unregister()`,
both in the `activate` handler, with `self.skipWaiting()` in `install`),
remove the registration from `src/main.tsx`, and deploy. Do not remove
`/sw.js` itself for a while: browsers that have the old worker ask for it,
and only a new file at that address reaches them.
