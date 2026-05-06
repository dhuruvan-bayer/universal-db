import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Client } from '@elastic/elasticsearch';

@Injectable()
export class ElasticsearchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ElasticsearchService.name);
  private client: Client | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.ELASTICSEARCH_URL?.trim());
  }

  isConnected(): boolean {
    return this.client !== null;
  }

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn('ELASTICSEARCH_URL not set; search adapter disabled');
      return;
    }
    const node = process.env.ELASTICSEARCH_URL!.trim();
    try {
      this.client = new Client({ node });
      await this.client.ping();
      this.logger.log('Elasticsearch connected');
    } catch (e) {
      this.logger.error('Elasticsearch connect failed', e);
      await this.client?.close().catch(() => undefined);
      this.client = null;
    }
  }

  getClient(): Client {
    if (!this.client) throw new Error('Elasticsearch is not configured');
    return this.client;
  }

  indexName(): string {
    return process.env.ELASTICSEARCH_INDEX?.trim() || 'universal_crud';
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      const r = await this.client.ping();
      return r;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.close();
    this.client = null;
  }
}
