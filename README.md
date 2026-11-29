# Skatclub

A web application for playing Skat online with friends. Users can create and join tables, manage their accounts, and view game statistics. The application supports desktop and mobile layouts as well as OIDC login.

![Skatclub game table](screenshots/game_table.png)

## Deployment

```yaml
services:
  skat:
    image: ghcr.io/tarow/skatclub:latest
    restart: unless-stopped
    ports:
      - '3210:3210'
    volumes:
      - ./data:/data:U
    environment:
      BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:?generate one with: openssl rand -base64 32}
      ADMIN_USERNAME: admin
      ADMIN_PASSWORD: change-me
      ADMIN_EMAIL: admin@example.org
```

```sh
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" > .env
docker compose up -d
```

The app is then available at `http://localhost:3210`.

`BETTER_AUTH_SECRET` is required and must stay outside the database: it signs the session cookies, so a leaked database alone yields no usable sessions. Changing it signs everybody out.

### OIDC

OIDC can be configured in the admin area or through `OIDC_*` environment variables. Register `<PUBLIC_URL>/api/auth/callback/oidc` as the redirect URI at your provider (the admin area shows the exact value).

The app sends no email, so it never trusts an email address to link accounts. A provider login whose email already belongs to an account is refused. Existing users sign in with their password and link the provider under _Konto_. From then on they can sign in through the provider.
