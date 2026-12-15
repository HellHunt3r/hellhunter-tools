# Reporting a security problem

Please report it in private, not in public: open
<https://github.com/HellHunt3r/tools/security/advisories/new>
(the repository's Security tab, "Report a vulnerability"). You need a GitHub
account for it. Only the maintainer sees the report. The site names the same
way in <https://tools.hellhunter.dev/.well-known/security.txt>.

What is of interest above all is anything that breaks a promise of the
[README](README.md):

- a way for something entered into a tool to leave the browser,
- a gap in the Content Security Policy or the other headers,
- a tool that gives a wrong answer where that matters for security, such as
  the password generator or the hashes,
- a problem in the container or in the example web server configurations.

There is one version: the one the site runs, which is the newest commit
here. A fix comes as a new release.
