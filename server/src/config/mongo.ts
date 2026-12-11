import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/** Without a database name in the URI, the driver silently writes to `test`. */
const hasDatabaseName = /^mongodb(\+srv)?:\/\/[^/]+\/[^?]+/.test(env.MONGODB_URI);

export async function connectMongo(): Promise<void> {
  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error({ err }, 'MongoDB connection error');
  });

  await mongoose.connect(env.MONGODB_URI, {
    ...(hasDatabaseName ? {} : { dbName: 'lensbot' }),
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
  });
}

export async function disconnectMongo(): Promise<void> {
  await mongoose.disconnect();
}

export function isMongoHealthy(): boolean {
  return mongoose.connection.readyState === 1;
}
