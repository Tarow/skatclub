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
```
