# Hosting

Byggvir is one container with no database server. Everything it stores is in one directory.

## Start

```sh
cp .env.example .env                           # set PUBLIC_URL
mkdir -p data && sudo chown 1000:1000 data     # the container runs as uid 1000
docker compose up -d
docker compose logs byggvir | grep join
```

The log shows a one-time link, `<PUBLIC_URL>/app/join?token=…`. Open it to create the first account, which
becomes the administrator. After that the link is dead and new people come in through invites from the
People page.

## Reverse proxy

Put a reverse proxy with HTTPS in front. Passkeys only work over HTTPS and are tied to the host name in
`PUBLIC_URL`, so decide the address before creating accounts. Changing it later locks out everyone who
signs in only with a passkey; Google sign-in still works.

Allow request bodies of 30 MB, for picture uploads.

## Configuration

| Variable                                    | Meaning                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `PUBLIC_URL`                                | The address of the site, no trailing slash. Required in practice.                  |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional. Google sign-in is normally set up under Settings, which wins over these. |
| `SOURCE_URL`                                | Where the footer's source link points. Change it if you run a modified copy.       |
| `LIVSMEDELSVERKET_URL`                      | Where the nutrition data is fetched from. Only needed for a mirror or a test.      |
| `PORT`                                      | Port inside the container, default 3000.                                           |
| `DATA_DIR`                                  | Where everything is stored, `/data` in the image.                                  |

The rest is set in the app under Settings: languages, logo and icon, Google sign-in, nutrition data,
comments, the address of a Grotti server to suggest to those who connect their own account, and who runs the
site for the privacy policy and terms.

The Android app is handed out by the image itself once it has been signed with a key. See
[ANDROID.md](ANDROID.md).

People can connect a Grotti at any public https address. A Grotti on the local network, or without https,
works only when it is the address set under Settings.

## Updates

Every push to `main` publishes `ghcr.io/fiddur/byggvir:main`, with a `sha-<short>` tag alongside for
rollbacks.

```sh
docker compose pull
docker compose up -d
```

Database migrations run by themselves at start. `GET /api/health` answers `{"ok":true,"build":"<git sha>"}`,
and the image has a Docker health check.

## Backup

Everything is in the data directory: `byggvir.sqlite`, the `images` folder and two small secret files. Keep
backups private, since the database can also hold the Google client secret and the keys to
people's Grotti accounts. Stop the container and copy the
directory, or copy it while running after:

```sh
sqlite3 data/byggvir.sqlite ".backup data/backup.sqlite"
```

Replacing `session-secret` in the data directory signs everyone out and ends all share links to private
recipes and drafts.

## Moving from Tandoor

```sh
docker compose exec byggvir node src/cli/import-tandoor.ts \
  --url https://tandoor.example.org --token <Tandoor API token>
```

It copies recipes, pictures, times, portions and sources. The keyword `Public` decides which recipes are
public, the keywords under `Categories` become categories, and other keywords become tags. Change the two
names with `--public-keyword` and `--category-keyword`. The token can also be given as `TANDOOR_TOKEN`.

Recipes already copied are skipped, so it can be run again. Old Tandoor addresses of the form
`/public/recipe/<id>-<name>/` redirect to the copied recipe.
