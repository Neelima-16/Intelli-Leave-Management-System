import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { generateAssistantReply } from './llm.js';

describe('Support inquiries & AI assistant routes', () => {
  const app = createApp();
  const inquiryIds: string[] = [];
  let facultyToken = '';

  beforeAll(async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '2159', password: 'CSE@2159' });
    facultyToken = login.body.accessToken;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (inquiryIds.length > 0) {
      await prisma.supportInquiry.deleteMany({ where: { id: { in: inquiryIds } } });
    }
    await prisma.refreshToken.deleteMany({ where: { userId: 'usr-cse-2159' } });
    await prisma.$disconnect();
  });

  it('persists public helpdesk inquiries and validates required fields', async () => {
    const bad = await request(app).post('/api/v1/support/inquiries').send({ name: 'Incomplete' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');

    const ok = await request(app).post('/api/v1/support/inquiries').send({
      name: 'Faculty Tester',
      department: 'CSE',
      email: 'tester@mictech.edu.in',
      message: 'API smoke check',
    });
    expect(ok.status).toBe(201);
    expect(typeof ok.body.id).toBe('string');
    inquiryIds.push(ok.body.id);
  });

  it('requires auth for /ai/assistant and returns DB-grounded replies', async () => {
    const unauth = await request(app).post('/api/v1/ai/assistant').send({ promptText: 'status' });
    expect(unauth.status).toBe(401);

    const statusReply = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ promptId: 'balance', promptText: 'Check my CL and SCL balance' });
    expect(statusReply.status).toBe(200);
    expect(statusReply.body.reply).toContain('Casual Leave (CL)');
    expect(statusReply.body.reply).toContain('Special Casual Leave (SCL)');

    const sopReply = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ promptId: 'sop' });
    expect(sopReply.status).toBe(200);
    expect(sopReply.body.reply).toContain('Approval SOP');
    expect(sopReply.body.provider).toBe('local');

    const colReply = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ promptId: 'colleagues', promptText: 'Show available colleagues for an uncovered class' });
    expect(colReply.status).toBe(200);
    expect(colReply.body.reply).toMatch(/Recommended colleagues|No uncovered affected class slot|No conflict-free/);

    const clearReply = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ promptText: 'Clear my schedule' });
    expect(clearReply.status).toBe(200);
    expect(clearReply.body.reply).not.toContain('Leave Balances (');
  });

  it('supports OpenAI-compatible/NIM and Gemini adapters with graceful fallback', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    // NVIDIA NIM / OpenAI-compatible
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: 'NIM reply' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const nim = await generateAssistantReply({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fallbackReply: 'fallback',
      config: { provider: 'nim', apiKey: 'test-nim-key', timeoutMs: 2000 },
    });
    expect(nim).toEqual({ reply: 'NIM reply', provider: 'nim' });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://integrate.api.nvidia.com/v1/chat/completions'
    );

    // Gemini native REST
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemini reply' }] } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const gem = await generateAssistantReply({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fallbackReply: 'fallback',
      config: { provider: 'gemini', apiKey: 'test-gem-key', timeoutMs: 2000 },
    });
    expect(gem).toEqual({ reply: 'Gemini reply', provider: 'gemini' });
    expect(String(fetchMock.mock.calls[1][0])).toContain(
      'generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
    );

    // Custom OpenAI-compatible error -> fallback to local
    fetchMock.mockResolvedValueOnce(new Response('boom', { status: 500 }));
    const fb = await generateAssistantReply({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fallbackReply: 'local-fallback',
      config: {
        provider: 'openai',
        apiKey: 'test-key',
        baseUrl: 'http://localhost:11434/v1',
        model: 'llama3',
        timeoutMs: 2000,
      },
    });
    expect(fb).toEqual({ reply: 'local-fallback', provider: 'local' });
  });

  it('blocks disallowed non-HTTPS external LLM_BASE_URL without calling fetch and falls back locally', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await generateAssistantReply({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fallbackReply: 'local-fallback',
      config: {
        provider: 'openai',
        apiKey: 'test-key',
        baseUrl: 'http://evil.example.com/v1',
        model: 'gpt-4o-mini',
        timeoutMs: 2000,
      },
    });

    expect(res).toEqual({ reply: 'local-fallback', provider: 'local' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
  });

  it('rejects promptText exceeding 2000 characters with 400 VALIDATION_FAILED', async () => {
    const res = await request(app)
      .post('/api/v1/ai/assistant')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ promptText: 'a'.repeat(2001) });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});
