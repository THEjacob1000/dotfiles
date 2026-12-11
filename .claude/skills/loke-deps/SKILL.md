---
name: loke-deps
description: Local MySQL, PostgreSQL, MongoDB, RabbitMQ, Redis or S3 for tests and dev runs in a LOKE checkout (remote github.com/LOKE/*), through the `loke deps` CLI. Use before starting any database, queue or bucket there.
generated-by: numen-sync
---

# Local infra in LOKE repos

Services come from the `loke` CLI (source in `~/Documents/Developer/loke-cli`), not `docker run`,
the repo's own `docker compose`, testcontainers or a hand-rolled container. They are shared with
Jacob and other agents, so a second copy fights over ports and state.

- `loke deps list` first; start only what's missing: `loke deps start postgres redis` (names:
  `mysql postgres mongo rabbitmq redis s3`, plus opt-in `gate`).
- Ports match loke-data, but Postgres is stock postgis (no `ulid` extension) and S3 only creates
  `reporter-local` unless `LOKE_S3_BUCKETS` is set; check those before blaming the test.
- Leave services running when done. Don't `loke deps stop` services you didn't start.
- Real data instead of an empty DB: `loke db pull -d <database>`, only when asked, since a pull
  replaces the local database outright.
- If Docker isn't running or `loke deps` fails, report it rather than launching the services another
  way.

Exception, loke-rs: follow that checkout's `AGENTS.md`, test skill and task runner for its test
backends, isolation and cleanup. Its native/Docker choices and pinned services belong there; don't
substitute `loke deps`, a copied version pin or a manual startup recipe for its fixture lifecycle.
