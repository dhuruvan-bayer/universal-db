import 'dotenv/config';

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`Universal DB gateway listening on http://localhost:${port}`);
  console.log(`  POST /crud  — JSON CRUD`);
  console.log(`  GET  /health   GET /ready`);
}
bootstrap();
