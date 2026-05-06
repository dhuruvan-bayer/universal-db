import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { QdrantClient } from '@qdrant/js-client-rest';

export const QDRANT_VECTOR_SIZE = 4;

@Injectable()
export class QdrantService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QdrantService.name);
  private client: QdrantClient | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.QDRANT_URL?.trim());
  }

  isConnected(): boolean {
    return this.client !== null;
  }

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn('QDRANT_URL not set; vector adapter disabled');
      return;
    }
    const url = process.env.QDRANT_URL!.trim();
    try {
      this.client = new QdrantClient({ url });
      const name = this.collectionName();
      const exists = await this.client.collectionExists(name);
      if (!exists.exists) {
        await this.client.createCollection(name, {
          vectors: {
            size: QDRANT_VECTOR_SIZE,
            distance: 'Cosine',
          },
        });
      }
      this.logger.log(`Qdrant connected (collection ${name})`);
    } catch (e) {
      this.logger.error('Qdrant connect failed', e);
      this.client = null;
    }
  }

  getClient(): QdrantClient {
    if (!this.client) throw new Error('Qdrant is not configured');
    return this.client;
  }

  collectionName(): string {
    return process.env.QDRANT_COLLECTION?.trim() || 'universal_crud';
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.getCollections();
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.client = null;
  }
}
