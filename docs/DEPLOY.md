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
git clone https://github.com/HellHunt3r/tools.git
cd tools
BUILD_COMMIT=$(git rev-parse HEAD) OS_UPDATES_DATE=$(date -u +%F) docker compose up --build --detach --wait
```

This builds the image from the checked-out commit, starts the container and
returns once its health check passes. `OS_UPDATES_DATE` is today's date in
UTC; [Updating](#updating) says what it is for. The container listens on
`127.0.0.1:9080`; set `TOOLS_PORT` to use another port, here and in the proxy
configuration. It runs as a normal user with a read-only filesystem and no
capabilities, restarts with the server, and has no settings and no data to
back up.

The server is usually shared with other sites, so `compose.yml` also bounds
what the container may take:

| Bound | Value | In `compose.yml` |
| --- | --- | --- |
| Memory, with no swap on top | 128 MB | `mem_limit`, `memswap_limit` |
| Processes | 64 | `pids_limit` |
| The container's log | 3 files of 10 MB | `logging` |
| `/tmp`, the only place it can write | 16 MB, counted as memory | `tmpfs` |
| nginx workers | 2, not one per processor | `worker_processes` in `nginx/nginx.conf` |

nginx serving static files stays far below all of them. To see what the
running container has:

```sh
docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.PidsLimit}} {{.HostConfig.LogConfig}}' "$(docker compose ps -q tools)"
```

## 3. The web server on the host

Use the example that matches the server:

- nginx: [deploy/host-nginx.conf.example](../deploy/host-nginx.conf.example)
- Apache: [deploy/host-apache.conf.example](../deploy/host-apache.conf.example)

Each file starts with its install steps, including the `certbot` command for
one certificate that covers the three names. Two things in them matter:

- **The logs are kept here**, by the web server on the host, and they are
  what the privacy policy says they are (next part). The container writes
  no access log, so nothing is logged twice. What it does write is nginx's
  error log, to the container's output, which Docker keeps in at most three
  files of 10 MB (`docker compose logs tools`). A line there names the
  address the request came from, which behind the proxy is the proxy's own.
  Both examples refuse a request with a body over 1 KB themselves, so the
  container's nginx, which would write an error line for each one, does not
  see them.
- **`X-Forwarded-For` is set by the proxy** for the two What's my IP names,
  and what a visitor sent under that name is dropped. The container answers
  with the address in that header and believes it only from private
  addresses, so its port must stay bound to `127.0.0.1`.

### The logs

The site has no privacy policy of its own: the foot of every page links to
the one on hellhunter.dev, and <https://hellhunter.dev/privacy/#logs> says
what the server logs and that the logs are deleted after 30 days. The server
has to do what that page says, so the examples do not leave the logs to the
web server's defaults:

- **What is logged.** The access log has its own format with the time, the
  visitor's IP address, the request line, the status, the size of the
  answer, how long it took and the user agent:

  ```
  2026-12-15T16:40:40+0000 203.0.113.7 "GET /uuid HTTP/1.1" 200 1840 5523 "Mozilla/5.0 ..."
  ```

  The usual "combined" format is not used: it has no duration, and it holds
  the page a visitor came from. Apache's error log gets a format without
  that page too. nginx's error log format cannot be set, and a line about a
  failed request can name it.
- **Where.** In a folder of their own, `/var/log/apache2/hellhunter-tools/`
  or `/var/log/nginx/hellhunter-tools/`, as `access.log` and `error.log`.
  The install steps at the top of each example create the folder. The
  server's own rotation rule is for `/var/log/apache2/*.log` (or
  `nginx/*.log`) and keeps files for another time, and logrotate refuses a
  file that two rules name.
- **For how long.** [deploy/logrotate.example](../deploy/logrotate.example)
  starts a new file every day and keeps 30 old ones:

  ```sh
  cp deploy/logrotate.example /etc/logrotate.d/hellhunter-tools
  logrotate --debug /etc/logrotate.d/hellhunter-tools    # says what it would do, changes nothing
  systemctl status logrotate.timer                       # logrotate itself runs once a day
  ```

  An entry is deleted 30 days after its day ends. The rule rotates an empty
  log too (`ifempty`): logrotate deletes old files only when it rotates, so
  without it a file from before a quiet time would stay.
- **Who reads them.** A tool that reads the access log, such as fail2ban,
  needs a filter for this format; the filters it brings expect "combined".

A copy of the site under another name that keeps other fields or another
time needs a privacy policy of its own that says so, and its own links in
`src/lib/build.ts`.

### Changing a server that already runs the site

For a server set up before the logs had their own folder and format:

1. Create the folder (the command at the top of the example).
2. In the site's configuration, take over the format line and, in every
   virtual host or server block, the two log lines (and for Apache the
   `ErrorLogFormat` line) from the example.
3. `apachectl configtest` (or `nginx -t`), then reload the web server.
4. Install the logrotate file and try it with `--debug`, as above.
5. Open the site once and read the last line of the new `access.log`: seven
   fields, no address of another page.
6. The old log files (`hellhunter-tools-access.log*`, or the site's lines in
   the server's shared log) still hold the old format. Delete them once
   they are 30 days old, or at once.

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

On the server, the last line of the access log is your request, with the
fields named above and nothing else:

```sh
tail -n 1 /var/log/apache2/hellhunter-tools/access.log    # or /var/log/nginx/...
```

## Updating

```sh
git pull --ff-only
BUILD_COMMIT=$(git rev-parse HEAD) OS_UPDATES_DATE=$(date -u +%F) docker compose up --build --detach --wait
```

This fetches the newest commit, builds the image and replaces the container;
it fails if the new one does not pass its health check. The site is
unavailable for a moment while the container is replaced. The footer of the
site then names the new commit.

The public repository gets one commit per release, so the newest commit of
its `main` branch is the newest release.

### The image's operating system packages

The image is built on an nginx image of a fixed version, and the build then
installs the security fixes that came out for its packages since
(`apk upgrade` in the `Dockerfile`). Docker keeps the result of a build step
and uses it again for as long as nothing in front of the step changes, so
without help an image built weeks later would still have the packages of the
first day. `OS_UPDATES_DATE` is that help: the date goes into the build in
front of the step, so the first build of a day runs it again, and later
builds of the same day reuse it.

The image keeps the date, and a running container says from which day its
packages are:

```sh
docker compose exec tools cat /etc/os-updates-date
```

An empty answer means the image was built without `OS_UPDATES_DATE`. The
date is not served by the site. To refresh the packages without a new
release, run the update command again on another day.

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

## Once or twice a year: the end date of security.txt

`/.well-known/security.txt` tells people who find a security problem where to
report it. The format wants an end date (`Expires`), after which the file
counts as out of date. Here it is a plain file,
`public/.well-known/security.txt`, with a fixed date, so that the same source
still gives the same files. The date is renewed by a commit: a test
(`src/lib/securitytxt.test.ts`) fails once fewer than 60 days are left, and
then `Expires` is set to about six months from that day and the site is
released.
