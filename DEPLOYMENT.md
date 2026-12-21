# Deployment

estadodalei.pt runs on the Cyango production EC2 as its own docker compose stack, `estadodalei`. The five websites on that server use the same layout:

| File | What it does |
|---|---|
| `Dockerfile` | Builds the image: one image with the site (Astro SSR), the API (Express) and the scheduled sync, on Node 22. |
| `docker-compose.yml` | Defines the stack. The same file runs on the Mac and on the server. |
| `docker-compose.ec2.yml` | Server only. Puts the website on `cyango-proxy-network`, so Nginx Proxy Manager reaches it by its container name. |
| `scripts/deploy.sh` | Sends the source to the server, builds the image there and starts the stack. |
| `.env.production` | Optional, outside git. The server gets it as `.env`, and compose reads it. Here it holds the secrets (see below). |

## Commands

```sh
pnpm run stack        # Mac: build and start the stack on http://127.0.0.1:20003
pnpm run stack:stop   # Mac: stop the stack
pnpm run deploy       # server: send, build, start, then check the website through NPM
```

The deploy reads the server address and the SSH key from the Cyango `deploy-targets.env`. You can also set `DEPLOY_HOST`, `DEPLOY_USER` and `DEPLOY_SSH_KEY`. The EC2 accepts SSH only from the office IP.

## The five websites

| Domain | Stack | Website container | Port (127.0.0.1) | Database |
|---|---|---|---|---|
| joaomelorodrigues.com | `joao` | `joao-website` | 20000 | none |
| 11hotelschool.com | `11hotelschool` | `11hotelschool-website` | 20001 | none |
| equipevora.com | `equipevora` | `equipevora-website` | 20002 | none |
| estadodalei.pt | `estadodalei` | `estadodalei-website` (port 4000 inside) | 20003 | `estadodalei-mongo`, 127.0.0.1:20100 |
| heybras.com | `heybras` | `heybras-website` | 20004 | `heybras-mongo`, 127.0.0.1:20101, profile `db` (off) |

On the server, each stack lives in its own folder named after the repo (`~/<repo>`), like the Cyango services. No website has a public port. Nginx Proxy Manager (container `cyango-proxy-manager`) handles HTTPS. It forwards `<domain>` and `www.<domain>` to `http://<website container>:<port inside>`.

## MongoDB

| | |
|---|---|
| Service | `mongo`, image `mongo:9.0`, container `estadodalei-mongo` |
| Data | volume `estadodalei_mongo-data`. A deploy does not recreate MongoDB unless its settings change. |
| Access | `mongodb://127.0.0.1:20100/estadodalei` (MongoDB Compass, `pnpm dev`). No password, so only on 127.0.0.1. On the server, use an SSH tunnel. |

```sh
# backup and restore (on the Mac or on the server)
docker exec estadodalei-mongo mongodump --db estadodalei --gzip --archive > backup.archive.gz
docker exec -i estadodalei-mongo mongorestore --gzip --archive --drop < backup.archive.gz
```

## Raw files (scrapers)

| | |
|---|---|
| Volume | `estadodalei_raw-data`, mounted in `estadodalei-website` at `/data/raw` (`RAW_DATA_DIR`). Outside Docker: `.data/raw` at the repo root (ignored by git). |
| What | Original files the scrapers download (PDFs, images), for internal use only: to prove the source and to extract again without downloading again. Never served by the website. |
| Layout | `apps/api/src/rawStore.ts`. Files are named by the SHA-256 of their content (`ab/abcdef….pdf`); the metadata (source URL, date, type) lives in MongoDB. |

A deploy keeps the volume. `mongodump` does not include these files, so back them up on their own:

```sh
# backup and restore (on the server)
docker run --rm -v estadodalei_raw-data:/data -v "$PWD":/backup alpine tar -czf /backup/raw-data.tar.gz -C /data .
docker run --rm -v estadodalei_raw-data:/data -v "$PWD":/backup alpine tar -xzf /backup/raw-data.tar.gz -C /data
```

The disk is shared with the other sites and Cyango: check the free space (`df -h /`) as the archive grows.

### Change the MongoDB version

A new major version cannot open old data files (for example 4.4 to 9.0). Change the image in `docker-compose.yml`, then:

- Mac: `scripts/upgrade-mongo.sh <old image>`. It dumps with the old version, keeps a copy of the old volume, restores into the new version and compares the document counts.
- Server: dump from the running database, `scripts/deploy.sh mongo` with a new volume, restore, compare the counts, then `scripts/deploy.sh`.

On 2026-12-16 the database moved from MongoDB 4.4 to 9.0 this way, on the Mac and on the server.

## Secrets

`.env.production` (outside git) holds `HEARTBEAT_URL`, `ADMIN_TOKEN`, `POSTHOG_KEY` and `POSTHOG_HOST`. The deploy sends it to the server as `~/estadodalei/.env`.

The website needs up to about 0.8 GB of memory during a sync. Its limit is 2 GB.
