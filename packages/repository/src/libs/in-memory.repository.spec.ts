import { ContractItem, describeRepositoryContract } from '../testing/repository.contract';
import { InMemoryRepository } from './in-memory.repository';

describeRepositoryContract('in-memory', async () => {
  let repository = new InMemoryRepository<ContractItem>(['name']);
  return {
    get repository() {
      return repository;
    },
    reset: async () => {
      repository = new InMemoryRepository<ContractItem>(['name']);
    },
    teardown: async () => undefined,
  };
});
