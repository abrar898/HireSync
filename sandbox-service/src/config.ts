import dotenv from 'dotenv';

dotenv.config();

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  maxConcurrentJobs: parseInt(process.env.MAX_CONCURRENT_JOBS || '5', 10),
  jobTimeoutMs: parseInt(process.env.JOB_TIMEOUT_MS || '30000', 10),
  maxMemoryMb: parseInt(process.env.MAX_MEMORY_MB || '256', 10),

  // Container settings
  docker: {
    socketPath: process.env.DOCKER_SOCKET || '/var/run/docker.sock',
    network: process.env.DOCKER_NETWORK || 'none',
  },

  // Language-specific runner images
  runners: {
    javascript: process.env.RUNNER_JAVASCRIPT || 'hiresync/runner-node:20',
    typescript: process.env.RUNNER_TYPESCRIPT || 'hiresync/runner-node:20',
    python: process.env.RUNNER_PYTHON || 'hiresync/runner-python:3.12',
    java: process.env.RUNNER_JAVA || 'hiresync/runner-java:21',
    cpp: process.env.RUNNER_CPP || 'hiresync/runner-cpp:latest',
    c: process.env.RUNNER_C || 'hiresync/runner-cpp:latest',
    go: process.env.RUNNER_GO || 'hiresync/runner-go:1.22',
    rust: process.env.RUNNER_RUST || 'hiresync/runner-rust:latest',
    ruby: process.env.RUNNER_RUBY || 'hiresync/runner-ruby:3.3',
    php: process.env.RUNNER_PHP || 'hiresync/runner-php:8.3',
  },
} as const;
