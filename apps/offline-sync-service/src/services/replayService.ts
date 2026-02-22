import { createLogger } from '@pos/observability';
import { SyncEvent } from '../models/SyncEvent';

const log = createLogger({ service: 'offline-sync:replay' });
const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? '';

export async function replayEvent(eventId: string): Promise<void> {
  const event = await SyncEvent.findById(eventId);
  if (!event) return;

  const PORT_SALES = process.env.PORT_SALES ?? '3003';

  try {
    let url: string | null = null;
    const method = 'POST';
    const body: unknown = event.payload;

    if (event.type === 'order.create' || event.type === 'order.pay') {
      url = `http://localhost:${PORT_SALES}/orders`;
    } else if (event.type === 'shift.open') {
      url = `http://localhost:${PORT_SALES}/shifts`;
    } else if (event.type === 'shift.close') {
      url = `http://localhost:${PORT_SALES}/shifts/close`;
    }

    if (!url) {
      await SyncEvent.findByIdAndUpdate(eventId, { status: 'conflict', conflictNote: `Unknown type: ${event.type}` });
      return;
    }

    const resp = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-key': INTERNAL_KEY,
        'x-tenant-id': event.tenantId,
        'Idempotency-Key': event.idempotencyKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });

    if (resp.status === 409) {
      // Already exists — idempotency, treat as success
      await SyncEvent.findByIdAndUpdate(eventId, { status: 'replayed' });
    } else if (resp.ok) {
      await SyncEvent.findByIdAndUpdate(eventId, { status: 'replayed' });
    } else {
      const text = await resp.text();
      await SyncEvent.findByIdAndUpdate(eventId, { status: 'failed', conflictNote: text.slice(0, 200) });
    }

    log.info({ eventId, type: event.type, status: resp.status }, 'Event replayed');
  } catch (err) {
    log.error({ eventId, err }, 'Replay failed');
    await SyncEvent.findByIdAndUpdate(eventId, { status: 'failed', conflictNote: String(err) });
  }
}
