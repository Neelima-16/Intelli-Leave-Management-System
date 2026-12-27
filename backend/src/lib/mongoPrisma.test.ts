import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from './prisma.js';

describe('Prisma P2025 record-not-found parity', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('rejects update on missing record with code P2025', async () => {
    await expect(
      prisma.user.update({
        where: { id: 'nonexistent-p2025-check' },
        data: { name: 'x' },
      })
    ).rejects.toMatchObject({ code: 'P2025' });
  });

  it('rejects delete on missing record with code P2025', async () => {
    await expect(
      prisma.user.delete({
        where: { id: 'nonexistent-p2025-check' },
      })
    ).rejects.toMatchObject({ code: 'P2025' });
  });
});
