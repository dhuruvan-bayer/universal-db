import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Client } from 'cassandra-driver';

const CONNECT_ATTEMPTS = Number(process.env.CASSANDRA_CONNECT_ATTEMPTS || 18);
const CONNECT_RETRY_MS = Number(process.env.CASSANDRA_CONNECT_RETRY_MS || 4000);

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

@Injectable()
export class CassandraService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CassandraService.name);
  private client: Client | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.CASSANDRA_CONTACT_POINTS?.trim());
  }

  isConnected(): boolean {
    return this.client !== null;
  }

  private buildClient(): Client {
    const points = process.env.CASSANDRA_CONTACT_POINTS!.split(',').map((s) =>
      s.trim(),
    );
    const localDataCenter =
      process.env.CASSANDRA_LOCAL_DC?.trim() || 'datacenter1';
    return new Client({
      contactPoints: points,
      localDataCenter,
      protocolOptions: {
        port: Number(process.env.CASSANDRA_PORT || 9042),
      },
      credentials:
        process.env.CASSANDRA_USER && process.env.CASSANDRA_PASSWORD
          ? {
              username: process.env.CASSANDRA_USER,
              password: process.env.CASSANDRA_PASSWORD,
            }
          : undefined,
    });
  }

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn('CASSANDRA_* not set; wide-column adapter disabled');
      return;
    }
    const keyspace = process.env.CASSANDRA_KEYSPACE?.trim() || 'universal';

    for (let attempt = 1; attempt <= CONNECT_ATTEMPTS; attempt++) {
      let client: Client | null = null;
      try {
        client = this.buildClient();
        await client.connect();

        await client.execute(`
      CREATE KEYSPACE IF NOT EXISTS ${keyspace}
      WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1};
    `);

        await client.execute(`
      CREATE TABLE IF NOT EXISTS ${keyspace}.entities (
        entity_type text,
        id text,
        attrs text,
        PRIMARY KEY (entity_type, id)
      );
    `);

        this.client = client;
        this.logger.log(
          `Cassandra connected (keyspace ${keyspace}, attempt ${attempt})`,
        );
        return;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(
          `Cassandra not ready yet (attempt ${attempt}/${CONNECT_ATTEMPTS}): ${msg}`,
        );
        if (client) {
          await client.shutdown().catch(() => undefined);
        }
        if (attempt < CONNECT_ATTEMPTS) {
          await sleep(CONNECT_RETRY_MS);
        }
      }
    }

    this.logger.error(
      'Cassandra connect/schema failed after all retries; wide-column routes disabled until restart',
    );
    this.client = null;
  }

  getClient(): Client {
    if (!this.client) throw new Error('Cassandra is not connected');
    return this.client;
  }

  keyspace(): string {
    return process.env.CASSANDRA_KEYSPACE?.trim() || 'universal';
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.execute('SELECT release_version FROM system.local');
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.shutdown();
    this.client = null;
  }
}
