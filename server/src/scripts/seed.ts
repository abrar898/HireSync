import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://admin:adminpassword@localhost:27019/hiresync?authSource=admin';

// Define schemas inline for seeding
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  name: { type: String, required: true },
  role: { type: String, enum: ['candidate', 'interviewer', 'admin', 'hiring_manager', 'org_admin'], default: 'candidate' },
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  avatarUrl: String,
  timezone: { type: String, default: 'America/New_York' },
  skills: [String],
  bio: String,
  createdAt: { type: Date, default: Date.now },
  lastSeen: Date,
});

const organizationSchema = new mongoose.Schema({
  name: { type: String, required: true },
  plan: { type: String, enum: ['free', 'pro', 'enterprise'], default: 'free' },
  admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now },
});

const sessionSchema = new mongoose.Schema({
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  hostUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  guestUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  language: { type: String, required: true },
  templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question' },
  questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question' },
  difficulty: String,
  state: { type: String, enum: ['scheduled', 'live', 'paused', 'completed', 'recorded', 'cancelled'], default: 'scheduled' },
  durationMin: { type: Number, default: 45 },
  scheduledAt: Date,
  startedAt: Date,
  endedAt: Date,
  inviteToken: { type: String, required: true, unique: true },
  files: [{
    path: String,
    content: String,
    language: String,
  }],
  recordingUrl: String,
  transcriptUrl: String,
  tags: [String],
  createdAt: { type: Date, default: Date.now },
});

const questionSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  canonicalSolution: String,
  tests: [{
    stdin: String,
    expected: String,
    hidden: Boolean,
  }],
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  tags: [String],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  isPublic: { type: Boolean, default: true },
  version: { type: Number, default: 1 },
  createdAt: { type: Date, default: Date.now },
});

const User = mongoose.model('User', userSchema);
const Organization = mongoose.model('Organization', organizationSchema);
const Session = mongoose.model('Session', sessionSchema);
const Question = mongoose.model('Question', questionSchema);

async function seed() {
  console.log('🌱 Starting database seed...\n');

  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Clear existing data (optional - comment out to preserve data)
    await User.deleteMany({});
    await Organization.deleteMany({});
    await Session.deleteMany({});
    await Question.deleteMany({});
    console.log('🗑️  Cleared existing data\n');

    // Create organization
    const org = await Organization.create({
      name: 'TechCorp Inc.',
      plan: 'pro',
      admins: [],
    });
    console.log('🏢 Created organization:', org.name);

    // Hash password
    const hashedPassword = await bcrypt.hash('password123', 10);

    // Create interviewer
    const interviewer = await User.create({
      email: 'interviewer@hiresync.dev',
      password: hashedPassword,
      name: 'Sarah Chen',
      role: 'interviewer',
      orgId: org._id,
      timezone: 'America/New_York',
      skills: ['JavaScript', 'Python', 'System Design'],
      bio: 'Senior Software Engineer with 8 years of experience',
    });
    console.log('👤 Created interviewer:', interviewer.email);

    // Create candidate
    const candidate = await User.create({
      email: 'candidate@hiresync.dev',
      password: hashedPassword,
      name: 'Alex Johnson',
      role: 'candidate',
      timezone: 'America/Los_Angeles',
      skills: ['JavaScript', 'React', 'Node.js'],
      bio: 'Full-stack developer looking for new opportunities',
    });
    console.log('👤 Created candidate:', candidate.email);

    // Update org admins
    await Organization.findByIdAndUpdate(org._id, {
      $push: { admins: interviewer._id }
    });

    // Create questions
    const questions = await Question.insertMany([
      {
        title: 'Two Sum',
        description: `Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.

You may assume that each input would have exactly one solution, and you may not use the same element twice.

**Example 1:**
\`\`\`
Input: nums = [2,7,11,15], target = 9
Output: [0,1]
Explanation: Because nums[0] + nums[1] == 9, we return [0, 1].
\`\`\`

**Example 2:**
\`\`\`
Input: nums = [3,2,4], target = 6
Output: [1,2]
\`\`\``,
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
          { stdin: '[2,7,11,15], 9', expected: '[0,1]', hidden: false },
          { stdin: '[3,2,4], 6', expected: '[1,2]', hidden: false },
          { stdin: '[3,3], 6', expected: '[0,1]', hidden: true },
        ],
        difficulty: 'easy',
        tags: ['array', 'hash-table'],
        createdBy: interviewer._id,
        isPublic: true,
      },
      {
        title: 'Valid Parentheses',
        description: `Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.

An input string is valid if:
1. Open brackets must be closed by the same type of brackets.
2. Open brackets must be closed in the correct order.
3. Every close bracket has a corresponding open bracket of the same type.

**Example 1:**
\`\`\`
Input: s = "()"
Output: true
\`\`\`

**Example 2:**
\`\`\`
Input: s = "()[]{}"
Output: true
\`\`\`

**Example 3:**
\`\`\`
Input: s = "(]"
Output: false
\`\`\``,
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
          { stdin: '"()"', expected: 'true', hidden: false },
          { stdin: '"()[]{}"', expected: 'true', hidden: false },
          { stdin: '"(]"', expected: 'false', hidden: false },
        ],
        difficulty: 'easy',
        tags: ['stack', 'string'],
        createdBy: interviewer._id,
        isPublic: true,
      },
      {
        title: 'Reverse Linked List',
        description: `Given the head of a singly linked list, reverse the list, and return the reversed list.

**Example:**
\`\`\`
Input: head = [1,2,3,4,5]
Output: [5,4,3,2,1]
\`\`\``,
        difficulty: 'easy',
        tags: ['linked-list', 'recursion'],
        createdBy: interviewer._id,
        isPublic: true,
      },
    ]);
    console.log(`📝 Created ${questions.length} questions`);

    // Create interview session
    const inviteToken = nanoid(12);
    const session = await Session.create({
      orgId: org._id,
      hostUserId: interviewer._id,
      guestUserId: candidate._id,
      language: 'javascript',
      questionId: questions[0]._id,
      difficulty: 'easy',
      state: 'scheduled',
      durationMin: 45,
      scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      inviteToken,
      files: [{
        path: 'solution.js',
        content: `// Two Sum Problem
// Given an array of integers and a target, return indices of two numbers that add up to target

function twoSum(nums, target) {
  // Your solution here

}

// Test cases
console.log(twoSum([2, 7, 11, 15], 9)); // Expected: [0, 1]
console.log(twoSum([3, 2, 4], 6));      // Expected: [1, 2]
`,
        language: 'javascript',
      }],
      tags: ['interview', 'algorithms'],
    });
    console.log('📅 Created interview session');

    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('✨ SEED COMPLETED SUCCESSFULLY');
    console.log('='.repeat(60));
    console.log('\n📋 LOGIN CREDENTIALS:\n');
    console.log('┌─────────────────────────────────────────────────────────┐');
    console.log('│  INTERVIEWER                                            │');
    console.log('│  Email:    interviewer@hiresync.dev                     │');
    console.log('│  Password: password123                                  │');
    console.log('├─────────────────────────────────────────────────────────┤');
    console.log('│  CANDIDATE                                              │');
    console.log('│  Email:    candidate@hiresync.dev                       │');
    console.log('│  Password: password123                                  │');
    console.log('└─────────────────────────────────────────────────────────┘');
    console.log('\n📅 SCHEDULED INTERVIEW:');
    console.log(`   Session ID: ${session._id}`);
    console.log(`   Invite Token: ${inviteToken}`);
    console.log(`   Invite Link: http://localhost:3000/join/${inviteToken}`);
    console.log(`   Language: JavaScript`);
    console.log(`   Question: Two Sum`);
    console.log(`   Scheduled: ${session.scheduledAt?.toLocaleString()}`);
    console.log('\n');

  } catch (error) {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
  }
}

seed();
