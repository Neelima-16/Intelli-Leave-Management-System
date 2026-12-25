import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from './prisma.js';

describe('Seed parity', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('matches canonical frontend dataset counts and protects primary accounts', async () => {
    const [users, dir, tt, apps, coverReqs, coverAssigns, history, notifs] =
      await Promise.all([
        prisma.user.count(),
        prisma.facultyDirectory.count(),
        prisma.timetableEntry.count(),
        prisma.leaveApplication.count(),
        prisma.coverRequest.count(),
        prisma.coverAssignment.count(),
        prisma.approvalHistory.count(),
        prisma.notification.count(),
      ]);

    expect(users).toBe(36);
    expect(dir).toBe(38);
    expect(tt).toBe(402);
    expect(apps).toBe(5);
    expect(coverReqs).toBe(5);
    expect(coverAssigns).toBe(3);
    expect(history).toBe(8);
    expect(notifs).toBe(6);

    const protectedAccounts = await prisma.user.findMany({
      where: { isProtectedPrimary: true },
      select: { employeeId: true },
    });
    expect(protectedAccounts.map((a) => a.employeeId).sort()).toEqual([
      '1382',
      'MIC-PRI-001',
    ]);

    const [slots, seededReqs, seededAssigns] = await Promise.all([
      prisma.affectedSlot.findMany({ select: { id: true } }),
      prisma.coverRequest.findMany({ select: { classSlotId: true } }),
      prisma.coverAssignment.findMany({ select: { classSlotId: true } }),
    ]);
    const slotIds = new Set(slots.map((s) => s.id));
    for (const reqRow of seededReqs) {
      expect(slotIds.has(reqRow.classSlotId)).toBe(true);
    }
    for (const assignRow of seededAssigns) {
      expect(slotIds.has(assignRow.classSlotId)).toBe(true);
    }
  });
});
