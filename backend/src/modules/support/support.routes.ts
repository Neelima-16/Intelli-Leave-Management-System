import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { aiRateLimiter, supportRateLimiter } from '../../middleware/rateLimit.js';
import { getSubstituteRecommendations } from '../covers/cover.service.js';
import {
  calculateFacultyClSummary,
  calculateFacultySclSummary,
} from '../leaves/leave.helpers.js';
import { generateAssistantReply } from './llm.js';

export const supportRouter = Router();
export const aiRouter = Router();

const inquirySchema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  department: z.string().trim().min(1, 'Department is required.'),
  email: z.string().trim().email('Valid email is required.'),
  message: z.string().trim().min(1, 'Message is required.').max(2000, 'Message is too long.'),
});

const assistantSchema = z.object({
  promptId: z.string().trim().optional(),
  promptText: z.string().trim().max(2000, 'Prompt is too long.').optional(),
  context: z
    .object({
      facultyId: z.string().optional(),
      department: z.string().optional(),
    })
    .optional(),
});

// POST /api/v1/support/inquiries (public)
supportRouter.post('/inquiries', supportRateLimiter, async (req, res, next) => {
  try {
    const body = inquirySchema.parse(req.body);
    const created = await prisma.supportInquiry.create({ data: body });
    res.status(201).json({
      id: created.id,
      message: 'Inquiry recorded successfully.',
      createdAt: created.createdAt.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/ai/assistant (authenticated, deterministic DB-grounded replies)
aiRouter.post('/assistant', requireAuth, aiRateLimiter, async (req: AuthenticatedRequest, res, next) => {
  try {
    const caller = req.user!;
    const body = assistantSchema.parse(req.body ?? {});
    const promptKey = `${body.promptId || ''} ${body.promptText || ''}`.toLowerCase();

    const leaveApplications = await prisma.leaveApplication.findMany({
      where: { facultyId: caller.employeeId },
      include: { affectedSlots: true, coverAssignments: true },
      orderBy: { createdAt: 'desc' },
    });

    const cl = calculateFacultyClSummary({ facultyId: caller.employeeId, leaveApplications });
    const scl = calculateFacultySclSummary({ facultyId: caller.employeeId, leaveApplications });

    const latest = leaveApplications[0];
    const latestText = latest
      ? `Latest application: ${latest.id} (${latest.leaveType}, ${latest.leaveDate}) — Status: ${latest.approvalStatus}.`
      : 'You currently have no leave applications on record.';

    let fallbackReply: string;
    let extraContext = '';
    if (promptKey.includes('sop') || promptKey.includes('pipeline') || promptKey.includes('workflow') || promptKey.includes('process')) {
      fallbackReply =
        'Approval SOP: (1) Create a leave draft (6d CL / 8d SCL per semester). (2) Arrange 100% same-department conflict-free class cover for all affected slots. (3) Submit to HOD (Teaching HOD self-leaves bypass directly to Principal as Awaiting Independent Review). (4) Principal issues final sanction.';
    } else if (promptKey.includes('colleague')) {
      const targetApp =
        leaveApplications.find(
          (a) => a.approvalStatus === 'Draft' || a.approvalStatus === 'Returned for Modification'
        ) || leaveApplications[0];
      const coveredSlotIds = new Set(targetApp?.coverAssignments.map((c) => c.classSlotId) || []);
      const slot =
        targetApp?.affectedSlots.find((s) => !coveredSlotIds.has(s.id)) ||
        targetApp?.affectedSlots[0];

      if (!targetApp || !slot) {
        fallbackReply =
          'No uncovered affected class slot found. Create a leave draft on a working day with scheduled classes to see colleague recommendations.';
      } else {
        const recs = await getSubstituteRecommendations({
          requesterId: caller.employeeId,
          department: targetApp.department,
          leaveDate: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          subject: slot.subject,
          section: slot.className,
          semester: slot.semester ?? undefined,
        });
        fallbackReply =
          recs.length > 0
            ? `Recommended colleagues for ${targetApp.id} (${slot.date}) — ${slot.className} ${slot.subject} (${slot.startTime}–${slot.endTime}):\n${recs
                .slice(0, 6)
                .map((r) => `• [${r.priorityLabel}] ${r.name} (${r.employeeId})`)
                .join('\n')}`
            : `No conflict-free same-department colleagues available for ${slot.className} (${slot.startTime}–${slot.endTime}) on ${slot.date}.`;
        extraContext = fallbackReply;
      }
    } else if (promptKey.includes('draft') || promptKey.includes('letter')) {
      fallbackReply = `Subject: Leave Application — ${caller.name} (${caller.employeeId})\n\nRespected Sir/Madam,\nI kindly request leave for the specified dates. Class cover arrangements are coordinated with same-department colleagues. Kindly grant approval.\n\nRegards,\n${caller.name}\n${caller.department || 'MIC College of Technology'}`;
    } else if (promptKey.includes('balance') || /\b(cl|scl)\b/.test(promptKey)) {
      fallbackReply = `Leave Balances (${cl.semesterId}): Casual Leave (CL) — ${cl.usedDays}/${cl.entitlementDays} used, ${cl.remainingDays} remaining (${cl.pendingDays} pending). Special Casual Leave (SCL) — ${scl.usedDays}/${scl.entitlementDays} used, ${scl.remainingDays} remaining (${scl.pendingDays} pending).`;
    } else {
      fallbackReply = `Hello ${caller.name}. ${latestText} Remaining balances: ${cl.remainingDays}/${cl.entitlementDays} CL, ${scl.remainingDays}/${scl.entitlementDays} SCL.`;
    }

    const systemPrompt = [
      'You are the Intelli Leave Management System institutional assistant.',
      `Caller: ${caller.name} (${caller.employeeId}), Role: ${caller.role}, Dept: ${caller.department || 'Institution'}.`,
      `Balances (${cl.semesterId}): CL ${cl.usedDays}/${cl.entitlementDays} used (${cl.remainingDays} remaining, ${cl.pendingDays} pending); SCL ${scl.usedDays}/${scl.entitlementDays} used (${scl.remainingDays} remaining, ${scl.pendingDays} pending).`,
      latestText,
      extraContext,
      'Be concise, factual, and grounded strictly in the provided institutional data.',
    ].filter(Boolean).join('\n');

    const userPrompt = body.promptText?.trim() || body.promptId?.trim() || 'Summarize my leave status.';
    const result = await generateAssistantReply({ systemPrompt, userPrompt, fallbackReply });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
