import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { CrudRequestBody } from './crud.types';
import { CrudService } from './crud.service';

@Controller()
export class CrudController {
  constructor(private readonly crud: CrudService) {}

  /** Universal CRUD: same JSON contract for all entity types and storage backends. */
  @Post('crud')
  @HttpCode(HttpStatus.OK)
  execute(@Body() body: CrudRequestBody) {
    return this.crud.execute(body);
  }

  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('ready')
  ready() {
    return this.crud.readiness();
  }
}
