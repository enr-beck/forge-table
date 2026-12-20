# Learnings: CI, TypeScript, hosting

Index: [learnings.md](../learnings.md). Format: problem – cause – workaround.

## 2026-12-18 · CI did not run on Claude session branches
- **Problem:** `ci-watch` found no run for a commit pushed to `claude/project-thread-…`.
- **Cause:** `.github/workflows/ci.yml` only listed `main` and `phase-*` under `push.branches`.
- **Fix:** `claude/**` added to the push filter. With an open PR from such a branch, each push started two runs (push and `pull_request`); the `pull_request` trigger was therefore removed – the push run shows on the PR. Since 2026-12-19 the trigger is back for PRs from forks only (an `if` on each job; for PRs from our own branches the jobs are skipped). Docs-only commits (`**.md`, `planning/**`) start no run at all (`paths-ignore`).

## 2026-12-20 · Nightly fuzz run: Maven Central answers 429
- **Problem:** the fuzz job failed after 30 s in "Fuzz games" without playing a game (run 50601496229): `Could not transfer artifact … status code: 429, Too Many Requests`. No `FUZZ` line in the log, no `target/fuzz` in the artifact, only `fuzz-tests.log`.
- **Cause:** Maven Central's rate limit. The job had its own cache key and no cache yet; `setup-java` saves one only after a green job, so a run with failures would never have created one.
- **Fix:** `fuzz.yml` only reads the cache of CI's gateway job (`actions/cache/restore`, same path and key) and lets Maven retry longer (`MAVEN_OPTS`; the names `aether.transport.http.retryHandler.*` are those of Maven 3.10, Maven 3.9 calls them `aether.connector.http.…`). If it happens again: `gh run rerun <run> --failed`.

## 2026-12-19 · CI: "No plugin found for prefix 'spotless'"
- **Problem:** the gateway job failed in the formatting step after 6 minutes without output (run 50435038952), although the plugin is in `apps/gateway/pom.xml` and the formatting was not the problem.
- **Cause:** Maven could not load the plugin, most likely a network problem with Maven Central (`-q` hides the details). It had to download it in every run despite a cache hit: the gateway and e2e jobs had the same cache key, e2e ended first and saved its cache without Spotless, and the gateway job's save was refused ("Unable to reserve cache").
- **Fix:** the gateway job has its own key (`cache-dependency-path` in `ci.yml`). If it happens again, rerun the job: `gh run rerun <run> --failed`.

## 2026-12-19 · typescript-eslint and TypeScript 7
- **Problem:** typescript-eslint accepts TypeScript below 6.1 only; the repo compiles with 7.
- **Cause:** TypeScript 7 is the native compiler, without the JavaScript API that typescript-eslint uses.
- **Workaround:** both side by side, as Microsoft describes: the package name `typescript` is TypeScript 6 (`npm:@typescript/typescript6`, its command is `tsc6`), `@typescript/native` is TypeScript 7 (command `tsc`, used by `typecheck` and `build`). Back to one package once typescript-eslint supports 7.

## 2026-12-18 · Cloudflare Quick Tunnel: new address is "not found" at first
- **Problem:** right after `cloudflared` prints `https://….trycloudflare.com`, `curl` reports `Could not resolve host`, although the tunnel is registered.
- **Cause:** the new name appears in public DNS only after a while: between 2–3 and about 7 minutes in three tries (Google, Cloudflare and Quad9 resolvers all answered NXDOMAIN before), possibly slower after several tunnels in a row. Negative answers for `trycloudflare.com` are cached only 60 s (SOA), so an early lookup does no lasting harm.
- **Workaround:** `scripts/host.sh` prints the address at once and then checks for up to 10 minutes (DNS-over-HTTPS, `curl --doh-url https://cloudflare-dns.com/dns-query`, independent of local caches) and reports "reachable now". To test a tunnel before local DNS knows it: `curl --resolve <host>:443:<ip>` with an IP from `nslookup <host> 8.8.8.8`.
- `cloudflared` logs `ERR Failed to initialize DNS local resolver … i/o timeout` on this machine; harmless, the tunnel works.
