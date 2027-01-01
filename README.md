# Conduit – RealWorld Application

[![CI](https://img.shields.io/github/actions/workflow/status/McCarthyCode/conduit-container/ci.yml?label=CI)](https://github.com/McCarthyCode/conduit-container/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/github/actions/workflow/status/McCarthyCode/conduit-container/tests.yml?label=tests)](https://github.com/McCarthyCode/conduit-container/actions/workflows/tests.yml)
[![release](https://img.shields.io/github/actions/workflow/status/McCarthyCode/conduit-container/release.yml?branch=main&label=release)](https://github.com/McCarthyCode/conduit-container/actions/workflows/release.yml)
[![latest](https://img.shields.io/github/v/release/McCarthyCode/conduit-container?sort=semver&label=latest)](https://github.com/McCarthyCode/conduit-container/releases/latest)
[![license](https://img.shields.io/badge/license-MIT-blue)](#11-license)
[![platforms](https://img.shields.io/badge/platforms-linux%2Famd64%20%7C%20linux%2Farm64-lightgrey?logo=docker&logoColor=white)](#10-releases)
[![python](https://img.shields.io/badge/python-3.7-blue?logo=python&logoColor=white)](backend/Dockerfile)
[![django](https://img.shields.io/badge/django-1.10-092E20?logo=django&logoColor=white)](backend/requirements.txt)
[![angular](https://img.shields.io/badge/angular-17-DD0031?logo=angular&logoColor=white)](frontend/package.json)

> **Note:** This is [McCarthyCode](https://github.com/McCarthyCode)'s fork of [behrouzRajaei/conduit-container](https://github.com/behrouzRajaei/conduit-container).

A fully dockerized implementation of the RealWorld / Conduit application using Django (REST Framework) for the backend and Angular for the frontend. The project follows a modular architecture and is designed to be deployed easily using Docker, Docker Compose, and automatic GitHub Actions deployment.

## Table of Contents

1. [Features](#1-features)
2. [Prerequisites](#2-prerequisites)
3. [Installation](#3-installation)
4. [Usage](#4-usage)
5. [Security & Secrets](#5-security--secrets)
6. [Entrypoint Script](#6-entrypoint-script)
7. [API Endpoints](#7-api-endpoints)
8. [Contributing](#8-contributing)
9. [Automatic Deployment](#9-automatic-deployment)
10. [Releases](#10-releases)
11. [License](#11-license)

## 1. Features

- Dockerized backend (Django + Django REST Framework)
- Dockerized frontend (Angular + Nginx)
- PostgreSQL database inside a container
- JWT-based authentication
- RealWorld API specification compliant
- Modular backend architecture (authentication, articles, profiles, core)
- Production-ready WSGI server (Gunicorn)
- Entrypoint script ensures proper container startup order

## 2. Prerequisites

Ensure the following tools are installed:

- [Docker](https://docs.docker.com/get-docker/)
- [Docker Compose](https://docs.docker.com/compose/install/#plugin-linux-only) (only for Linux systems running Docker Engine and Docker CLI)
- [Git](https://git-scm.com/install/)

No local Python, Node.js, or database installation is required.

## 3. Installation

- Clone the repository:

```bash
git clone git@github.com:McCarthyCode/conduit-container.git
cd conduit-container
```

- Environment Variables

Before starting the project, Create a .env from the example file:

```bash
cp .env.example .env
```

The backend needs its own private key and doesn't start without one. Generate a key:

```bash
docker run --rm python:3.7-alpine python -c "import secrets; print(secrets.token_hex(32))"
```

Put the result in `.env` as `DJANGO_SECRET_KEY`. Use a different key for each installation, and keep it out of version control. Your own value works too if it's random and has at least 32 characters; avoid `$`, `#` and quotes, which have a special meaning in `.env`.

Adjust the other values inside .env according to your environment. `VERSION` picks the [release](#10-releases) to run, without the leading `v`: for release `v0.1.0`, set `VERSION=0.1.0`.

Each container gets only the settings that `docker-compose.yaml` lists for it under `environment`. To pass another one from `.env`, add its name to that service in a `docker-compose.override.yml`. A variable of the same name in the shell that runs Compose takes precedence over `.env`.

- Pull the container images of that release and start all services:

```bash
docker compose pull
docker compose up -d
```

To run your own changes instead, build both images locally with the tag that `VERSION` names, and skip the pull:

```bash
docker build -t ghcr.io/mccarthycode/conduit-backend:dev ./backend
docker build -t ghcr.io/mccarthycode/conduit-frontend:dev ./frontend
# with VERSION=dev in .env
docker compose up -d
```

- Verify running containers:

```bash
docker compose ps
```

## 4. Usage

### Frontend

The Angular frontend is available at:

```
http://<SERVER_IP>:8282
```

You can:

- Register a new user
- Log in
- View, create, and favorite articles
- Follow user profiles

### Backend API

The Django REST API is available at:

```
http://<SERVER_IP>:8000/api/
```

Example test request:

```
curl http://<SERVER_IP>:8000/api/
```

Logs can be inspected using:

```bash
docker logs conduit-backend
```

And persisted to a file:

```bash
docker logs conduit-backend > backend-logs.txt
```

### Database

Only the other containers can reach PostgreSQL, at `db:5432`. To open a `psql` prompt in the database container:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"'
```

To connect with a tool on the same machine, create a `docker-compose.override.yml` next to `docker-compose.yaml`. Compose reads it automatically, and Git ignores it:

```yaml
services:
  db:
    ports:
      - "127.0.0.1:5432:5432"
```

Run `docker compose up -d`, then connect to `127.0.0.1:5432` with the database name, user and password from `.env`. If port 5432 is already in use, change the first `5432` to a free port and connect to that one.

## 5. Security & Secrets

- No passwords, tokens, or credentials are hardcoded
- All sensitive configuration is injected via environment variables
- .env files are excluded from version control
- No SSH keys or IP addresses are stored in the repository
- Do not expose database ports externally

## 6. Entrypoint Script

The backend container uses an entrypoint script (entrypoint.sh) to ensure proper startup:
Entrypoint command:

```
#!/bin/sh
set -e

# Stop if DJANGO_SECRET_KEY isn't set to a private key
python -m conduit.secret_key

# Run migrations
python manage.py migrate --noinput

# Start Gunicorn
gunicorn conduit.wsgi:application --bind 0.0.0.0:8000
```

This ensures:

- Correct container startup order
- No Django dev server in production
- Proper handling of concurrent requests

Nginx handles the Angular frontend with:

- /api/ requests proxied to backend
- All other requests served from frontend build

## 7. API Endpoints

### Authentication

- POST /api/users – Register
- POST /api/users/login – Login
- GET /api/user – Current user

### Articles

- GET /api/articles
- POST /api/articles
- GET /api/articles/{slug}
- POST /api/articles/{slug}/favorite

### Profiles

- GET /api/profiles/{username}
- POST /api/profiles/{username}/follow

All responses follow the RealWorld API specification.

## 8. Contributing

Contributions are welcome.

Steps:

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push the branch
5. Open a Pull Request

Follow existing code style and conventions.

Every Pull Request to `main` runs the unit tests and the [RealWorld](https://github.com/realworld-apps/realworld) test suites. To run them yourself, see [tests/README.md](tests/README.md).

## 9. Automatic Deployment

This project includes a GitHub Actions workflow (.github/workflows/deploy.yml) that automates deployment:
1. *Build images*: Frontend and Backend containers are built in the GitHub Runner.
2. *Push to registry*: Built images are pushed to a container registry (e.g., GHCR).
3. *Deploy on VM*: Only docker-compose.yml (and optionally .env) is needed on the virtual machine.
4. *Start latest image*: The workflow ensures that the latest image is pulled and running.
5. *Clean up*: Previous containers are removed automatically to prevent conflicts.

The workflow writes `.env` from the repository's Actions secrets. Set the `DJANGO_SECRET_KEY` secret to [a private key](#3-installation) first, or the backend won't start.

Only the necessary files for deployment are used, keeping the process clean and reproducible.

## 10. Releases

Each merge to `main` publishes a [GitHub Release](https://github.com/McCarthyCode/conduit-container/releases) with a [semantic version](https://semver.org/), plus matching backend and frontend container images on GHCR (.github/workflows/release.yml). The [Packages](https://github.com/users/McCarthyCode/packages?repo_name=conduit-container) section of the repository page lists both images:

- `ghcr.io/mccarthycode/conduit-backend`
- `ghcr.io/mccarthycode/conduit-frontend`

Both are built for `linux/amd64` and `linux/arm64`. Release `v0.1.0` has these image tags:

| Image tag | Points to |
| --- | --- |
| `0.1.0` | That release |
| `0.1` | The newest `0.1.x` release |
| `latest` | The newest release |

Every Pull Request to `main` needs exactly one release label, which decides the next version:

| Label | Use it for | Effect |
| --- | --- | --- |
| `release:major` | Changes that break existing setups | `v1.4.2` → `v2.0.0` |
| `release:minor` | New features | `v1.4.2` → `v1.5.0` |
| `release:patch` | Fixes | `v1.4.2` → `v1.4.3` |
| `release:none` | Changes that need no release, such as docs | no release |

The highest label among the Pull Requests merged since the last release wins. If they are all `release:none`, nothing is published, and those changes go out with the next release.

The deployment workflow in [section 9](#9-automatic-deployment) is separate: it tags its images with a short commit SHA and never moves `latest`.

## 11. License

This project is licensed under the [MIT License](LICENSE.txt), except for third-party code as noted below.

- **Containerization and deployment**: created by [Behrouz Rajaei](https://github.com/behrouzRajaei) in the [upstream project](https://github.com/behrouzRajaei/conduit-container), with later changes by [Matt McCarthy](https://github.com/McCarthyCode) in this fork.
- **`frontend/`**: based on Thinkster's [Angular RealWorld example app](https://github.com/gothinkster/angular-realworld-example-app), under the MIT License in [`frontend/LICENSE`](frontend/LICENSE).
- **Theme and default avatar**: copied from the RealWorld project, under the MIT License in [`frontend/src/assets/vendor/realworld/LICENSE`](frontend/src/assets/vendor/realworld/LICENSE).
- **`backend/`**: based on Thinkster's [Django RealWorld example app](https://github.com/gothinkster/django-realworld-example-app). We found no license in that repository, so `LICENSE.txt` doesn't cover Thinkster's code in `backend/`.
