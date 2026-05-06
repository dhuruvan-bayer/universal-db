import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import neo4j, { type Driver } from 'neo4j-driver';

@Injectable()
export class Neo4jService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Neo4jService.name);
  private driver: Driver | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.NEO4J_URI?.trim());
  }

  isConnected(): boolean {
    return this.driver !== null;
  }

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn('NEO4J_URI not set; graph adapter disabled');
      return;
    }
    const uri = process.env.NEO4J_URI!.trim();
    const user = process.env.NEO4J_USER?.trim() || 'neo4j';
    const password = process.env.NEO4J_PASSWORD?.trim() || 'password';
    try {
      this.driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
      await this.driver.verifyConnectivity();
      const session = this.driver.session({
        database: process.env.NEO4J_DATABASE?.trim() || 'neo4j',
      });
      try {
        await session.run(
          `CREATE CONSTRAINT crud_entity_unique IF NOT EXISTS
         FOR (n:CrudEntity) REQUIRE (n.entityType, n.entityId) IS UNIQUE`,
        );
      } catch {
        // Older Neo4j: ignore if syntax differs — application still enforces CRUD
      } finally {
        await session.close();
      }
      this.logger.log('Neo4j connected');
    } catch (e) {
      this.logger.error('Neo4j connect failed', e);
      try {
        await this.driver?.close();
      } catch {
        /* ignore */
      }
      this.driver = null;
    }
  }

  getDriver(): Driver {
    if (!this.driver) throw new Error('Neo4j is not configured');
    return this.driver;
  }

  database(): string {
    return process.env.NEO4J_DATABASE?.trim() || 'neo4j';
  }

  async ping(): Promise<boolean> {
    if (!this.driver) return false;
    try {
      await this.driver.verifyConnectivity();
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.driver?.close();
    this.driver = null;
  }
}
