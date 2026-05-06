import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { MongoClient } from 'mongodb';

@Injectable()
export class MongoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MongoService.name);
  private client: MongoClient | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.MONGODB_URI?.trim());
  }

  /** False if URI was set but connect failed at startup. */
  isConnected(): boolean {
    return this.client !== null;
  }

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn('MONGODB_URI not set; document adapter disabled');
      return;
    }
    const uri = process.env.MONGODB_URI!.trim();
    try {
      this.client = new MongoClient(uri);
      await this.client.connect();
      const db = this.getDb();
      await db.collection('mongo_entities').createIndex(
        { type: 1, id: 1 },
        { unique: true, name: 'entity_type_id' },
      );
      this.logger.log('MongoDB connected');
    } catch (e) {
      this.logger.error('MongoDB connect failed; Article routes will error until Mongo is up', e);
      await this.client?.close().catch(() => undefined);
      this.client = null;
    }
  }

  getDb() {
    if (!this.client) {
      throw new Error('MongoDB is not connected');
    }
    const name = process.env.MONGODB_DATABASE?.trim() || 'universal_db';
    return this.client.db(name);
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.db('admin').command({ ping: 1 });
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.close();
    this.client = null;
  }
}
