'use strict';

/**
 * Idempotent seed script for local evaluation & viva demo.
 * Populates SQLite registry (automatic on connect), 1 admin, 3 demo students, and 6 sample items.
 * Usage: npm run seed
 */

const config = require('../config/env');
const logger = require('../config/logger');
const { connectMongo, disconnectMongo } = require('./mongo');
const { connectSqlite, disconnectSqlite } = require('./sqlite');
const { User, Item } = require('../models');
const { ROLES, ACCOUNT_STATUS, ITEM_STATUS } = require('../constants');

async function seed() {
  await connectSqlite();
  await connectMongo();

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@campus.edu').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@Admin123';
  const studentPassword = process.env.SEED_DEMO_PASSWORD || 'ChangeMe@Student123';

  if (config.isProduction && !process.env.SEED_ADMIN_PASSWORD) {
    throw new Error('Refusing to seed production database without SEED_ADMIN_PASSWORD.');
  }

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      fullName: process.env.SEED_ADMIN_NAME || 'ShareCycle Administrator',
      email: adminEmail,
      passwordHash: await User.hashPassword(adminPassword),
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUS.ACTIVE,
      institutionCode: 'DEMO_ENG',
      departmentCode: 'AIML',
      studentRollNumber: 'ADMIN001',
      isInstitutionVerified: true,
    });
    logger.info('Created seed admin account', { email: admin.email });
  }

  const demoStudents = [
    {
      fullName: 'Ananya Sharma',
      email: 'ananya.aiml@campus.edu',
      institutionCode: 'DEMO_ENG',
      departmentCode: 'AIML',
      studentRollNumber: 'AIML2024001',
      yearOfStudy: 3,
    },
    {
      fullName: 'Rohan Verma',
      email: 'rohan.aiml@campus.edu',
      institutionCode: 'DEMO_ENG',
      departmentCode: 'AIML',
      studentRollNumber: 'AIML2024002',
      yearOfStudy: 2,
    },
    {
      fullName: 'Meera Nair',
      email: 'meera.cse@campus.edu',
      institutionCode: 'DEMO_ENG',
      departmentCode: 'CSE',
      studentRollNumber: 'CSE2024010',
      yearOfStudy: 4,
    },
  ];

  const createdStudents = [];
  for (const data of demoStudents) {
    let student = await User.findOne({ email: data.email });
    if (!student) {
      student = await User.create({
        ...data,
        passwordHash: await User.hashPassword(studentPassword),
        role: ROLES.STUDENT,
        accountStatus: ACCOUNT_STATUS.ACTIVE,
        isInstitutionVerified: true,
      });
      logger.info('Created demo student', { email: student.email });
    }
    createdStudents.push(student);
  }

  const existingItemCount = await Item.countDocuments({ deletedAt: null });
  if (existingItemCount === 0 && createdStudents.length >= 3) {
    await Item.insertMany([
      {
        owner: createdStudents[0]._id,
        title: 'Casio FX-991EX Scientific Calculator',
        description: 'Fully functional non-programmable scientific calculator suitable for exams and labs.',
        category: 'Academic Equipment',
        condition: 'LIKE_NEW',
        pickupLocation: 'AIML Block, 2nd Floor Lounge',
        tags: ['calculator', 'exam', 'casio'],
        maxBorrowDays: 10,
        institutionCode: 'DEMO_ENG',
        status: ITEM_STATUS.AVAILABLE,
        isAvailable: true,
      },
      {
        owner: createdStudents[0]._id,
        title: 'Hands-On Machine Learning (3rd Edition)',
        description: 'Clean copy with minimal pencil notes covering Scikit-Learn, Keras, and TensorFlow.',
        category: 'Books',
        condition: 'GOOD',
        pickupLocation: 'Central Library Entrance',
        tags: ['ml', 'aiml', 'textbook'],
        maxBorrowDays: 21,
        institutionCode: 'DEMO_ENG',
        status: ITEM_STATUS.AVAILABLE,
        isAvailable: true,
      },
      {
        owner: createdStudents[1]._id,
        title: 'Arduino Uno R3 Starter Kit',
        description: 'Includes breadboard, jumper wires, ultrasonic sensor, servo motor, and LEDs.',
        category: 'Electronics',
        condition: 'GOOD',
        pickupLocation: 'Innovation Lab Reception',
        tags: ['arduino', 'iot', 'electronics'],
        maxBorrowDays: 14,
        institutionCode: 'DEMO_ENG',
        status: ITEM_STATUS.AVAILABLE,
        isAvailable: true,
      },
      {
        owner: createdStudents[2]._id,
        title: 'Aluminum Camera & Phone Tripod (60-inch)',
        description: 'Lightweight extendable tripod with phone clamp and carrying pouch for demo videos.',
        category: 'Accessories',
        condition: 'LIKE_NEW',
        pickupLocation: 'CSE Seminar Hall Lobby',
        tags: ['tripod', 'camera', 'video'],
        maxBorrowDays: 7,
        institutionCode: 'DEMO_ENG',
        status: ITEM_STATUS.AVAILABLE,
        isAvailable: true,
      },
      {
        owner: createdStudents[2]._id,
        title: 'Yonex Badminton Racket Pair',
        description: 'Two graphite rackets in great condition with cover for evening campus matches.',
        category: 'Sports Equipment',
        condition: 'GOOD',
        pickupLocation: 'Sports Complex Gate 1',
        tags: ['badminton', 'sports', 'racket'],
        maxBorrowDays: 5,
        institutionCode: 'DEMO_ENG',
        status: ITEM_STATUS.AVAILABLE,
        isAvailable: true,
      },
      {
        owner: createdStudents[1]._id,
        title: 'Digital Vernier Caliper & Drafting Kit',
        description: 'Stainless steel digital caliper with spare battery plus precision compass and squares.',
        category: 'Academic Equipment',
        condition: 'NEW',
        pickupLocation: 'Mechanical Workshop Corridor',
        tags: ['lab', 'drafting', 'caliper'],
        maxBorrowDays: 14,
        institutionCode: 'DEMO_ENG',
        status: ITEM_STATUS.AVAILABLE,
        isAvailable: true,
      },
    ]);
    logger.info('Inserted 6 sample ShareCycle items.');
  }

  logger.info('Seed completed successfully.');
}

seed()
  .catch((err) => {
    logger.error('Seed script failed', { error: err });
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([disconnectMongo(), disconnectSqlite()]);
  });
