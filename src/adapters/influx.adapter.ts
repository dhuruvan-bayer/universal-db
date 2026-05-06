import { Injectable, Logger } from '@nestjs/common';
import { Point } from '@influxdata/influxdb-client';
import { randomUUID } from 'node:crypto';
import { InfluxService } from '../backends/influx.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';
import {
  deserializeAttrs,
  serializeAttrs,
  toEntity,
} from './json-entity';

function fluxStr(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

@Injectable()
export class InfluxCrudAdapter implements ICrudAdapter {
  private readonly logger = new Logger(InfluxCrudAdapter.name);

  constructor(private readonly influx: InfluxService) {}

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    if (await this.get(type, finalId)) {
      throw new Error('CONFLICT');
    }
    const writeApi = this.influx.getWriteApi();
    const p = new Point('crud_entity')
      .tag('etype', type)
      .tag('eid', finalId)
      .stringField('payload', serializeAttrs(attrs));
    writeApi.writePoint(p);
    await writeApi.flush();
    await writeApi.close();
    return toEntity(type, finalId, attrs);
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const bucket = this.influx.bucket();
    const flux = `
from(bucket: "${fluxStr(bucket)}")
  |> range(start: -100y)
  |> filter(fn: (r) => r._measurement == "crud_entity" and r.etype == "${fluxStr(type)}" and r.eid == "${fluxStr(id)}" and r._field == "payload")
  |> last()
`;
    const queryApi = this.influx.getQueryApi();
    const rows = await queryApi.collectRows(flux);
    const row = rows[0] as { _value?: string } | undefined;
    if (!row || row._value == null) return null;
    return toEntity(type, id, deserializeAttrs(row._value));
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    if (!(await this.get(type, id))) return null;
    const writeApi = this.influx.getWriteApi();
    const p = new Point('crud_entity')
      .tag('etype', type)
      .tag('eid', id)
      .stringField('payload', serializeAttrs(attrs));
    writeApi.writePoint(p);
    await writeApi.flush();
    await writeApi.close();
    return toEntity(type, id, attrs);
  }

  async delete(type: string, id: string): Promise<boolean> {
    if (!(await this.get(type, id))) return false;
    const base = this.influx.url().replace(/\/$/, '');
    const orgQ = encodeURIComponent(this.influx.org());
    const bucketQ = encodeURIComponent(this.influx.bucket());
    const predicate = `_measurement="crud_entity" and etype=="${fluxStr(type)}" and eid=="${fluxStr(id)}"`;
    try {
      const res = await fetch(
        `${base}/api/v2/delete?org=${orgQ}&bucket=${bucketQ}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Token ${this.influx.token()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            start: '1970-01-01T00:00:00Z',
            stop: new Date(2200, 0, 1).toISOString(),
            predicate,
          }),
        },
      );
      if (!res.ok) {
        this.logger.warn(`Influx delete HTTP ${res.status}`);
        return false;
      }
    } catch (e) {
      this.logger.warn('Influx delete', e);
      return false;
    }
    return true;
  }
}
