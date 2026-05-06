import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InfluxDB } from '@influxdata/influxdb-client';

@Injectable()
export class InfluxService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InfluxService.name);
  private influx: InfluxDB | null = null;

  isConfigured(): boolean {
    return Boolean(
      process.env.INFLUX_URL?.trim() && process.env.INFLUX_TOKEN?.trim(),
    );
  }

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn('INFLUX_URL / INFLUX_TOKEN not set; Influx adapter off');
      return;
    }
    const url = process.env.INFLUX_URL!.trim();
    const token = process.env.INFLUX_TOKEN!.trim();
    this.influx = new InfluxDB({ url, token });
    this.logger.log('InfluxDB client ready');
  }

  getClient(): InfluxDB {
    if (!this.influx) throw new Error('InfluxDB is not configured');
    return this.influx;
  }

  getWriteApi() {
    return this.getClient().getWriteApi(this.org(), this.bucket(), 'ms');
  }

  getQueryApi() {
    return this.getClient().getQueryApi(this.org());
  }

  url(): string {
    return process.env.INFLUX_URL!.trim();
  }

  token(): string {
    return process.env.INFLUX_TOKEN!.trim();
  }

  org(): string {
    return process.env.INFLUX_ORG?.trim() || 'universal';
  }

  bucket(): string {
    return process.env.INFLUX_BUCKET?.trim() || 'crud';
  }

  async ping(): Promise<boolean> {
    if (!this.influx) return false;
    try {
      const queryApi = this.influx.getQueryApi(this.org());
      const rows = await queryApi.collectRows('buckets() |> limit(n:1)');
      return Array.isArray(rows);
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.influx = null;
  }
}
