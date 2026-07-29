import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Global Jest setup, run once before each test file (see jest.config.js →
 * setupFilesAfterEnv). Spins up an in-memory MongoDB for the whole test
 * run — real Mongoose models, no mocking — and clears all collections
 * between tests so they stay isolated from one another.
 */

let mongod: MongoMemoryServer;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
