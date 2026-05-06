import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';

@Injectable()
export class SqlCrudAdapter implements ICrudAdapter {
  private readonly logger = new Logger(SqlCrudAdapter.name);

  constructor(private readonly prisma: PrismaService) {}

  private parseAttrs(raw: string): Record<string, unknown> {
    try {
      const v = JSON.parse(raw) as unknown;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        return v as Record<string, unknown>;
      }
      return {};
    } catch {
      return {};
    }
  }

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    const attrsStr = JSON.stringify(attrs);
    try {
      await this.prisma.entity.create({
        data: { type, id: finalId, attrs: attrsStr },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new Error('CONFLICT');
      }
      this.logger.error(e);
      throw e;
    }
    return { id: finalId, type, attrs: { ...attrs } };
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const row = await this.prisma.entity.findUnique({
      where: { type_id: { type, id } },
    });
    if (!row) return null;
    return { id: row.id, type: row.type, attrs: this.parseAttrs(row.attrs) };
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    const attrsStr = JSON.stringify(attrs);
    try {
      const row = await this.prisma.entity.update({
        where: { type_id: { type, id } },
        data: { attrs: attrsStr },
      });
      return {
        id: row.id,
        type: row.type,
        attrs: this.parseAttrs(row.attrs),
      };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        return null;
      }
      throw e;
    }
  }

  async delete(type: string, id: string): Promise<boolean> {
    try {
      await this.prisma.entity.delete({
        where: { type_id: { type, id } },
      });
      return true;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        return false;
      }
      throw e;
    }
  }
}
