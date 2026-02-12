# HireSync - Realtime Technical Interview Platform

A production-quality platform for live technical interviews featuring collaborative code editing, WebRTC video/audio, secure containerized code execution, session recording, and enterprise features.

## Features

- **Real-time Collaborative Editor** - Monaco editor with cursor presence and live sync
- **WebRTC Video/Audio** - Peer-to-peer communication with TURN fallback
- **Secure Code Execution** - Isolated Docker containers with resource limits
- **Session Recording** - Record and replay interviews with timeline sync
- **Question Bank** - Curated problem library with difficulty and tags
- **Enterprise Ready** - SSO (SAML/OIDC), audit logs, webhooks

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | React 18, TypeScript, Vite, TailwindCSS, Monaco Editor |
| Backend | Node.js, Express, Socket.io, MongoDB, Redis |
| Sandbox | Docker, BullMQ job queue, containerized runners |
| Media | WebRTC, Coturn TURN server |
| Infrastructure | Docker Compose, nginx, MinIO (S3-compatible) |

## Quick Start

### Prerequisites

- Node.js 20+
- Docker & Docker Compose
- Git

### Development Setup

1. **Clone and install dependencies**
   ```bash
   git clone https://github.com/your-org/hiresync.git
   cd hiresync
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

3. **Start infrastructure services**
   ```bash
   docker-compose up -d mongo redis minio
   ```

4. **Start development servers**
   ```bash
   npm run dev
   ```

   This starts:
   - API server at http://localhost:3001
   - Client at http://localhost:3000
   - Sandbox service at http://localhost:4000

### Full Docker Setup

```bash
docker-compose up --build
```

Access the app at http://localhost:3000

## Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| Interviewer | interviewer@example.com | password123 |
| Candidate | candidate@example.com | password123 |

## Project Structure

```
hiresync/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/    # UI components
│   │   ├── pages/         # Route pages
│   │   ├── stores/        # Zustand stores
│   │   ├── lib/           # API, socket, WebRTC
│   │   └── types/         # TypeScript types
│   └── Dockerfile
├── server/                 # Express API server
│   ├── src/
│   │   ├── routes/        # API routes
│   │   ├── models/        # Mongoose models
│   │   ├── middleware/    # Auth, validation
│   │   ├── socket/        # Socket.io handlers
│   │   └── config/        # Configuration
│   └── Dockerfile
├── sandbox-service/        # Code execution service
│   ├── src/
│   │   ├── executor/      # Docker execution
│   │   └── utils/         # Logging
│   └── Dockerfile
├── shared/                 # Shared TypeScript types
├── docs/                   # API documentation
│   ├── openapi.yaml       # OpenAPI 3.1 spec
│   └── schema.graphql     # GraphQL schema
├── config/                 # Configuration files
├── scripts/                # Setup scripts
└── docker-compose.yml
```

## API Documentation

- **OpenAPI Spec**: `docs/openapi.yaml`
- **GraphQL Schema**: `docs/schema.graphql`
- **Swagger UI**: http://localhost:3001/docs (when running)

## Key Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/v1/auth/login | Authenticate user |
| POST | /api/v1/sessions | Create interview session |
| POST | /api/v1/sessions/:id/run | Execute code |
| GET | /api/v1/sessions/:id/replay | Get recording |

## Socket Events

| Event | Direction | Description |
|-------|-----------|-------------|
| session:join | Client→Server | Join a session |
| editor:update | Client→Server | Sync code changes |
| editor:cursor | Client→Server | Sync cursor position |
| run:start | Client→Server | Execute code |
| run:result | Server→Client | Execution result |

## Security

- JWT authentication with refresh tokens
- Sandboxed code execution (no network, resource limits)
- Rate limiting and input validation
- CORS configuration
- Helmet security headers

## Environment Variables

See `.env.example` for all available options. Key variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment | development |
| `JWT_SECRET` | JWT signing key | (required) |
| `MONGODB_URI` | MongoDB connection | mongodb://localhost |
| `REDIS_URL` | Redis connection | redis://localhost |
| `MAX_CONCURRENT_JOBS` | Sandbox concurrency | 5 |

## Scripts

```bash
npm run dev           # Start dev servers
npm run build         # Build all packages
npm run test          # Run tests
npm run lint          # Run linter
npm run docker:dev    # Docker dev mode
npm run docker:prod   # Docker production
npm run db:seed       # Seed demo data
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

MIT License - see LICENSE file

## Support

- Issues: https://github.com/your-org/hiresync/issues
- Docs: https://docs.hiresync.dev
