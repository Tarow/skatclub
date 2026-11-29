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
      BETTER_AUTH_SECRET: secret
      ADMIN_USERNAME: admin
      ADMIN_PASSWORD: password
      ADMIN_EMAIL: admin@example.org
```

```sh
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" > .env
docker compose up -d
```

The app is then available at `http://localhost:3210`.

