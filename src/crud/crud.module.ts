import { Module } from '@nestjs/common';
import { DocumentCrudAdapter } from '../adapters/document.adapter';
import { GraphCrudAdapter } from '../adapters/graph.adapter';
import { InfluxCrudAdapter } from '../adapters/influx.adapter';
import { MemoryCrudAdapter } from '../adapters/memory.adapter';
import { RedisCrudAdapter } from '../adapters/redis.adapter';
import { SearchCrudAdapter } from '../adapters/search.adapter';
import { SqlCrudAdapter } from '../adapters/sql.adapter';
import { VectorCrudAdapter } from '../adapters/vector.adapter';
import { WideColumnCrudAdapter } from '../adapters/widecolumn.adapter';
import { CassandraService } from '../backends/cassandra.service';
import { ElasticsearchService } from '../backends/elasticsearch.service';
import { InfluxService } from '../backends/influx.service';
import { MongoService } from '../backends/mongo.service';
import { Neo4jService } from '../backends/neo4j.service';
import { QdrantService } from '../backends/qdrant.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CrudController } from './crud.controller';
import { CrudRouterService } from './crud-router.service';
import { CrudService } from './crud.service';

@Module({
  controllers: [CrudController],
  providers: [
    PrismaService,
    RedisService,
    MongoService,
    CassandraService,
    Neo4jService,
    InfluxService,
    ElasticsearchService,
    QdrantService,
    MemoryCrudAdapter,
    SqlCrudAdapter,
    RedisCrudAdapter,
    DocumentCrudAdapter,
    WideColumnCrudAdapter,
    GraphCrudAdapter,
    InfluxCrudAdapter,
    SearchCrudAdapter,
    VectorCrudAdapter,
    CrudRouterService,
    CrudService,
  ],
})
export class CrudModule {}
