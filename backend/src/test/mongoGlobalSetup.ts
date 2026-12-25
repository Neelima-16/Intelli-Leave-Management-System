import { MongoMemoryServer } from 'mongodb-memory-server';

export async function setup() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  process.env.NODE_ENV = 'test';
  process.env.DB_PROVIDER = 'mongodb';
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB_NAME = 'intelli_leave_test';
  process.env.JWT_ACCESS_SECRET ||= 'ci-access-secret-intelli-leave-test-key-32-chars';
  process.env.JWT_REFRESH_SECRET ||= 'ci-refresh-secret-intelli-leave-test-key-32-chars';

  const { seedDatabase } = await import('../../prisma/seed.js');
  await seedDatabase({ disconnect: true });

  return async () => {
    await mongod.stop();
  };
}
