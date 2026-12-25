# Backups: how they work, how to restore

## What is kept
Once a day the `backup` container dumps the database, encrypts the dump to a **public** `age` key, and writes
`backups/portfolio-<UTC time>.dump.age` next to the compose file. The newest 14 stay. The plain dump exists only in
memory. The machine holds only the public key: anyone who steals the backups, or the machine, cannot read them.

## One-time setup (on a different computer, not the server)
```sh
age-keygen -o age.key          # prints: Public key: age1....
```
- Put the **public** key (`age1...`) in `.env.production` as `BACKUP_AGE_PUBLIC_KEY`.
- A restored database is still sealed: it needs the same `PROFILE_ENCRYPTION_KEY` (and `USER_HASH_SALT`), which are in
  no backup. Keep them too, apart from the backups.
- Keep `age.key` (the private half) in a password manager **and** printed in a safe place. Without it the backups are worthless.
- Copy `backups/` to another computer too (see below): a backup on the same disk only protects against mistakes, not
  against the disk dying.

## One-time setup on the server
The container writes as user 1000, and on Linux Docker would create `backups/` owned by root: every backup would fail
with "permission denied". Create the folder yourself **before** the first start:
```sh
mkdir -p backups && sudo chown 1000:1000 backups
```

## Take a backup now
```sh
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm -e BACKUP_RUN_ONCE=1 backup
```

## Restore (into an empty database)
A restore brings back the accounts that people deleted after that backup was made. The logs say when an account was
deleted (`account_deleted`), not which one, so restore the newest backup you can, and only when you have to.

1. Make an empty database owned by the app's role:
   ```sh
   docker compose --env-file .env.production -f docker-compose.prod.yml exec db \
     psql -U postgres_admin -d postgres -c 'CREATE DATABASE portfolio_restore OWNER portfolio_app'
   ```
2. Restore, giving the private key on standard input (so it is never saved on the server):
   ```sh
   docker compose --env-file .env.production -f docker-compose.prod.yml run --rm -T --no-deps --entrypoint sh backup \
     -c 'cat > /tmp/age.key && /usr/local/bin/restore.sh /backups/portfolio-YYYYMMDDTHHMMSSZ.dump.age /tmp/age.key \
         "postgresql://portfolio_app:<APP_DB_PASSWORD>@db:5432/portfolio_restore"' < /path/to/age.key
   ```
   It refuses a database that already has tables (exit 3) and a wrong key (exit 1).
3. Check it (`psql ... -d portfolio_restore`), then switch the API over: stop the stack, change `APP_DB_NAME` /
   the connection to the restored database, or rename it (`ALTER DATABASE portfolio RENAME TO portfolio_old` then
   `ALTER DATABASE portfolio_restore RENAME TO portfolio`) while the API is stopped, and start it again.

## Copying backups off the machine
The server cannot send them: the backup container has no way out to the internet. Another computer fetches them instead,
over SSH (through Tailscale, for example), with `infrastructure/backup/pull.sh`:

```sh
infrastructure/backup/pull.sh me@server:portfolio-tracker/backups ~/portfolio-backups
```

It fails, with a desktop notice on macOS, when the newest copy is older than 48 hours (`BACKUP_MAX_AGE_HOURS`). While
new ones keep arriving it also deletes copies older than 90 days (`BACKUP_KEEP_DAYS`), always keeping the newest 14: the
privacy page promises that erased accounts do not stay in backups for longer, so **run it every day**. Nothing on the
server is touched. To run it every day on a Mac, save this as
`~/Library/LaunchAgents/portfolio.backups.plist` with your own paths, then `launchctl load` it:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>portfolio.backups</string>
  <key>ProgramArguments</key>
  <array>
    <string>/path/to/portfolio-tracker/infrastructure/backup/pull.sh</string>
    <string>me@server:portfolio-tracker/backups</string>
  </array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>13</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardErrorPath</key><string>/tmp/portfolio-backups.log</string>
</dict>
</plist>
```

## Practise it
A backup you have never restored is a hope. Restore into `portfolio_restore` once now, and again after any change to this setup.
