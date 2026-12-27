import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import {
  ClientSession,
  Collection,
  Db,
  Document,
  MongoBulkWriteError,
  MongoClient,
  Sort,
} from 'mongodb';

type OrderDir = 'asc' | 'desc';
type OrderSpec = Record<string, OrderDir>;

interface RelationMeta {
  model: ModelName;
  foreignKey: string;
}

interface ModelMeta {
  collection: string;
  defaults: () => Record<string, unknown>;
  hasUpdatedAt: boolean;
  relations?: Record<string, RelationMeta>;
  cascadeChildren?: { model: ModelName; foreignKey: string }[];
}

type ModelName =
  | 'user'
  | 'refreshToken'
  | 'otpSession'
  | 'resetToken'
  | 'facultyDirectory'
  | 'timetableEntry'
  | 'leaveApplication'
  | 'affectedSlot'
  | 'coverRequest'
  | 'coverAssignment'
  | 'approvalHistory'
  | 'notification'
  | 'supportInquiry';

const MODELS: Record<ModelName, ModelMeta> = {
  user: {
    collection: 'users',
    hasUpdatedAt: true,
    cascadeChildren: [
      { model: 'refreshToken', foreignKey: 'userId' },
      { model: 'otpSession', foreignKey: 'userId' },
      { model: 'resetToken', foreignKey: 'userId' },
    ],
    defaults: () => ({
      isTeachingHod: false,
      department: null,
      isProtectedPrimary: false,
      accountStatus: 'Active',
      deletedAt: null,
    }),
  },
  refreshToken: {
    collection: 'refresh_tokens',
    hasUpdatedAt: false,
    defaults: () => ({ id: crypto.randomUUID(), revokedAt: null }),
  },
  otpSession: {
    collection: 'otp_sessions',
    hasUpdatedAt: false,
    defaults: () => ({ id: crypto.randomUUID(), attempts: 0, consumedAt: null }),
  },
  resetToken: {
    collection: 'reset_tokens',
    hasUpdatedAt: false,
    defaults: () => ({ id: crypto.randomUUID(), consumedAt: null }),
  },
  facultyDirectory: {
    collection: 'faculty_directory',
    hasUpdatedAt: true,
    defaults: () => ({
      authAccountId: null,
      employeeId: null,
      email: null,
      role: 'Faculty',
      isTeachingHod: false,
      accountStatus: 'Active',
      employmentStatus: 'Active',
      hasMissingEmployeeId: false,
      deletedAt: null,
    }),
  },
  timetableEntry: {
    collection: 'timetables',
    hasUpdatedAt: true,
    defaults: () => ({ period: null, room: null, yearOfStudy: null, semester: null }),
  },
  leaveApplication: {
    collection: 'leave_applications',
    hasUpdatedAt: true,
    relations: {
      affectedSlots: { model: 'affectedSlot', foreignKey: 'leaveApplicationId' },
      coverRequests: { model: 'coverRequest', foreignKey: 'leaveApplicationId' },
      coverAssignments: { model: 'coverAssignment', foreignKey: 'leaveApplicationId' },
      approvalHistory: { model: 'approvalHistory', foreignKey: 'leaveApplicationId' },
    },
    cascadeChildren: [
      { model: 'affectedSlot', foreignKey: 'leaveApplicationId' },
      { model: 'coverRequest', foreignKey: 'leaveApplicationId' },
      { model: 'coverAssignment', foreignKey: 'leaveApplicationId' },
      { model: 'approvalHistory', foreignKey: 'leaveApplicationId' },
    ],
    defaults: () => ({
      leaveEndDate: null,
      durationDays: 1,
      semesterLabel: null,
      timetableSemester: null,
      supportingDocName: null,
      supportingDocPath: null,
      salaryDeductionAcknowledged: false,
      clEntitlementSnapshot: null,
      sclEntitlementSnapshot: null,
      approvalStage: null,
      requiresIndependentReview: false,
      hodDecision: null,
      hodRemarks: '',
      hodActionBy: null,
      hodActionAt: null,
      principalDecision: null,
      principalRemarks: '',
      principalActionBy: null,
      principalActionAt: null,
    }),
  },
  affectedSlot: {
    collection: 'affected_slots',
    hasUpdatedAt: false,
    defaults: () => ({ timetableEntryId: null, period: null, room: null, yearOfStudy: null, semester: null }),
  },
  coverRequest: {
    collection: 'cover_requests',
    hasUpdatedAt: false,
    defaults: () => ({ period: null, status: 'Pending', respondedAt: null }),
  },
  coverAssignment: {
    collection: 'cover_assignments',
    hasUpdatedAt: false,
    defaults: () => ({ period: null, assignedAt: new Date() }),
  },
  approvalHistory: {
    collection: 'approval_history',
    hasUpdatedAt: false,
    defaults: () => ({ remarks: '', timestamp: new Date() }),
  },
  notification: {
    collection: 'notifications',
    hasUpdatedAt: false,
    defaults: () => ({ read: false, timestamp: new Date() }),
  },
  supportInquiry: {
    collection: 'support_inquiries',
    hasUpdatedAt: false,
    defaults: () => ({ id: crypto.randomUUID() }),
  },
};

const TIMESTAMP_FIELD: Partial<Record<ModelName, string>> = {
  user: 'createdAt',
  refreshToken: 'createdAt',
  otpSession: 'createdAt',
  resetToken: 'createdAt',
  facultyDirectory: 'createdAt',
  timetableEntry: 'createdAt',
  leaveApplication: 'createdAt',
  coverRequest: 'createdAt',
  supportInquiry: 'createdAt',
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function fieldConditionToMongo(val: unknown): unknown {
  if (!isPlainObject(val)) return val;
  const ops: Document = {};
  const flags = val.mode === 'insensitive' ? 'i' : '';

  if ('equals' in val) {
    if (flags && typeof val.equals === 'string') {
      ops.$regex = new RegExp(`^${escapeRegex(val.equals)}$`, 'i');
    } else {
      ops.$eq = val.equals;
    }
  }
  if ('in' in val) ops.$in = val.in;
  if ('notIn' in val) ops.$nin = val.notIn;
  if ('not' in val) {
    if (isPlainObject(val.not)) {
      ops.$not = fieldConditionToMongo(val.not);
    } else {
      ops.$ne = val.not;
    }
  }
  if ('gt' in val) ops.$gt = val.gt;
  if ('gte' in val) ops.$gte = val.gte;
  if ('lt' in val) ops.$lt = val.lt;
  if ('lte' in val) ops.$lte = val.lte;
  if ('contains' in val) ops.$regex = new RegExp(escapeRegex(String(val.contains)), flags);
  if ('startsWith' in val) ops.$regex = new RegExp(`^${escapeRegex(String(val.startsWith))}`, flags);
  if ('endsWith' in val) ops.$regex = new RegExp(`${escapeRegex(String(val.endsWith))}$`, flags);

  return Object.keys(ops).length > 0 ? ops : val;
}

function toMongoFilter(where?: Record<string, unknown>): Document {
  if (!where) return {};
  const andParts: Document[] = [];

  for (const [key, raw] of Object.entries(where)) {
    if (raw === undefined) continue;
    if (key === 'AND' && Array.isArray(raw)) {
      const sub = raw.map((item) => toMongoFilter(item as Record<string, unknown>));
      if (sub.length > 0) andParts.push({ $and: sub });
      continue;
    }
    if (key === 'OR' && Array.isArray(raw)) {
      const sub = raw.map((item) => toMongoFilter(item as Record<string, unknown>));
      if (sub.length > 0) andParts.push({ $or: sub });
      continue;
    }
    if (key === 'NOT') {
      const list = Array.isArray(raw) ? raw : [raw];
      const sub = list.map((item) => toMongoFilter(item as Record<string, unknown>));
      if (sub.length > 0) andParts.push({ $nor: sub });
      continue;
    }
    andParts.push({ [key]: fieldConditionToMongo(raw) });
  }

  if (andParts.length === 0) return {};
  return andParts.length === 1 ? andParts[0] : { $and: andParts };
}

function toMongoSort(orderBy?: OrderSpec | OrderSpec[]): Sort | undefined {
  if (!orderBy) return undefined;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  const sort: Record<string, 1 | -1> = {};
  for (const spec of specs) {
    for (const [field, dir] of Object.entries(spec)) {
      sort[field] = dir === 'desc' ? -1 : 1;
    }
  }
  return Object.keys(sort).length > 0 ? sort : undefined;
}

function notFoundError(message: string): Error {
  return Object.assign(new Error(message), { code: 'P2025' });
}

function stripMongoId(doc: Document | null): Record<string, unknown> | null {
  if (!doc) return null;
  const { _id: _ignored, ...rest } = doc;
  return rest;
}

export function applySelect(
  doc: Record<string, unknown>,
  select?: Record<string, unknown>
): Record<string, unknown> {
  if (!select) return doc;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(select)) {
    if (isPlainObject(v) && isPlainObject(v.select)) {
      const relVal = doc[k];
      const nestedSel = v.select as Record<string, unknown>;
      out[k] = Array.isArray(relVal)
        ? relVal.map((item) => applySelect(item as Record<string, unknown>, nestedSel))
        : isPlainObject(relVal)
          ? applySelect(relVal, nestedSel)
          : null;
    } else if (v) {
      out[k] = doc[k] ?? null;
    }
  }
  return out;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('users').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { employeeId: 1 }, unique: true },
      { key: { email: 1 }, unique: true },
    ]),
    db.collection('refresh_tokens').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { tokenHash: 1 }, unique: true },
      { key: { userId: 1 } },
    ]),
    db.collection('otp_sessions').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { sessionToken: 1 }, unique: true },
      { key: { userId: 1 } },
    ]),
    db.collection('reset_tokens').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { tokenHash: 1 }, unique: true },
      { key: { userId: 1 } },
    ]),
    db.collection('faculty_directory').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { department: 1 } },
      { key: { employeeId: 1 } },
    ]),
    db.collection('timetables').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { department: 1, day: 1, semester: 1 } },
      { key: { employeeId: 1, day: 1 } },
    ]),
    db.collection('leave_applications').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { facultyId: 1, semesterId: 1 } },
      { key: { department: 1, approvalStatus: 1 } },
    ]),
    db.collection('affected_slots').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { leaveApplicationId: 1 } },
    ]),
    db.collection('cover_requests').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { substituteId: 1, status: 1 } },
      { key: { leaveApplicationId: 1 } },
    ]),
    db.collection('cover_assignments').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { leaveApplicationId: 1, classSlotId: 1 }, unique: true },
      { key: { substituteId: 1, leaveDate: 1 } },
      { key: { leaveApplicationId: 1 } },
    ]),
    db.collection('approval_history').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { leaveApplicationId: 1 } },
    ]),
    db.collection('notifications').createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { recipientId: 1, read: 1 } },
    ]),
    db.collection('support_inquiries').createIndex({ id: 1 }, { unique: true }),
  ]);
}

/** Creates a MongoDB-backed client exposing the Prisma delegate surface used by this backend. */
export function createMongoPrismaClient(uri: string, dbName: string): PrismaClient {
  let client: MongoClient | null = null;
  let dbPromise: Promise<Db> | null = null;
  const txStorage = new AsyncLocalStorage<ClientSession | undefined>();
  let transactionsSupported = false;

  function activeSessionOpt(): { session?: ClientSession } {
    const session = txStorage.getStore();
    return session ? { session } : {};
  }

  function isStandaloneTransactionError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { code?: number; message?: string };
    return (
      e.code === 20 ||
      Boolean(
        e.message &&
          /replica set|mongos|Transaction numbers are only allowed/i.test(e.message)
      )
    );
  }

  async function getDb(): Promise<Db> {
    if (!dbPromise) {
      dbPromise = (async () => {
        client = new MongoClient(uri);
        await client.connect();
        const db = client.db(dbName);
        await ensureIndexes(db);
        try {
          const hello = await db.admin().command({ hello: 1 });
          transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
        } catch {
          transactionsSupported = false;
        }
        return db;
      })().catch((err) => {
        client = null;
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  }

  async function col(model: ModelName): Promise<Collection<Document>> {
    const db = await getDb();
    return db.collection(MODELS[model].collection);
  }

  function prepareCreateDoc(
    model: ModelName,
    raw: Record<string, unknown>,
    now: Date
  ): { doc: Record<string, unknown>; nested: [RelationMeta, Record<string, unknown>[]][] } {
    const meta = MODELS[model];
    const doc: Record<string, unknown> = { ...meta.defaults() };
    const tsKey = TIMESTAMP_FIELD[model];
    if (tsKey) doc[tsKey] = now;
    if (meta.hasUpdatedAt) doc.updatedAt = now;

    const nested: [RelationMeta, Record<string, unknown>[]][] = [];
    for (const [k, v] of Object.entries(raw)) {
      if (v === undefined) continue;
      const rel = meta.relations?.[k];
      if (rel && isPlainObject(v) && 'create' in v && v.create !== undefined) {
        const items = Array.isArray(v.create) ? v.create : [v.create];
        nested.push([rel, items as Record<string, unknown>[]]);
      } else {
        doc[k] = v;
      }
    }
    return { doc, nested };
  }

  async function insertNested(
    parentId: string,
    nested: [RelationMeta, Record<string, unknown>[]][],
    now: Date
  ): Promise<void> {
    for (const [rel, items] of nested) {
      if (items.length === 0) continue;
      const c = await col(rel.model);
      const childDocs = items.map((item) => {
        const { doc } = prepareCreateDoc(rel.model, { ...item, [rel.foreignKey]: parentId }, now);
        return doc;
      });
      await c.insertMany(childDocs, activeSessionOpt());
    }
  }

  async function hydrateRows(
    model: ModelName,
    docs: Record<string, unknown>[],
    include?: Record<string, unknown>,
    select?: Record<string, unknown>
  ): Promise<Record<string, unknown>[]> {
    const meta = MODELS[model];
    if (docs.length === 0) return [];

    const relationSpecs: Record<string, unknown> = { ...(include ?? {}) };
    if (select && meta.relations) {
      for (const [k, v] of Object.entries(select)) {
        if (meta.relations[k] && v) relationSpecs[k] = v;
      }
    }

    if (Object.keys(relationSpecs).length > 0 && meta.relations) {
      const parentIds = docs.map((d) => String(d.id));
      for (const [relKey, incVal] of Object.entries(relationSpecs)) {
        if (!incVal) continue;
        const rel = meta.relations[relKey];
        if (!rel) continue;

        const c = await col(rel.model);
        let cursor = c.find({ [rel.foreignKey]: { $in: parentIds } }, activeSessionOpt());
        if (isPlainObject(incVal) && incVal.orderBy) {
          const sort = toMongoSort(incVal.orderBy as OrderSpec | OrderSpec[]);
          if (sort) cursor = cursor.sort(sort);
        }
        const children = (await cursor.toArray()).map((row) => stripMongoId(row)!);
        const grouped = new Map<string, Record<string, unknown>[]>();
        for (const child of children) {
          const key = String(child[rel.foreignKey]);
          const bucket = grouped.get(key) ?? [];
          bucket.push(child);
          grouped.set(key, bucket);
        }
        for (const doc of docs) {
          doc[relKey] = grouped.get(String(doc.id)) ?? [];
        }
      }
    }

    return select ? docs.map((d) => applySelect(d, select)) : docs;
  }

  async function cascadeDeleteByIds(model: ModelName, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const children = MODELS[model].cascadeChildren;
    if (!children) return;
    for (const child of children) {
      const c = await col(child.model);
      await c.deleteMany({ [child.foreignKey]: { $in: ids } }, activeSessionOpt());
    }
  }

  function makeDelegate(model: ModelName) {
    const meta = MODELS[model];

    const findMany = async (args: Record<string, unknown> = {}) => {
      const c = await col(model);
      let cursor = c.find(
        toMongoFilter(args.where as Record<string, unknown> | undefined),
        activeSessionOpt()
      );
      const sort = toMongoSort(args.orderBy as OrderSpec | OrderSpec[] | undefined);
      if (sort) cursor = cursor.sort(sort);
      if (typeof args.skip === 'number') cursor = cursor.skip(args.skip);
      if (typeof args.take === 'number') cursor = cursor.limit(args.take);
      const rows = (await cursor.toArray()).map((d) => stripMongoId(d)!);
      return hydrateRows(
        model,
        rows,
        args.include as Record<string, unknown> | undefined,
        args.select as Record<string, unknown> | undefined
      );
    };

    const findFirst = async (args: Record<string, unknown> = {}) => {
      const rows = await findMany({ ...args, take: 1 });
      return rows[0] ?? null;
    };

    const findUnique = async (args: Record<string, unknown>) => {
      const c = await col(model);
      const raw = await c.findOne(
        toMongoFilter(args.where as Record<string, unknown>),
        activeSessionOpt()
      );
      const doc = stripMongoId(raw);
      if (!doc) return null;
      const [hydrated] = await hydrateRows(
        model,
        [doc],
        args.include as Record<string, unknown> | undefined,
        args.select as Record<string, unknown> | undefined
      );
      return hydrated ?? null;
    };

    const create = async (args: Record<string, unknown>) => {
      const c = await col(model);
      const now = new Date();
      const { doc, nested } = prepareCreateDoc(model, args.data as Record<string, unknown>, now);
      await c.insertOne(doc, activeSessionOpt());
      if (nested.length > 0 && doc.id != null) {
        await insertNested(String(doc.id), nested, now);
      }
      const [hydrated] = await hydrateRows(
        model,
        [{ ...doc }],
        args.include as Record<string, unknown> | undefined,
        args.select as Record<string, unknown> | undefined
      );
      return hydrated;
    };

    const createMany = async (args: Record<string, unknown>) => {
      const list = (args.data as Record<string, unknown>[] | undefined) ?? [];
      if (list.length === 0) return { count: 0 };
      const c = await col(model);
      const now = new Date();
      const docs = list.map((item) => prepareCreateDoc(model, item, now).doc);
      if (!args.skipDuplicates) {
        const res = await c.insertMany(docs, activeSessionOpt());
        return { count: res.insertedCount };
      }
      try {
        const res = await c.insertMany(docs, { ordered: false, ...activeSessionOpt() });
        return { count: res.insertedCount };
      } catch (err) {
        if (err instanceof MongoBulkWriteError) {
          const writeErrors = Array.isArray(err.writeErrors) ? err.writeErrors : [err.writeErrors];
          if (writeErrors.every((e) => e.code === 11000)) {
            return { count: err.result.insertedCount };
          }
        }
        throw err;
      }
    };

    const applyUpdateField = (
      k: string,
      v: unknown,
      setPayload: Record<string, unknown>,
      incPayload: Record<string, number>
    ) => {
      if (isPlainObject(v) && typeof v.increment === 'number') {
        incPayload[k] = v.increment;
      } else if (isPlainObject(v) && typeof v.decrement === 'number') {
        incPayload[k] = -v.decrement;
      } else {
        setPayload[k] = v;
      }
    };

    const buildUpdateDoc = (
      setPayload: Record<string, unknown>,
      incPayload: Record<string, number>
    ): Document | null => {
      const updateDoc: Document = {};
      if (Object.keys(setPayload).length > 0) updateDoc.$set = setPayload;
      if (Object.keys(incPayload).length > 0) updateDoc.$inc = incPayload;
      return Object.keys(updateDoc).length > 0 ? updateDoc : null;
    };

    const update = async (args: Record<string, unknown>) => {
      const c = await col(model);
      const filter = toMongoFilter(args.where as Record<string, unknown>);
      const now = new Date();
      const setPayload: Record<string, unknown> = {};
      const incPayload: Record<string, number> = {};
      const nested: [RelationMeta, Record<string, unknown>[]][] = [];

      for (const [k, v] of Object.entries((args.data as Record<string, unknown>) ?? {})) {
        if (v === undefined) continue;
        const rel = meta.relations?.[k];
        if (rel && isPlainObject(v) && 'create' in v && v.create !== undefined) {
          const items = Array.isArray(v.create) ? v.create : [v.create];
          nested.push([rel, items as Record<string, unknown>[]]);
        } else {
          applyUpdateField(k, v, setPayload, incPayload);
        }
      }
      if (meta.hasUpdatedAt) setPayload.updatedAt = now;
      const updateDoc = buildUpdateDoc(setPayload, incPayload);

      const updatedRaw = updateDoc
        ? await c.findOneAndUpdate(
            filter,
            updateDoc,
            { returnDocument: 'after', ...activeSessionOpt() }
          )
        : await c.findOne(filter, activeSessionOpt());
      const doc = stripMongoId(updatedRaw);
      if (!doc) {
        throw notFoundError(`MongoPrisma ${model}.update: record not found.`);
      }
      if (nested.length > 0 && doc.id != null) {
        await insertNested(String(doc.id), nested, now);
      }
      const [hydrated] = await hydrateRows(
        model,
        [doc],
        args.include as Record<string, unknown> | undefined,
        args.select as Record<string, unknown> | undefined
      );
      return hydrated;
    };

    const updateMany = async (args: Record<string, unknown>) => {
      const c = await col(model);
      const setPayload: Record<string, unknown> = {};
      const incPayload: Record<string, number> = {};
      for (const [k, v] of Object.entries((args.data as Record<string, unknown>) ?? {})) {
        if (v !== undefined) applyUpdateField(k, v, setPayload, incPayload);
      }
      if (meta.hasUpdatedAt) setPayload.updatedAt = new Date();
      const updateDoc = buildUpdateDoc(setPayload, incPayload);
      if (!updateDoc) return { count: 0 };
      const res = await c.updateMany(
        toMongoFilter(args.where as Record<string, unknown> | undefined),
        updateDoc,
        activeSessionOpt()
      );
      return { count: res.modifiedCount };
    };

    const upsert = async (args: Record<string, unknown>) => {
      const existing = await findUnique({
        where: args.where,
        include: args.include,
        select: args.select,
      });
      if (existing) {
        const upd = (args.update as Record<string, unknown> | undefined) ?? {};
        if (Object.keys(upd).length === 0) return existing;
        return update({
          where: args.where,
          data: upd,
          include: args.include,
          select: args.select,
        });
      }
      return create({
        data: args.create,
        include: args.include,
        select: args.select,
      });
    };

    const del = async (args: Record<string, unknown>) => {
      const c = await col(model);
      const deleted = stripMongoId(
        await c.findOneAndDelete(
          toMongoFilter(args.where as Record<string, unknown>),
          activeSessionOpt()
        )
      );
      if (!deleted) {
        throw notFoundError(`MongoPrisma ${model}.delete: record not found.`);
      }
      if (deleted.id != null) {
        await cascadeDeleteByIds(model, [String(deleted.id)]);
      }
      return args.select ? applySelect(deleted, args.select as Record<string, unknown>) : deleted;
    };

    const deleteMany = async (args: Record<string, unknown> = {}) => {
      const c = await col(model);
      const filter = toMongoFilter(args.where as Record<string, unknown> | undefined);
      if (meta.cascadeChildren && meta.cascadeChildren.length > 0) {
        const matching = await c
          .find(filter, { projection: { id: 1 }, ...activeSessionOpt() })
          .toArray();
        const ids = matching.map((m) => String(m.id)).filter(Boolean);
        await cascadeDeleteByIds(model, ids);
      }
      const res = await c.deleteMany(filter, activeSessionOpt());
      return { count: res.deletedCount };
    };

    const count = async (args: Record<string, unknown> = {}) => {
      const c = await col(model);
      return c.countDocuments(
        toMongoFilter(args.where as Record<string, unknown> | undefined),
        activeSessionOpt()
      );
    };

    return {
      findMany,
      findFirst,
      findUnique,
      create,
      createMany,
      update,
      updateMany,
      upsert,
      delete: del,
      deleteMany,
      count,
    };
  }

  const facade: Record<string, unknown> = {
    $queryRaw: async () => {
      const db = await getDb();
      return db.command({ ping: 1 });
    },
    $disconnect: async () => {
      if (client) {
        await client.close();
      }
      client = null;
      dbPromise = null;
    },
    $transaction: async (fnOrOps: unknown) => {
      const runWithoutTx = () => {
        if (Array.isArray(fnOrOps)) return Promise.all(fnOrOps);
        if (typeof fnOrOps === 'function') return fnOrOps(facade);
        throw new Error('MongoPrisma.$transaction expected callback or promise array.');
      };

      if (!Array.isArray(fnOrOps) && typeof fnOrOps !== 'function') {
        throw new Error('MongoPrisma.$transaction expected callback or promise array.');
      }

      await getDb();
      if (txStorage.getStore() || !transactionsSupported || !client) {
        return runWithoutTx();
      }

      const session = client.startSession();
      try {
        let txResult: unknown;
        await session.withTransaction(async () => {
          txResult = await txStorage.run(session, runWithoutTx);
        });
        return txResult;
      } catch (err) {
        if (isStandaloneTransactionError(err)) {
          transactionsSupported = false;
          return runWithoutTx();
        }
        throw err;
      } finally {
        await session.endSession();
      }
    },
  };

  for (const model of Object.keys(MODELS) as ModelName[]) {
    facade[model] = makeDelegate(model);
  }

  return facade as unknown as PrismaClient;
}
