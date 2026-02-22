import amqp from 'amqplib';
import { createLogger } from '@pos/observability';

// ─────────────────────────────────────────────
// RabbitMQ Singleton Connection with Reconnect
// ─────────────────────────────────────────────

const log = createLogger({ service: 'event-bus' });

let connection: amqp.ChannelModel | null = null;
let channel: amqp.Channel | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let isConnecting = false;

const RECONNECT_DELAY_MS = 5000;
const MAX_RECONNECT_DELAY_MS = 60000;
let reconnectDelay = RECONNECT_DELAY_MS;

export async function getChannel(): Promise<amqp.Channel> {
  if (channel) return channel;
  await connect();
  if (!channel) throw new Error('RabbitMQ channel not available');
  return channel;
}

export async function connect(url?: string): Promise<void> {
  if (isConnecting) return;
  isConnecting = true;

  const rabbitUrl = url ?? process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672';

  try {
    log.info({ url: rabbitUrl }, 'Connecting to RabbitMQ...');
    connection = await amqp.connect(rabbitUrl);
    channel = await connection.createChannel();

    reconnectDelay = RECONNECT_DELAY_MS; // reset backoff
    isConnecting = false;
    log.info('RabbitMQ connected');

    connection.on('error', err => {
      log.error({ err }, 'RabbitMQ connection error');
      scheduleReconnect(rabbitUrl);
    });

    connection.on('close', () => {
      log.warn('RabbitMQ connection closed — scheduling reconnect');
      scheduleReconnect(rabbitUrl);
    });
  } catch (err) {
    isConnecting = false;
    log.error({ err }, 'RabbitMQ connect failed — will retry');
    scheduleReconnect(rabbitUrl);
  }
}

function scheduleReconnect(url: string): void {
  channel = null;
  connection = null;

  if (reconnectTimer) return;

  log.info({ delayMs: reconnectDelay }, 'Scheduling RabbitMQ reconnect');
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    await connect(url);
    reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY_MS);
  }, reconnectDelay);
}

export async function closeConnection(): Promise<void> {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  try {
    await channel?.close();
    await connection?.close();
  } catch {
    // Ignore close errors
  }
  channel = null;
  connection = null;
  log.info('RabbitMQ connection closed');
}
