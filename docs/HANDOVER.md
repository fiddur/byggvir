# Byggvir: handover for the server agent (dharma)

Byggvir is the replacement for the Tandoor fork. It is to run next to Tandoor for now, on its own domain,
so the recipes can be copied over. Tandoor stays untouched until Fredrik says otherwise.

Source: https://github.com/fiddur/byggvir. Image: `ghcr.io/fiddur/byggvir:main`, rebuilt on every push to
`main` (workflow "Build"). A `sha-<short>` tag is pushed alongside for rollbacks.

## 1. Set it up

One container, no database server. Everything it stores is in one directory mounted at `/data`.

```yaml
# compose.yaml, for example in ~/ha-dharma/byggvir/
services:
  byggvir:
    image: ghcr.io/fiddur/byggvir:main
    restart: unless-stopped
    env_file: .env
    ports:
      - '<port for the proxy on astral>:3000'
    volumes:
      - ./data:/data
```

```sh
# .env
PUBLIC_URL=https://<the new byggvir domain>
# Optional, see step 3:
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

- The container runs as the user `node` (uid 1000). The `data` directory must be writable by uid 1000:
  `mkdir -p data && sudo chown 1000:1000 data`.
- `PUBLIC_URL` must be the exact address people will use, with https and no trailing slash. Passkeys are
  bound to that host name, so set it before any account is created. Changing the domain later means
  everyone has to register a new passkey.
- The proxy on astral forwards the new domain to the port above. Plain HTTP between proxy and container is
  fine. Uploads of phone photos can be several MB after the app has scaled them down; allow at least 30 MB
  request bodies.
- The ghcr package is new. If `docker pull` is refused, the package is still private: Fredrik makes it
  public under https://github.com/users/fiddur/packages/container/byggvir/settings, or dharma logs in to
  ghcr the same way as for the Tandoor image.
- Health: `GET /api/health` answers `{"ok":true,"build":"<git sha>"}`. The image has a Docker health check.

## 2. Automatic redeploy

Same arrangement as Tandoor's `update.sh`: poll `ghcr.io/fiddur/byggvir:main`, and when the digest changes
run `docker compose pull && docker compose up -d`. Database migrations run by themselves at start. After a
redeploy, check that `/api/health` shows the new build.

## 3. First account and sign-in

```sh
docker compose logs byggvir | grep join
```

While there are no accounts, the log shows a one-time link:
`https://<domain>/app/join?token=…`. Give that link to Fredrik. He opens it, enters his name and creates a
passkey, and becomes the administrator. The same token is in `data/setup-token`. It stops working once the
first account exists. Sara and others are invited from the People page in the app.

Google sign-in is optional. To turn it on, Fredrik creates an OAuth client (type "Web application") in
Google Cloud Console with the redirect URI `https://<domain>/api/auth/google/callback`, and the client id
and secret go into `.env`. Google sign-in only lets in people who already have an account or an invite; it
does not open the site to anyone with a Google account.

## 4. Copy the recipes from Tandoor

Do this after Fredrik has created his account (imported recipes and ratings are then recorded as his).

1. In Tandoor, signed in as Fredrik: Settings, API, create a token with read access. It looks like
   `tda_…`.
2. Run the import inside the Byggvir container:

   ```sh
   docker compose exec -e TANDOOR_TOKEN=tda_… byggvir \
     node src/cli/import-tandoor.ts --url https://recept.hokasgard.se
   ```

   The URL can also be Tandoor's internal address if the two containers share a network. It must be
   reachable from inside the Byggvir container.

3. The command prints one line per recipe and a summary: imported, skipped, failed, and recipes whose
   picture could not be copied. Exit code 0 means nothing failed.

What it does:

- Copies every recipe in the space the token belongs to: title, description, portions, times, source link,
  ingredients (with their groups and the original text), steps, picture, and Fredrik's rating.
- Recipes with the keyword `Public` become public. Keywords under `Categories` become categories. All
  other keywords become tags. If the keywords are named differently, add
  `--public-keyword <name> --category-keyword <name>`. The first output line says whether both were found;
  if it says NOT FOUND, stop and fix the names, because otherwise everything is imported as private.
- It is safe to run again. Recipes already copied are skipped, so recipes added to Tandoor later can be
  fetched with a second run. Changes made in Tandoor to an already copied recipe are not picked up; to
  re-copy one recipe, delete it in Byggvir first. (Deleting in the app is a soft delete and still counts
  as copied. To start over completely, stop the container, empty the `data` directory except
  `setup-token` and `session-secret`, and start again.)
- Not copied: accounts, meal plans, shopping lists, nutrition, comments, cooking log.

Afterwards, ask Fredrik to look through the front page and a few recipes on the new domain.

## 5. Backup

Everything is in `data/`: `byggvir.sqlite` (plus `-wal` and `-shm` files while running), `images/`,
`session-secret` and `setup-token`. For a consistent copy while running:

```sh
sqlite3 data/byggvir.sqlite ".backup data/backup.sqlite"
```

then copy `data/backup.sqlite` and `data/images/`. Or stop the container and copy the whole directory.

## 6. Later, when Tandoor is retired

If the old domain is pointed at Byggvir, old links of the form `/public/recipe/<id>-<name>/` redirect to
the copied recipe. Passkeys do not follow a domain change, so it is simplest to keep Byggvir on its own
domain and let the proxy redirect the old domain to it.

## For AI assistants

MCP endpoint: `https://<domain>/mcp` (streamable HTTP). An assistant that supports MCP sign-in opens a
Byggvir page where Fredrik signs in with his passkey or Google and approves it. The proxy must pass
`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` and `/oauth/*` through to
the container untouched, and must not strip the `WWW-Authenticate` response header. For clients that cannot
sign in, Fredrik creates an access token under Settings; it is sent as `Authorization: Bearer byg_…`.
`https://<domain>/mcp/public` reads public recipes without sign-in.
