import { EventEmitter } from 'events';
import { Redis } from 'ioredis';
import { config } from './index.js';
import { logger } from '../utils/logger.js';

/**
 * The subset of Redis commands the API uses. When REDIS_URL is not set we use
 * an in-memory implementation instead, which is fine for a single instance
 * (e.g. a free Render web service). Run more than one instance only with Redis.
 */
export interface KeyValueStore {
  hset(key: string, field: string, value: string): Promise<unknown>;
  hgetall(key: string): Promise<Record<string, string>>;
  hdel(key: string, field: string): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  rpush(key: string, value: string): Promise<unknown>;
  lpush(key: string, value: string): Promise<unknown>;
  ltrim(key: string, start: number, stop: number): Promise<unknown>;
  llen(key: string): Promise<number>;
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  keys(pattern: string): Promise<string[]>;
  get(key: string): Promise<string | null>;
  del(key: string): Promise<unknown>;
  publish(channel: string, message: string): Promise<unknown>;
  ping(): Promise<string>;
}

export interface PubSubSubscriber {
  psubscribe(pattern: string): unknown;
  on(event: 'pmessage', listener: (pattern: string, channel: string, message: string) => void): unknown;
}

const bus = new EventEmitter();
bus.setMaxListeners(50);

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp('^' + escaped.join('.*') + '$');
}

class MemoryStore implements KeyValueStore {
  private hashes = new Map<string, Map<string, string>>();
  private lists = new Map<string, string[]>();
  private strings = new Map<string, string>();
  private timers = new Map<string, NodeJS.Timeout>();

  async hset(key: string, field: string, value: string) {
    if (!this.hashes.has(key)) this.hashes.set(key, new Map());
    this.hashes.get(key)!.set(field, value);
    return 1;
  }
  async hgetall(key: string) {
    return Object.fromEntries(this.hashes.get(key) ?? []);
  }
  async hdel(key: string, field: string) {
    const removed = this.hashes.get(key)?.delete(field) ? 1 : 0;
    if (this.hashes.get(key)?.size === 0) this.hashes.delete(key);
    return removed;
  }
  async expire(key: string, seconds: number) {
    clearTimeout(this.timers.get(key));
    const timer = setTimeout(() => void this.del(key), seconds * 1000);
    timer.unref();
    this.timers.set(key, timer);
    return 1;
  }
  async rpush(key: string, value: string) {
    const list = this.lists.get(key) ?? [];
    list.push(value);
    this.lists.set(key, list);
    return list.length;
  }
  async lpush(key: string, value: string) {
    const list = this.lists.get(key) ?? [];
    list.unshift(value);
    this.lists.set(key, list);
    return list.length;
  }
  async ltrim(key: string, start: number, stop: number) {
    const list = this.lists.get(key);
    if (!list) return 'OK';
    const len = list.length;
    const from = start < 0 ? Math.max(len + start, 0) : start;
    const to = stop < 0 ? len + stop : stop;
    this.lists.set(key, list.slice(from, to + 1));
    return 'OK';
  }
  async llen(key: string) {
    return this.lists.get(key)?.length ?? 0;
  }
  async lrange(key: string, start: number, stop: number) {
    const list = this.lists.get(key) ?? [];
    const len = list.length;
    const from = start < 0 ? Math.max(len + start, 0) : start;
    const to = stop < 0 ? len + stop : stop;
    return list.slice(from, to + 1);
  }
  async keys(pattern: string) {
    const re = globToRegExp(pattern);
    const all = [...this.hashes.keys(), ...this.lists.keys(), ...this.strings.keys()];
    return [...new Set(all)].filter((k) => re.test(k));
  }
  async get(key: string) {
    return this.strings.get(key) ?? null;
  }
  async del(key: string) {
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
    const existed = [this.hashes.delete(key), this.lists.delete(key), this.strings.delete(key)].some(Boolean);
    return existed ? 1 : 0;
  }
  async publish(channel: string, message: string) {
    bus.emit('message', channel, message);
    return 1;
  }
  async ping() {
    return 'PONG';
  }
}

class MemorySubscriber implements PubSubSubscriber {
  private patterns: Array<{ source: string; re: RegExp }> = [];
  private listeners: Array<(pattern: string, channel: string, message: string) => void> = [];

  constructor() {
    bus.on('message', (channel: string, message: string) => {
      for (const { source, re } of this.patterns) {
        if (re.test(channel)) this.listeners.forEach((l) => l(source, channel, message));
      }
    });
  }
  psubscribe(pattern: string) {
    this.patterns.push({ source: pattern, re: globToRegExp(pattern) });
    return 1;
  }
  on(_event: 'pmessage', listener: (pattern: string, channel: string, message: string) => void) {
    this.listeners.push(listener);
    return this;
  }
}

let client: KeyValueStore | null = null;
let subscriber: PubSubSubscriber | null = null;
let redisClient: Redis | null = null;
let redisSubscriber: Redis | null = null;

export const usingRedis = (): boolean => !!config.redisUrl;

export async function connectRedis(): Promise<KeyValueStore> {
  if (!config.redisUrl) {
    client = new MemoryStore();
    logger.warn('REDIS_URL not set: using the in-memory store (single instance only)');
    return client;
  }

  redisClient = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  redisClient.on('error', (error) => logger.error('Redis connection error:', error));
  await redisClient.connect();
  client = redisClient as unknown as KeyValueStore;
  logger.info('Connected to Redis');
  return client;
}

export function getRedisClient(): KeyValueStore {
  if (!client) {
    throw new Error('Store not initialized. Call connectRedis() first.');
  }
  return client;
}

export async function getRedisSubscriber(): Promise<PubSubSubscriber> {
  if (!subscriber) {
    if (config.redisUrl) {
      redisSubscriber = new Redis(config.redisUrl);
      subscriber = redisSubscriber as unknown as PubSubSubscriber;
    } else {
      subscriber = new MemorySubscriber();
    }
  }
  return subscriber;
}

export async function disconnectRedis(): Promise<void> {
  await redisClient?.quit();
  await redisSubscriber?.quit();
  redisClient = null;
  redisSubscriber = null;
  client = null;
  subscriber = null;
}
