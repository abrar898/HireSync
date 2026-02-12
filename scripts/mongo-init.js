// MongoDB initialization script
// This runs when the MongoDB container first starts

// Switch to the hiresync database
db = db.getSiblingDB('hiresync');

// Create collections with validation
db.createCollection('users', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['email', 'name', 'role', 'createdAt'],
      properties: {
        email: {
          bsonType: 'string',
          pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$',
        },
        name: { bsonType: 'string', minLength: 1, maxLength: 100 },
        role: {
          enum: ['candidate', 'interviewer', 'admin', 'hiring_manager', 'org_admin'],
        },
      },
    },
  },
});

db.createCollection('organizations');
db.createCollection('sessions');
db.createCollection('questions');
db.createCollection('runjobs');
db.createCollection('scores');
db.createCollection('auditlogs');
db.createCollection('webhooks');

// Create indexes
db.users.createIndex({ email: 1 }, { unique: true });
db.users.createIndex({ orgId: 1 });
db.users.createIndex({ role: 1 });

db.sessions.createIndex({ hostUserId: 1 });
db.sessions.createIndex({ guestUserId: 1 });
db.sessions.createIndex({ state: 1 });
db.sessions.createIndex({ inviteToken: 1 }, { unique: true });
db.sessions.createIndex({ orgId: 1, createdAt: -1 });

db.questions.createIndex({ tags: 1 });
db.questions.createIndex({ difficulty: 1 });
db.questions.createIndex({ createdBy: 1 });
db.questions.createIndex({ isPublic: 1 });

db.runjobs.createIndex({ sessionId: 1 });
db.runjobs.createIndex({ status: 1 });
db.runjobs.createIndex({ createdAt: -1 });

db.scores.createIndex({ sessionId: 1 });
db.scores.createIndex({ scorerId: 1 });

db.auditlogs.createIndex({ orgId: 1, timestamp: -1 });
db.auditlogs.createIndex({ actorId: 1 });
db.auditlogs.createIndex({ action: 1 });

db.webhooks.createIndex({ orgId: 1 });
db.webhooks.createIndex({ status: 1 });

// Create demo users (for development)
const demoOrg = db.organizations.insertOne({
  name: 'Demo Organization',
  plan: 'pro',
  admins: [],
  createdAt: new Date(),
});

const demoInterviewer = db.users.insertOne({
  email: 'interviewer@example.com',
  password: '$2a$10$kIxHfFMz1x0hqgQHj8hNxeWHw8P4Y9YxT2UKFy8wYWdFhE7C6kFAq', // "password123"
  name: 'Demo Interviewer',
  role: 'interviewer',
  orgId: demoOrg.insertedId,
  timezone: 'America/New_York',
  createdAt: new Date(),
});

const demoCandidate = db.users.insertOne({
  email: 'candidate@example.com',
  password: '$2a$10$kIxHfFMz1x0hqgQHj8hNxeWHw8P4Y9YxT2UKFy8wYWdFhE7C6kFAq', // "password123"
  name: 'Demo Candidate',
  role: 'candidate',
  timezone: 'America/Los_Angeles',
  createdAt: new Date(),
});

// Update org with admin
db.organizations.updateOne(
  { _id: demoOrg.insertedId },
  { $push: { admins: demoInterviewer.insertedId } }
);

// Create sample questions
db.questions.insertMany([
  {
    title: 'Two Sum',
    description:
      'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.\n\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.\n\nYou can return the answer in any order.',
    canonicalSolution: `function twoSum(nums, target) {
  const map = new Map();
  for (let i = 0; i < nums.length; i++) {
    const complement = target - nums[i];
    if (map.has(complement)) {
      return [map.get(complement), i];
    }
    map.set(nums[i], i);
  }
  return [];
}`,
    tests: [
      { stdin: '[2,7,11,15], 9', expected: '[0,1]' },
      { stdin: '[3,2,4], 6', expected: '[1,2]' },
      { stdin: '[3,3], 6', expected: '[0,1]' },
    ],
    difficulty: 'easy',
    tags: ['array', 'hashmap'],
    createdBy: demoInterviewer.insertedId,
    isPublic: true,
    version: 1,
    createdAt: new Date(),
  },
  {
    title: 'Valid Parentheses',
    description:
      "Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.\n\nAn input string is valid if:\n1. Open brackets must be closed by the same type of brackets.\n2. Open brackets must be closed in the correct order.\n3. Every close bracket has a corresponding open bracket of the same type.",
    canonicalSolution: `function isValid(s) {
  const stack = [];
  const pairs = { ')': '(', '}': '{', ']': '[' };

  for (const char of s) {
    if (char in pairs) {
      if (stack.pop() !== pairs[char]) return false;
    } else {
      stack.push(char);
    }
  }

  return stack.length === 0;
}`,
    tests: [
      { stdin: '"()"', expected: 'true' },
      { stdin: '"()[]{}"', expected: 'true' },
      { stdin: '"(]"', expected: 'false' },
    ],
    difficulty: 'easy',
    tags: ['stack', 'string'],
    createdBy: demoInterviewer.insertedId,
    isPublic: true,
    version: 1,
    createdAt: new Date(),
  },
  {
    title: 'Merge Two Sorted Lists',
    description:
      'You are given the heads of two sorted linked lists list1 and list2.\n\nMerge the two lists into one sorted list. The list should be made by splicing together the nodes of the first two lists.\n\nReturn the head of the merged linked list.',
    difficulty: 'easy',
    tags: ['linked-list', 'recursion'],
    createdBy: demoInterviewer.insertedId,
    isPublic: true,
    version: 1,
    createdAt: new Date(),
  },
]);

print('MongoDB initialized with demo data');
