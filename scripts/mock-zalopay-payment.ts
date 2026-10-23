import { createHmac } from 'node:crypto';

/**
 * Mock ZaloPay Payment Webhook Simulator
 *
 * Usage:
 *   pnpm tsx scripts/mock-zalopay-payment.ts --orderCode=ORD20261022-0001 --paymentCode=10001 --amount=50000
 */
async function main() {
  const args = process.argv.slice(2);
  const getArg = (name: string, fallback: string): string => {
    const found = args.find((a) => a.startsWith(`--${name}=`));
    return found ? (found.split('=')[1] ?? fallback) : fallback;
  };

  const orderCode = getArg('orderCode', 'ORD-DEMO');
  const paymentCodeRaw = getArg('paymentCode', '10001');
  const amountRaw = getArg('amount', '50000');
  const apiUrl = getArg('apiUrl', 'http://localhost:3000/api/v1/webhooks/payments/zalopay');
  const key2 = process.env['ZALOPAY_KEY2'] || 'trMrHtvjo6myautxDUiAcYsVtaeQ8nhf';
  const appId = Number(process.env['ZALOPAY_APP_ID'] || '2554');

  const numericPaymentCode = Number(paymentCodeRaw);
  const amount = Number(amountRaw);

  const now = new Date();
  const gmt7Date = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const yy = String(gmt7Date.getUTCFullYear()).slice(-2);
  const MM = String(gmt7Date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(gmt7Date.getUTCDate()).padStart(2, '0');
  const appTransId = `${yy}${MM}${dd}_${String(numericPaymentCode)}`;

  const webhookData = {
    app_id: appId,
    app_trans_id: appTransId,
    app_time: now.getTime(),
    app_user: 'mock_tester',
    amount,
    embed_data: JSON.stringify({ orderCode }),
    item: JSON.stringify([]),
    zp_trans_id: String(Date.now()),
    server_time: now.getTime(),
    channel: 38,
    merchant_user_id: 'mock_merchant_user',
  };

  const dataString = JSON.stringify(webhookData);
  const mac = createHmac('sha256', key2).update(Buffer.from(dataString, 'utf-8')).digest('hex');

  const payload = {
    data: dataString,
    mac,
    type: 1,
  };

  console.log(`[ZaloPay Mock] Sending mock payment callback to ${apiUrl}...`);
  console.log(
    `[ZaloPay Mock] app_trans_id=${appTransId}, amount=${amount} VND, orderCode=${orderCode}`,
  );

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const bodyText = await res.text();
    console.log(`[ZaloPay Mock] HTTP Status: ${res.status}`);
    console.log(`[ZaloPay Mock] Response: ${bodyText}`);
  } catch (err) {
    console.error(`[ZaloPay Mock] Error connecting to server:`, err);
  }
}

void main();
