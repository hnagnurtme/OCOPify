import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import nodemailer from 'nodemailer';

// 1. Đọc cấu hình từ apps/api/.env
const envPath = resolve(process.cwd(), 'apps/api/.env');
if (!existsSync(envPath)) {
  console.error('Không tìm thấy file apps/api/.env');
  process.exit(1);
}

const envContent = readFileSync(envPath, 'utf8');
const env: Record<string, string> = {};
for (const line of envContent.split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eqIdx = trimmed.indexOf('=');
  if (eqIdx !== -1) {
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
}

const smtpUser = env.SMTP_USER;
const smtpPass = env.SMTP_PASS;
const smtpHost = env.SMTP_HOST || 'smtp.gmail.com';
const smtpPort = Number(env.SMTP_PORT) || 587;
const smtpFrom = env.SMTP_FROM || 'OCOPify <no-reply@ocopify.vn>';
const webOrigin = env.WEB_ORIGIN || 'http://localhost:5173';
const appName = env.APP_NAME || 'OCOPify';
const logoUrl =
  env.MAIL_LOGO_URL ||
  'https://res.cloudinary.com/dks1edqey/image/upload/v1792158529/logo_OCOPify_2_r1su31.png';

const targetEmail = process.argv[2] || smtpUser || 'luongvanvo29@gmail.com';
const mailType = (process.argv[3] || 'ALL').toUpperCase(); // 'PLACED', 'PAID', 'ALL'

console.log(`\n======================================================`);
console.log(`🚀 BẮT ĐẦU TEST GỬI EMAIL THỰC TẾ QUA SMTP GMAIL`);
console.log(`------------------------------------------------------`);
console.log(`- SMTP Host: ${smtpHost}:${smtpPort}`);
console.log(`- Gửi từ:    ${smtpFrom}`);
console.log(`- Gửi đến:   ${targetEmail}`);
console.log(`- Loại mail: ${mailType}`);
console.log(`- URL Logo:  ${logoUrl} (KHÔNG đính kèm file)`);
console.log(`======================================================\n`);

const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: smtpUser,
    pass: smtpPass,
  },
});

const templatesDir = resolve(process.cwd(), 'apps/api/src/core/mail/templates');
const layoutTemplate = readFileSync(resolve(templatesDir, '_layout.html'), 'utf8');

function renderTemplate(contentHtml: string, subject: string, preheader: string): string {
  let rendered = layoutTemplate;
  const brandColor = '#ffffff';
  const logoBlock = `<img src="${logoUrl}" alt="${appName}" height="48" style="height: 48px; width: auto; display: block; border: 0;" />`;
  const supportBlock = `<div style="margin-bottom: 4px">Cần hỗ trợ? <a href="mailto:${env.MAIL_SUPPORT_EMAIL || 'support@ocopify.vn'}" style="color: #566159">${env.MAIL_SUPPORT_EMAIL || 'support@ocopify.vn'}</a></div>`;

  const map: Record<string, string> = {
    subject,
    preheader,
    appName,
    year: new Date().getFullYear().toString(),
    brandColor,
    backgroundUrl: '',
    logoBlock,
    supportBlock,
    content: contentHtml,
  };

  for (const [k, v] of Object.entries(map)) {
    rendered = rendered.replaceAll(`{{${k}}}`, v);
  }
  return rendered;
}

function renderContent(templateFileName: string, vars: Record<string, string>): string {
  let content = readFileSync(resolve(templatesDir, templateFileName), 'utf8');
  for (const [k, v] of Object.entries(vars)) {
    content = content.replaceAll(`{{${k}}}`, v);
  }
  return content;
}

async function sendOrderPlacedTest(): Promise<void> {
  const orderCode = 'OCOP-20261020-804937';
  const subject = `[${appName}] Xác nhận đơn hàng #${orderCode} (Giữ kho 15 phút)`;
  const preheader = `Đơn hàng #${orderCode} đang được giữ tồn kho trong 15 phút.`;
  const ctaUrl = `${webOrigin}/orders/${orderCode}`;

  const contentHtml = renderContent('order-placed.html', {
    recipientName: 'Lương Văn Võ',
    orderCode,
    subOrderCount: '2',
    paymentMethod: 'Chuyển khoản VietQR (PayOS)',
    expiresAt: '15:15 20/10/2026',
    grandTotal: '1.574.000 ₫',
    ctaUrl,
  });

  const fullHtml = renderTemplate(contentHtml, subject, preheader);

  // Lưu file preview ra disk để xem offline nếu thích
  const previewPath = resolve(process.cwd(), 'preview-order-placed.html');
  writeFileSync(previewPath, fullHtml, 'utf8');
  console.log(`💾 Đã tạo file preview cục bộ: ${previewPath}`);

  console.log(`📤 Đang gửi Email 1 (ĐẶT ĐƠN HÀNG) tới [${targetEmail}]...`);
  const info = await transporter.sendMail({
    from: smtpFrom,
    to: targetEmail,
    subject,
    html: fullHtml,
    text: `Đơn hàng #${orderCode} đang được giữ kho trong 15 phút. Vui lòng thanh toán tại: ${ctaUrl}`,
    // Không đính kèm tệp để Gmail không hiện file attachment
  });
  console.log(`✅ Email 1 gửi thành công! MessageId: ${info.messageId}`);
}

async function sendOrderPaidTest(): Promise<void> {
  const orderCode = 'OCOP-20261020-804937';
  const subject = `[${appName}] Xác nhận thanh toán thành công đơn hàng #${orderCode}`;
  const preheader = `Đơn hàng #${orderCode} đã thanh toán thành công 1.574.000 ₫.`;
  const ctaUrl = `${webOrigin}/orders/${orderCode}`;

  const contentHtml = renderContent('order-paid-receipt.html', {
    recipientName: 'Lương Văn Võ',
    orderCode,
    amount: '1.574.000 ₫',
    provider: 'Chuyển khoản VietQR (PayOS)',
    paidAt: '14:39 20/10/2026',
    ctaUrl,
  });

  const fullHtml = renderTemplate(contentHtml, subject, preheader);

  // Lưu file preview ra disk
  const previewPath = resolve(process.cwd(), 'preview-order-paid-receipt.html');
  writeFileSync(previewPath, fullHtml, 'utf8');
  console.log(`💾 Đã tạo file preview cục bộ: ${previewPath}`);

  console.log(`📤 Đang gửi Email 2 (XÁC NHẬN THANH TOÁN) tới [${targetEmail}]...`);
  const info = await transporter.sendMail({
    from: smtpFrom,
    to: targetEmail,
    subject,
    html: fullHtml,
    text: `Đơn hàng #${orderCode} đã được thanh toán thành công số tiền 1.574.000 ₫. Xem chi tiết tại: ${ctaUrl}`,
    // Không đính kèm tệp
  });
  console.log(`✅ Email 2 gửi thành công! MessageId: ${info.messageId}`);
}

async function main() {
  try {
    if (mailType === 'PLACED' || mailType === 'ALL') {
      await sendOrderPlacedTest();
    }
    if (mailType === 'PAID' || mailType === 'ALL') {
      await sendOrderPaidTest();
    }
    console.log(
      `\n🎉 HOÀN THÀNH! Vui lòng mở hộp thư Gmail của [${targetEmail}] để kiểm tra giao diện.`,
    );
  } catch (error) {
    console.error(`❌ Lỗi khi gửi email:`, error);
  }
}

void main();
