import Docker from 'dockerode';
import { v4 as uuidv4 } from 'uuid';
import tar from 'tar-stream';
import { Readable } from 'stream';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { ContainerPool } from './ContainerPool.js';

export interface FileSnapshot {
  path: string;
  content: string;
}

export interface ExecuteOptions {
  files: FileSnapshot[];
  language: string;
  stdin: string;
  timeoutMs: number;
}

export interface ExecuteResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTimeMs: number;
  status: 'completed' | 'timeout' | 'error';
}

interface SandboxExecutorOptions {
  containerPool: ContainerPool;
  timeoutMs: number;
  maxMemoryMb: number;
}

export class SandboxExecutor {
  private docker: Docker;
  private containerPool: ContainerPool;
  private defaultTimeoutMs: number;
  private maxMemoryMb: number;

  constructor(options: SandboxExecutorOptions) {
    this.docker = new Docker({ socketPath: config.docker.socketPath });
    this.containerPool = options.containerPool;
    this.defaultTimeoutMs = options.timeoutMs;
    this.maxMemoryMb = options.maxMemoryMb;
  }

  async execute(options: ExecuteOptions): Promise<ExecuteResult> {
    const { files, language, stdin, timeoutMs } = options;
    const startTime = Date.now();
    const containerId = `sandbox-${uuidv4().slice(0, 8)}`;

    const image = this.getRunnerImage(language);
    const command = this.getRunCommand(language, files[0]?.path || 'main.txt');

    logger.debug(`Executing ${language} code in container ${containerId}`);

    let container: Docker.Container | null = null;

    try {
      // Create container with security restrictions
      container = await this.docker.createContainer({
        name: containerId,
        Image: image,
        Cmd: ['sh', '-c', command],
        WorkingDir: '/workspace',
        NetworkDisabled: true,
        HostConfig: {
          Memory: this.maxMemoryMb * 1024 * 1024,
          MemorySwap: this.maxMemoryMb * 1024 * 1024,
          CpuPeriod: 100000,
          CpuQuota: 50000, // 50% of one CPU
          PidsLimit: 50,
          ReadonlyRootfs: false,
          SecurityOpt: ['no-new-privileges'],
          CapDrop: ['ALL'],
          Tmpfs: {
            '/workspace': 'rw,noexec,nosuid,size=64m',
          },
        },
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        OpenStdin: true,
        StdinOnce: true,
        Tty: false,
      });

      // Copy files to container
      await this.copyFilesToContainer(container, files);

      // Start container
      await container.start();

      // Attach to container for I/O
      const stream = await container.attach({
        stream: true,
        stdin: true,
        stdout: true,
        stderr: true,
      });

      // Send stdin if provided
      if (stdin) {
        stream.write(stdin);
      }
      stream.end();

      // Collect output with timeout
      const { stdout, stderr } = await this.collectOutput(
        container,
        stream,
        timeoutMs || this.defaultTimeoutMs
      );

      // Wait for container to finish
      const waitResult = await Promise.race([
        container.wait(),
        this.timeout(timeoutMs || this.defaultTimeoutMs).then(() => ({
          StatusCode: -1,
          timeout: true,
        })),
      ]);

      const executionTimeMs = Date.now() - startTime;

      if ('timeout' in waitResult && waitResult.timeout) {
        // Kill container on timeout
        try {
          await container.kill();
        } catch {
          // Container may already be stopped
        }

        return {
          stdout,
          stderr: stderr + '\nExecution timed out',
          exitCode: 124,
          executionTimeMs,
          status: 'timeout',
        };
      }

      return {
        stdout: this.sanitizeOutput(stdout),
        stderr: this.sanitizeOutput(stderr),
        exitCode: waitResult.StatusCode,
        executionTimeMs,
        status: 'completed',
      };
    } catch (error) {
      const executionTimeMs = Date.now() - startTime;
      logger.error(`Execution error for ${containerId}:`, error);

      return {
        stdout: '',
        stderr: error instanceof Error ? error.message : 'Execution failed',
        exitCode: 1,
        executionTimeMs,
        status: 'error',
      };
    } finally {
      // Cleanup container
      if (container) {
        try {
          await container.remove({ force: true });
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }

  private getRunnerImage(language: string): string {
    const runners = config.runners as Record<string, string>;
    return runners[language] || runners.javascript;
  }

  private getRunCommand(language: string, mainFile: string): string {
    const commands: Record<string, string> = {
      javascript: `node ${mainFile}`,
      typescript: `npx ts-node ${mainFile}`,
      python: `python3 ${mainFile}`,
      java: `javac ${mainFile} && java ${mainFile.replace('.java', '')}`,
      cpp: `g++ -o program ${mainFile} && ./program`,
      c: `gcc -o program ${mainFile} && ./program`,
      go: `go run ${mainFile}`,
      rust: `rustc -o program ${mainFile} && ./program`,
      ruby: `ruby ${mainFile}`,
      php: `php ${mainFile}`,
    };

    return commands[language] || commands.javascript;
  }

  private async copyFilesToContainer(
    container: Docker.Container,
    files: FileSnapshot[]
  ): Promise<void> {
    const pack = tar.pack();

    for (const file of files) {
      pack.entry({ name: file.path }, file.content);
    }

    pack.finalize();

    await container.putArchive(pack, { path: '/workspace' });
  }

  private async collectOutput(
    container: Docker.Container,
    stream: NodeJS.ReadWriteStream,
    timeoutMs: number
  ): Promise<{ stdout: string; stderr: string }> {
    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      const maxOutputSize = 1024 * 100; // 100KB max

      const timeoutId = setTimeout(() => {
        resolve({ stdout, stderr });
      }, timeoutMs);

      container.modem.demuxStream(
        stream,
        {
          write: (chunk: Buffer) => {
            if (stdout.length < maxOutputSize) {
              stdout += chunk.toString();
            }
          },
        } as NodeJS.WritableStream,
        {
          write: (chunk: Buffer) => {
            if (stderr.length < maxOutputSize) {
              stderr += chunk.toString();
            }
          },
        } as NodeJS.WritableStream
      );

      stream.on('end', () => {
        clearTimeout(timeoutId);
        resolve({ stdout, stderr });
      });

      stream.on('error', () => {
        clearTimeout(timeoutId);
        resolve({ stdout, stderr });
      });
    });
  }

  private sanitizeOutput(output: string): string {
    // Remove any potential path leakage
    return output
      .replace(/\/workspace\//g, '')
      .replace(/\/tmp\/[^\s]+/g, '[temp]')
      .replace(/\/home\/[^\s]+/g, '[home]')
      .slice(0, 50000); // Limit output size
  }

  private timeout(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
