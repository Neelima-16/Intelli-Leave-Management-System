import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';
import { createMongoPrismaClient } from './mongoPrisma.js';

export const prisma: PrismaClient =
  env.DB_PROVIDER === 'mongodb'
    ? createMongoPrismaClient(env.MONGODB_URI, env.MONGODB_DB_NAME)
    : new PrismaClient({
        adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
      });
