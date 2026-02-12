import Docker from 'dockerode';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

interface PooledContainer {
  id: string;
  language: string;
  createdAt: number;
  inUse: boolean;
}

interface ContainerPoolOptions {
  maxPoolSize: number;
  languages: string[];
}

export class ContainerPool {
  private docker: Docker;
  private pool: Map<string, PooledContainer[]>;
  private maxPoolSize: number;
  private languages: string[];

  constructor(options: ContainerPoolOptions) {
    this.docker = new Docker({ socketPath: config.docker.socketPath });
    this.pool = new Map();
    this.maxPoolSize = options.maxPoolSize;
    this.languages = options.languages;

    // Initialize pool for each language
    for (const lang of this.languages) {
      this.pool.set(lang, []);
    }
  }

  async initialize(): Promise<void> {
    logger.info('Initializing container pool...');

    // Pull runner images
    for (const lang of this.languages) {
      const image = this.getRunnerImage(lang);
      try {
        logger.info(`Pulling image: ${image}`);
        await this.pullImage(image);
      } catch (error) {
        logger.warn(`Failed to pull image ${image}, will try to use local:`, error);
      }
    }

    // Pre-warm containers (optional, can be disabled in dev)
    if (config.nodeEnv === 'production') {
      await this.warmPool();
    }

    logger.info('Container pool initialized');
  }

  async warmPool(): Promise<void> {
    logger.info('Warming container pool...');

    for (const lang of this.languages) {
      const warmCount = Math.min(2, this.maxPoolSize);
      for (let i = 0; i < warmCount; i++) {
        try {
          await this.createWarmContainer(lang);
        } catch (error) {
          logger.error(`Failed to warm container for ${lang}:`, error);
        }
      }
    }
  }

  private async createWarmContainer(language: string): Promise<PooledContainer | null> {
    const image = this.getRunnerImage(language);

    try {
      const container = await this.docker.createContainer({
        Image: image,
        Cmd: ['sleep', '3600'], // Keep container alive
        WorkingDir: '/workspace',
        NetworkDisabled: true,
        HostConfig: {
          Memory: config.maxMemoryMb * 1024 * 1024,
          MemorySwap: config.maxMemoryMb * 1024 * 1024,
          CpuPeriod: 100000,
          CpuQuota: 50000,
          PidsLimit: 50,
          SecurityOpt: ['no-new-privileges'],
          CapDrop: ['ALL'],
        },
      });

      await container.start();

      const pooledContainer: PooledContainer = {
        id: container.id,
        language,
        createdAt: Date.now(),
        inUse: false,
      };

      const langPool = this.pool.get(language) || [];
      langPool.push(pooledContainer);
      this.pool.set(language, langPool);

      logger.debug(`Created warm container ${container.id} for ${language}`);

      return pooledContainer;
    } catch (error) {
      logger.error(`Failed to create warm container for ${language}:`, error);
      return null;
    }
  }

  async acquire(language: string): Promise<string | null> {
    const langPool = this.pool.get(language) || [];

    // Find available container
    const available = langPool.find((c) => !c.inUse);
    if (available) {
      available.inUse = true;
      return available.id;
    }

    // Create new container if under limit
    if (langPool.length < this.maxPoolSize) {
      const newContainer = await this.createWarmContainer(language);
      if (newContainer) {
        newContainer.inUse = true;
        return newContainer.id;
      }
    }

    return null;
  }

  release(containerId: string): void {
    for (const [, langPool] of this.pool) {
      const container = langPool.find((c) => c.id === containerId);
      if (container) {
        container.inUse = false;
        return;
      }
    }
  }

  async remove(containerId: string): Promise<void> {
    try {
      const container = this.docker.getContainer(containerId);
      await container.remove({ force: true });

      // Remove from pool
      for (const [lang, langPool] of this.pool) {
        const index = langPool.findIndex((c) => c.id === containerId);
        if (index !== -1) {
          langPool.splice(index, 1);
          this.pool.set(lang, langPool);
          return;
        }
      }
    } catch (error) {
      logger.error(`Failed to remove container ${containerId}:`, error);
    }
  }

  async cleanup(): Promise<void> {
    logger.info('Cleaning up container pool...');

    for (const [, langPool] of this.pool) {
      for (const container of langPool) {
        try {
          const dockerContainer = this.docker.getContainer(container.id);
          await dockerContainer.remove({ force: true });
        } catch {
          // Ignore cleanup errors
        }
      }
    }

    this.pool.clear();
    logger.info('Container pool cleaned up');
  }

  getStatus(): Record<string, { total: number; available: number }> {
    const status: Record<string, { total: number; available: number }> = {};

    for (const [lang, langPool] of this.pool) {
      status[lang] = {
        total: langPool.length,
        available: langPool.filter((c) => !c.inUse).length,
      };
    }

    return status;
  }

  private getRunnerImage(language: string): string {
    const runners = config.runners as Record<string, string>;
    return runners[language] || runners.javascript;
  }

  private async pullImage(image: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.docker.pull(image, (err: Error | null, stream: NodeJS.ReadableStream) => {
        if (err) {
          reject(err);
          return;
        }

        this.docker.modem.followProgress(stream, (err) => {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });
    });
  }
}
