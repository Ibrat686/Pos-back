import mongoose, { Schema, Document } from 'mongoose';
import type { AISession, AIMessage, AIMode } from '@pos/shared';
import { NotFoundError, TenantIsolationError } from '@pos/shared';
import { v4 as uuidv4 } from 'uuid';

interface SessionDoc extends Omit<AISession, 'id'>, Document {}

const MessageSchema = new Schema<AIMessage>(
  { role: String, content: String, toolCalls: Schema.Types.Mixed, createdAt: Date },
  { _id: false },
);

const SessionSchema = new Schema<SessionDoc>(
  {
    tenantId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    mode: { type: String, enum: ['analytics', 'inventory', 'cashier', 'admin'], required: true },
    messages: [MessageSchema],
  },
  { timestamps: true },
);

const SessionModel = mongoose.model<SessionDoc>('AISession', SessionSchema);

export class SessionService {
  async getOrCreate(tenantId: string, userId: string, sessionId: string | undefined, mode: AIMode): Promise<AISession> {
    if (sessionId) {
      const session = await SessionModel.findById(sessionId);
      if (!session) throw new NotFoundError('Session', sessionId);
      // Strict tenant isolation
      if (session.tenantId !== tenantId) throw new TenantIsolationError();
      return this.toSession(session);
    }
    const session = await SessionModel.create({ tenantId, userId, mode, messages: [] });
    return this.toSession(session);
  }

  async appendMessage(sessionId: string, message: AIMessage): Promise<void> {
    // Keep last 20 messages to control context size
    await SessionModel.findByIdAndUpdate(sessionId, {
      $push: { messages: { $each: [message], $slice: -20 } },
      $set: { updatedAt: new Date() },
    });
  }

  async list(tenantId: string, userId: string): Promise<Partial<AISession>[]> {
    const sessions = await SessionModel
      .find({ tenantId, userId })
      .select('-messages')
      .sort({ updatedAt: -1 })
      .limit(20);
    return sessions.map(s => this.toSession(s));
  }

  async delete(tenantId: string, userId: string, sessionId: string): Promise<void> {
    const session = await SessionModel.findById(sessionId);
    if (!session) throw new NotFoundError('Session', sessionId);
    if (session.tenantId !== tenantId || session.userId !== userId) throw new TenantIsolationError();
    await SessionModel.findByIdAndDelete(sessionId);
  }

  private toSession(doc: SessionDoc): AISession {
    return {
      id: doc._id.toString(),
      tenantId: doc.tenantId,
      userId: doc.userId,
      mode: doc.mode as AIMode,
      messages: doc.messages,
      createdAt: doc.createdAt as Date,
      updatedAt: doc.updatedAt as Date,
    };
  }
}
