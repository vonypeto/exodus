import { MongoMemoryServer } from 'mongodb-memory-server';
import { createConnection } from 'mongoose';
import { ContractItem, describeRepositoryContract } from '@exodus/repository/testing';
import { MongooseRepository } from './mongoose.repository';

/** Runs the shared repository contract against a real (in-memory) mongod. */
describeRepositoryContract('MongoDB', async () => {
  const server = await MongoMemoryServer.create();
  const connection = await createConnection(server.getUri('contract')).asPromise();
  const repository = new MongooseRepository<ContractItem>({
    connection,
    name: 'ContractItem',
    objectIdFields: ['owner'],
    fields: {
      owner: { type: Buffer, required: true },
      name: { type: String, required: true },
      score: { type: Number, required: true },
      createdAt: { type: Date, required: true },
      archivedAt: Date,
    },
    indexes: [[{ name: 1 }, { unique: true }]],
  });
  await repository.ensureIndexes();

  return {
    repository,
    reset: async () => {
      await connection.collection('contractitems').deleteMany({});
    },
    teardown: async () => {
      await connection.close();
      await server.stop();
    },
  };
});
