# Coolify adapter

Browse a self-hosted Coolify and deploy or restart its applications.
Service id `coolify`, one connection method, API token authentication.

## Connect

| Field | Meaning |
| --- | --- |
| `baseUrl` | Address of your Coolify, for example `https://coolify.example.com` |
| `apiToken` | A token from Keys & Tokens. Keep it in a secret |

Enable the API under Settings, then create a token.
A read-only token is enough to browse.
Deploying and restarting need a token that may write.

## What it shows

Applications, services, databases, servers and the deployments that are running now.
The health check reads the Coolify version.

## Actions

`deploy-application` and `restart-application` change what runs on your server, so each asks for approval.
Coolify answers when it has queued the work, not when the application is up.
Read the application's status afterwards.

The token is sent only to `baseUrl` and redirects are refused, so it cannot be forwarded elsewhere.
