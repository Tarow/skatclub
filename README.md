# Skatclub

A web application for playing Skat online with friends. Users can create and join tables, manage their accounts, and view game statistics. The application supports desktop and mobile layouts as well as OIDC login.

![Skatclub game table](screenshots/game_table.png)

## Deployment (Docker Compose)

```yaml
services:
  skat:
    image: ghcr.io/tarow/skatclub:latest
    restart: unless-stopped
    ports:
      - '3210:3210'
    volumes:
      - ./data:/data
    environment:
      BETTER_AUTH_SECRET: secret # Generate using  `openssl rand -base64 32`
      ADMIN_USERNAME: admin
      ADMIN_PASSWORD: password
      ADMIN_EMAIL: admin@example.org
      # GUESTS_ENABLED: true # guests without an account join tables by invitation; otherwise set in Admin › Anmeldung
```

## Development

Tools come from the Nix devshell (`nix develop`).

```sh
pnpm install
pnpm dev                # server on :3210 + Vite dev server
pnpm test               # unit tests
pnpm build && pnpm e2e  # Playwright tests
```
