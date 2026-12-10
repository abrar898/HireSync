/**
 * Idempotent demo data: safe to run on every boot (the server does when SEED_DEMO
 * is not "false"). It never deletes anything; it creates what is missing and
 * resets the shared demo interview so visitors always find it open.
 *
 *   npm run seed            # standalone, uses MONGODB_URI
 */
import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { Question } from '../models/Question.js';
import { Session } from '../models/Session.js';
import { logger } from '../utils/logger.js';

export const DEMO_PASSWORD = 'password123';
export const DEMO_INVITE_TOKEN = 'demo-two-sum-room';

const DEMO_USERS = [
  {
    email: 'interviewer@hiresync.dev',
    name: 'Sarah Chen',
    role: 'interviewer' as const,
    bio: 'Staff engineer. Runs the backend interview loop.',
    skills: ['JavaScript', 'Python', 'System Design'],
  },
  {
    email: 'candidate@hiresync.dev',
    name: 'Alex Johnson',
    role: 'candidate' as const,
    bio: 'Full-stack developer looking for a new team.',
    skills: ['TypeScript', 'React', 'Node.js'],
  },
];

type Starter = { javascript: string; typescript: string; python: string };

const QUESTIONS: Array<{
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  category: string;
  timeEstimateMinutes: number;
  description: string;
  starterCode: Starter;
  tests: Array<{ stdin: string; expectedStdout: string; hidden?: boolean }>;
}> = [
  {
    title: 'Two Sum',
    difficulty: 'easy',
    tags: ['array', 'hash-map'],
    category: 'algorithms',
    timeEstimateMinutes: 20,
    description:
      'Given an array of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`.\n\nEach input has exactly one solution, and you may not use the same element twice.\n\nExample: `nums = [2, 7, 11, 15], target = 9` returns `[0, 1]`.',
    starterCode: {
      javascript: "function twoSum(nums, target) {\n  // your code here\n}\n\nconsole.log(twoSum([2, 7, 11, 15], 9)); // [0, 1]\nconsole.log(twoSum([3, 2, 4], 6));      // [1, 2]\n",
      typescript: "function twoSum(nums: number[], target: number): number[] {\n  // your code here\n  return [];\n}\n\nconsole.log(twoSum([2, 7, 11, 15], 9)); // [0, 1]\nconsole.log(twoSum([3, 2, 4], 6));      // [1, 2]\n",
      python: "def two_sum(nums, target):\n    # your code here\n    pass\n\nprint(two_sum([2, 7, 11, 15], 9))  # [0, 1]\nprint(two_sum([3, 2, 4], 6))       # [1, 2]\n",
    },
    tests: [
      { stdin: '[2,7,11,15]\n9', expectedStdout: '[0,1]' },
      { stdin: '[3,2,4]\n6', expectedStdout: '[1,2]' },
      { stdin: '[3,3]\n6', expectedStdout: '[0,1]', hidden: true },
    ],
  },
  {
    title: 'Valid Parentheses',
    difficulty: 'easy',
    tags: ['stack', 'string'],
    category: 'algorithms',
    timeEstimateMinutes: 15,
    description:
      'Given a string containing only `()[]{}`, decide whether it is valid: every opening bracket is closed by the same type, in the correct order.\n\nExamples: `"()[]{}"` is valid, `"(]"` is not.',
    starterCode: {
      javascript: "function isValid(s) {\n  // your code here\n}\n\nconsole.log(isValid('()[]{}')); // true\nconsole.log(isValid('(]'));     // false\n",
      typescript: "function isValid(s: string): boolean {\n  // your code here\n  return false;\n}\n\nconsole.log(isValid('()[]{}')); // true\nconsole.log(isValid('(]'));     // false\n",
      python: "def is_valid(s):\n    # your code here\n    pass\n\nprint(is_valid('()[]{}'))  # True\nprint(is_valid('(]'))      # False\n",
    },
    tests: [
      { stdin: '()', expectedStdout: 'true' },
      { stdin: '([)]', expectedStdout: 'false' },
    ],
  },
  {
    title: 'Merge Intervals',
    difficulty: 'medium',
    tags: ['array', 'sorting'],
    category: 'algorithms',
    timeEstimateMinutes: 30,
    description:
      'Given a list of intervals `[start, end]`, merge all overlapping intervals and return the result sorted by start.\n\nExample: `[[1,3],[2,6],[8,10],[15,18]]` becomes `[[1,6],[8,10],[15,18]]`.',
    starterCode: {
      javascript: "function merge(intervals) {\n  // your code here\n}\n\nconsole.log(JSON.stringify(merge([[1,3],[2,6],[8,10],[15,18]])));\n",
      typescript: "function merge(intervals: number[][]): number[][] {\n  // your code here\n  return [];\n}\n\nconsole.log(JSON.stringify(merge([[1,3],[2,6],[8,10],[15,18]])));\n",
      python: "def merge(intervals):\n    # your code here\n    pass\n\nprint(merge([[1,3],[2,6],[8,10],[15,18]]))\n",
    },
    tests: [{ stdin: '[[1,3],[2,6],[8,10],[15,18]]', expectedStdout: '[[1,6],[8,10],[15,18]]' }],
  },
  {
    title: 'LRU Cache',
    difficulty: 'medium',
    tags: ['design', 'hash-map', 'linked-list'],
    category: 'data-structures',
    timeEstimateMinutes: 40,
    description:
      'Design a cache with a fixed `capacity` that supports `get(key)` and `put(key, value)` in O(1). When the cache is full, `put` evicts the least recently used key.\n\n`get` returns `-1` for a missing key.',
    starterCode: {
      javascript: "class LRUCache {\n  constructor(capacity) {\n    // your code here\n  }\n  get(key) {}\n  put(key, value) {}\n}\n\nconst cache = new LRUCache(2);\ncache.put(1, 1); cache.put(2, 2);\nconsole.log(cache.get(1)); // 1\ncache.put(3, 3);\nconsole.log(cache.get(2)); // -1\n",
      typescript: "class LRUCache {\n  constructor(private capacity: number) {}\n  get(key: number): number { return -1; }\n  put(key: number, value: number): void {}\n}\n\nconst cache = new LRUCache(2);\ncache.put(1, 1); cache.put(2, 2);\nconsole.log(cache.get(1)); // 1\ncache.put(3, 3);\nconsole.log(cache.get(2)); // -1\n",
      python: "class LRUCache:\n    def __init__(self, capacity):\n        pass\n\n    def get(self, key):\n        return -1\n\n    def put(self, key, value):\n        pass\n\ncache = LRUCache(2)\ncache.put(1, 1); cache.put(2, 2)\nprint(cache.get(1))  # 1\ncache.put(3, 3)\nprint(cache.get(2))  # -1\n",
    },
    tests: [{ stdin: '', expectedStdout: '1\n-1' }],
  },
  {
    title: 'Number of Islands',
    difficulty: 'medium',
    tags: ['graph', 'bfs', 'dfs'],
    category: 'algorithms',
    timeEstimateMinutes: 30,
    description:
      'Given a grid of `"1"` (land) and `"0"` (water), count the islands. An island is land connected horizontally or vertically.',
    starterCode: {
      javascript: "function numIslands(grid) {\n  // your code here\n}\n\nconsole.log(numIslands([\n  ['1','1','0','0'],\n  ['1','1','0','0'],\n  ['0','0','1','0'],\n  ['0','0','0','1'],\n])); // 3\n",
      typescript: "function numIslands(grid: string[][]): number {\n  // your code here\n  return 0;\n}\n\nconsole.log(numIslands([\n  ['1','1','0','0'],\n  ['1','1','0','0'],\n  ['0','0','1','0'],\n  ['0','0','0','1'],\n])); // 3\n",
      python: "def num_islands(grid):\n    # your code here\n    pass\n\nprint(num_islands([\n    ['1','1','0','0'],\n    ['1','1','0','0'],\n    ['0','0','1','0'],\n    ['0','0','0','1'],\n]))  # 3\n",
    },
    tests: [{ stdin: '', expectedStdout: '3' }],
  },
  {
    title: 'Rate Limiter',
    difficulty: 'hard',
    tags: ['design', 'sliding-window'],
    category: 'system-design',
    timeEstimateMinutes: 45,
    description:
      'Implement `allow(userId, timestampMs)` for a limiter that permits at most `N` requests per user in any rolling `windowMs`. Discuss memory use and how you would distribute it across servers.',
    starterCode: {
      javascript: "function createLimiter(limit, windowMs) {\n  return function allow(userId, now) {\n    // your code here\n  };\n}\n\nconst allow = createLimiter(2, 1000);\nconsole.log(allow('a', 0), allow('a', 100), allow('a', 200), allow('a', 1100));\n// true true false true\n",
      typescript: "function createLimiter(limit: number, windowMs: number) {\n  return function allow(userId: string, now: number): boolean {\n    // your code here\n    return true;\n  };\n}\n\nconst allow = createLimiter(2, 1000);\nconsole.log(allow('a', 0), allow('a', 100), allow('a', 200), allow('a', 1100));\n// true true false true\n",
      python: "def create_limiter(limit, window_ms):\n    def allow(user_id, now):\n        # your code here\n        return True\n    return allow\n\nallow = create_limiter(2, 1000)\nprint(allow('a', 0), allow('a', 100), allow('a', 200), allow('a', 1100))\n# True True False True\n",
    },
    tests: [{ stdin: '', expectedStdout: 'true true false true' }],
  },
];

async function upsertUser(data: (typeof DEMO_USERS)[number], orgId?: mongoose.Types.ObjectId) {
  let user = await User.findOne({ email: data.email }).select('+password');
  if (!user) {
    user = new User({ ...data, password: DEMO_PASSWORD, orgId, emailVerified: true });
    await user.save();
  } else if (!(await user.comparePassword(DEMO_PASSWORD))) {
    // Keep the published demo credentials working even if someone changed them.
    user.password = DEMO_PASSWORD;
    await user.save();
  }
  return user;
}

export async function seedDemo(): Promise<void> {
  let org = await Organization.findOne({ slug: 'northwind-labs' });
  if (!org) {
    org = await Organization.create({ name: 'Northwind Labs', slug: 'northwind-labs' });
  }

  const [interviewer, candidate] = [
    await upsertUser(DEMO_USERS[0], org._id),
    await upsertUser(DEMO_USERS[1]),
  ];

  const questionIds: mongoose.Types.ObjectId[] = [];
  for (const q of QUESTIONS) {
    const existing = await Question.findOne({ title: q.title, isPublic: true });
    if (existing) {
      questionIds.push(existing._id);
      continue;
    }
    const created = await Question.create({ ...q, createdBy: interviewer._id, isPublic: true });
    questionIds.push(created._id);
  }

  // The shared demo room: Sarah hosts, Alex is the candidate. Reset it on every boot.
  const twoSum = QUESTIONS[0];
  const room = await Session.findOne({ inviteToken: DEMO_INVITE_TOKEN });
  const roomFields = {
    hostUserId: interviewer._id,
    guestUserId: candidate._id,
    orgId: org._id,
    title: 'Two Sum warm-up (demo room)',
    language: 'javascript',
    durationMinutes: 45,
    difficulty: 'easy' as const,
    questionId: questionIds[0],
    tags: ['demo'],
  };
  if (!room) {
    await Session.create({
      ...roomFields,
      inviteToken: DEMO_INVITE_TOKEN,
      state: 'waiting',
      inviteExpiresAt: new Date('2099-01-01'),
      files: [{ path: 'main.js', language: 'javascript', content: twoSum.starterCode.javascript }],
    });
  } else if (['completed', 'cancelled'].includes(room.state)) {
    room.set({ ...roomFields, state: 'waiting', startedAt: undefined, endedAt: undefined, inviteExpiresAt: new Date('2099-01-01') });
    room.files = [{ path: 'main.js', language: 'javascript', content: twoSum.starterCode.javascript }] as typeof room.files;
    await room.save();
  }

  // A little history so the dashboard isn't empty.
  const history = await Session.countDocuments({ hostUserId: interviewer._id, state: 'completed' });
  if (history === 0) {
    const day = 24 * 60 * 60 * 1000;
    await Session.create([
      {
        hostUserId: interviewer._id,
        guestUserId: candidate._id,
        orgId: org._id,
        title: 'Merge Intervals (python)',
        language: 'python',
        durationMinutes: 45,
        difficulty: 'medium',
        questionId: questionIds[2],
        state: 'completed',
        startedAt: new Date(Date.now() - 3 * day),
        endedAt: new Date(Date.now() - 3 * day + 41 * 60 * 1000),
        files: [{ path: 'main.py', language: 'python', content: QUESTIONS[2].starterCode.python }],
      },
      {
        hostUserId: interviewer._id,
        orgId: org._id,
        title: 'LRU Cache design',
        language: 'typescript',
        durationMinutes: 60,
        difficulty: 'medium',
        questionId: questionIds[3],
        state: 'scheduled',
        scheduledAt: new Date(Date.now() + 2 * day),
        files: [{ path: 'main.ts', language: 'typescript', content: QUESTIONS[3].starterCode.typescript }],
      },
    ]);
  }

  logger.info(`Demo data ready (password "${DEMO_PASSWORD}")`);
}

// Standalone: `npm run seed`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { config } = await import('../config/index.js');
  await mongoose.connect(config.mongodbUri);
  try {
    await seedDemo();
  } finally {
    await mongoose.disconnect();
  }
}
