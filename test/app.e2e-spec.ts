import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

describe('Universal CRUD gateway (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.enableShutdownHooks();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /health', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
      });
  });

  it('POST /crud Sandbox memory create + get + delete', async () => {
    const create = await request(app.getHttpServer()).post('/crud').send({
      op: 'create',
      type: 'Sandbox',
      attrs: { note: 'e2e' },
    });
    expect(create.status).toBe(200);
    expect(create.body.ok).toBe(true);
    const id = create.body.result.id as string;
    expect(id).toBeDefined();

    const get = await request(app.getHttpServer()).post('/crud').send({
      op: 'get',
      type: 'Sandbox',
      id,
    });
    expect(get.status).toBe(200);
    expect(get.body.ok).toBe(true);
    expect(get.body.result.attrs.note).toBe('e2e');

    const del = await request(app.getHttpServer()).post('/crud').send({
      op: 'delete',
      type: 'Sandbox',
      id,
    });
    expect(del.status).toBe(200);
    expect(del.body.ok).toBe(true);
    expect(del.body.result.deleted).toBe(true);
  });
});
