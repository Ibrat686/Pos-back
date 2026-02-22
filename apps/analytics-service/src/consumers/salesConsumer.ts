import { consume } from '@pos/event-bus';
import { createLogger } from '@pos/observability';
import { SalesSummary } from '../models/SalesSummary';

const log = createLogger({ service: 'analytics-service:sales-consumer' });

interface OrderEventPayload {
  orderId: string;
  tenantId: string;
  branchId: string;
  grandTotal: number;
  taxTotal?: number;
  discountTotal?: number;
  paidAt?: string;
}

function getDate(isoString?: string): string {
  const d = isoString ? new Date(isoString) : new Date();
  return d.toISOString().slice(0, 10);
}

export async function startAnalyticsConsumer(): Promise<void> {
  await consume<{ type: string; tenantId: string; payload: OrderEventPayload }>(
    'analytics.sales',
    async (message, _msg, ack, nack) => {
      try {
        const { type, tenantId, payload } = message;
        const date = getDate(payload.paidAt);

        if (type === 'order.paid') {
          await SalesSummary.findOneAndUpdate(
            { tenantId, branchId: payload.branchId, date },
            {
              $inc: {
                orderCount: 1,
                revenue: payload.grandTotal,
                taxTotal: payload.taxTotal ?? 0,
                discountTotal: payload.discountTotal ?? 0,
              },
              $set: { updatedAt: new Date() },
            },
            { upsert: true, new: true },
          );

          // Recompute avgOrderValue
          const summary = await SalesSummary.findOne({ tenantId, branchId: payload.branchId, date });
          if (summary && summary.orderCount > 0) {
            await SalesSummary.updateOne(
              { tenantId, branchId: payload.branchId, date },
              { $set: { avgOrderValue: summary.revenue / summary.orderCount } },
            );
          }

          log.debug({ orderId: payload.orderId, date }, 'Analytics updated for paid order');
        } else if (type === 'order.refunded') {
          await SalesSummary.findOneAndUpdate(
            { tenantId, branchId: payload.branchId, date },
            {
              $inc: {
                refundCount: 1,
                refundAmount: payload.grandTotal,
                revenue: -payload.grandTotal,
              },
              $set: { updatedAt: new Date() },
            },
            { upsert: true, new: true },
          );
          log.debug({ orderId: payload.orderId }, 'Analytics updated for refund');
        }

        ack();
      } catch (err) {
        log.error({ err }, 'Failed to process event in analytics');
        nack(false);
      }
    },
    { prefetch: 20, maxRetries: 3 },
  );

  log.info('Analytics sales consumer started');
}
