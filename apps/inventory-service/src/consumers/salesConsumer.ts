import { consume } from '@pos/event-bus';
import { createLogger } from '@pos/observability';
import { applyStockMovement } from '../services/stockService';

const log = createLogger({ service: 'inventory-service:sales-consumer' });

interface OrderEventPayload {
  orderId: string;
  tenantId: string;
  branchId: string;
  cashierId: string;
  items: Array<{ productId: string; qty: number }>;
}

export async function startSalesConsumer(): Promise<void> {
  await consume<{ type: string; tenantId: string; payload: OrderEventPayload }>(
    'inventory.sales',
    async (message, _msg, ack, nack) => {
      try {
        const { type, tenantId, payload } = message;

        if (type === 'order.paid') {
          await Promise.all(
            payload.items.map(item =>
              applyStockMovement({
                tenantId,
                branchId: payload.branchId,
                productId: item.productId,
                type: 'sale',
                qty: -item.qty,
                referenceId: payload.orderId,
                referenceType: 'Order',
                createdBy: payload.cashierId,
                allowNegative: false,
              }),
            ),
          );
          log.info({ orderId: payload.orderId }, 'Stock decremented for paid order');
        } else if (type === 'order.refunded') {
          await Promise.all(
            payload.items.map(item =>
              applyStockMovement({
                tenantId,
                branchId: payload.branchId,
                productId: item.productId,
                type: 'return',
                qty: item.qty,
                referenceId: payload.orderId,
                referenceType: 'Order',
                createdBy: payload.cashierId,
                allowNegative: true,
              }),
            ),
          );
          log.info({ orderId: payload.orderId }, 'Stock returned for refunded order');
        }

        ack();
      } catch (err) {
        log.error({ err }, 'Failed to process sales event in inventory');
        nack(false);
      }
    },
    { prefetch: 10, maxRetries: 3 },
  );

  log.info('Sales consumer started on queue: inventory.sales');
}
