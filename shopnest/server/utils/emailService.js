import nodemailer from 'nodemailer';
import { Order } from '../models/index.js';

const sentOrderIds = new Set();
const inFlightOrderIds = new Set();
const confirmationLeaseMs = 5 * 60 * 1000;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function maskEmail(address) {
  const [localPart, domain] = String(address || '').split('@');
  return localPart && domain ? `${localPart[0]}***@${domain}` : 'invalid-address';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatMoney(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

function formatDate(dateValue) {
  const date = new Date(dateValue || Date.now());
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

export function isEmailConfigured() {
  const port = Number(process.env.EMAIL_PORT || 587);
  return Boolean(process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS && Number.isInteger(port) && port > 0 && port < 65536);
}

export async function sendReturnStatusEmail({ returnRequest, status }) {
  const recipient = String(returnRequest?.customerEmail || '').trim().toLowerCase();
  if (!isEmailConfigured() || !emailPattern.test(recipient)) return false;
  try {
    const orderId = escapeHtml(returnRequest?.orderId || 'your order');
    const title = escapeHtml(returnRequest?.productName || 'your item');
    const safeStatus = escapeHtml(status || returnRequest?.status || 'updated');
    const requestId = escapeHtml(returnRequest?.returnId || returnRequest?._id || '');
    const subject = `ShopNest return update: ${safeStatus}`;
    const text = `Your return request ${requestId} for ${title} (order ${orderId}) is now ${safeStatus}. Sign in to your ShopNest account to view the latest details.`;
    const html = `<!doctype html><html><body style="margin:0;padding:28px 12px;background:#f4f7f2;font-family:Arial,sans-serif;color:#253329;"><main style="max-width:540px;margin:auto;padding:26px;border:1px solid #e2eae0;border-radius:14px;background:#fff;"><h2 style="margin:0 0 15px;color:#287a32;">Return request update</h2><p>Your return request for <strong>${title}</strong> (order <strong>${orderId}</strong>) is now <strong>${safeStatus}</strong>.</p><p style="color:#667268;font-size:13px;">Request ID: ${requestId}</p><p style="color:#667268;font-size:13px;">Sign in to your ShopNest account to view the latest details.</p><p style="margin-bottom:0;color:#748074;font-size:12px;">ShopNest Customer Support</p></main></body></html>`;
    const info = await createTransporter().sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to: recipient,
      subject,
      text,
      html
    });
    const accepted = (info.accepted || []).some(address => String(address?.address || address).trim().toLowerCase() === recipient);
    const rejected = (info.rejected || []).some(address => String(address?.address || address).trim().toLowerCase() === recipient);
    if (!accepted || rejected) {
      console.warn(`[emailService] Return update recipient was not accepted by the SMTP provider (${maskEmail(recipient)}).`);
      return false;
    }
    console.info(`[emailService] SMTP provider accepted return update for ${maskEmail(recipient)} (messageId=${info.messageId || 'n/a'}).`);
    return true;
  } catch (error) {
    logTransportError('[emailService] Failed to send return update', error);
    return false;
  }
}

function createTransporter() {
  const port = Number(process.env.EMAIL_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000
  });
}

function logTransportError(prefix, error) {
  const code = String(error?.code || 'SMTP_ERROR');
  const responseCode = Number(error?.responseCode || 0);
  const command = String(error?.command || '');
  if (code === 'EAUTH' || responseCode === 535 || /AUTH/i.test(command)) {
    console.error(`${prefix}: SMTP authentication failed. Check EMAIL_USER, EMAIL_PASS, and the provider's SMTP authentication requirements.`);
    return;
  }
  console.error(`${prefix}: SMTP transport error (code=${code}, responseCode=${responseCode || 'n/a'}, command=${command || 'n/a'}).`);
}

export async function verifyEmailTransport() {
  const missing = ['EMAIL_HOST', 'EMAIL_USER', 'EMAIL_PASS'].filter((key) => !process.env[key]);
  const port = Number(process.env.EMAIL_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) missing.push('EMAIL_PORT');
  if (missing.length) {
    console.error(`[emailService] Email delivery is unavailable; configure ${[...new Set(missing)].join(', ')} in server/.env.`);
    return false;
  }
  try {
    await createTransporter().verify();
    console.info(`[emailService] SMTP transport verified at ${process.env.EMAIL_HOST}:${port}.`);
    return true;
  } catch (error) {
    logTransportError('[emailService] SMTP verification failed', error);
    return false;
  }
}

export function buildLoginOtpEmail({ customerName, otp, clientUrl }) {
  const safeName = escapeHtml(customerName || 'ShopNest Customer');
  const safeOtp = escapeHtml(otp);
  const baseUrl = String(clientUrl || process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return {
    subject: 'Your ShopNest Login Verification Code',
    text: `Hi ${customerName || 'ShopNest Customer'},\n\nUse the verification code below to securely log in to your ShopNest account.\n\n${otp}\n\nThis code is valid for 5 minutes. Never share this code with anyone.\n\nShopNest`,
    html: `<!doctype html><html><body style="margin:0;background:#f4f7f2;font-family:Arial,sans-serif;color:#253329;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;background:#f4f7f2;"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1px solid #e2eae0;border-radius:16px;overflow:hidden;"><tr><td align="center" style="padding:26px 24px 12px;"><img src="${escapeHtml(baseUrl)}/shopnest-logo.png" alt="ShopNest" width="170" style="display:block;max-width:170px;height:auto;"></td></tr><tr><td style="padding:12px 32px 30px;"><p style="font-size:15px;line-height:1.6;margin:0 0 14px;">Hi ${safeName},</p><p style="font-size:14px;line-height:1.7;color:#59665b;margin:0 0 22px;">Use the verification code below to securely log in to your ShopNest account.</p><div style="padding:18px 12px;background:#f0f7ed;border:1px solid #dcebd6;border-radius:12px;text-align:center;color:#287a32;font-size:34px;font-weight:700;letter-spacing:10px;">${safeOtp}</div><p style="font-size:12px;line-height:1.6;color:#68736a;text-align:center;margin:12px 0 24px;">This code is valid for 5 minutes.</p><p style="font-size:12px;line-height:1.6;color:#68736a;margin:0;">For your security, never share this code with anyone. If you did not request it, you can ignore this email.</p></td></tr><tr><td align="center" style="padding:17px;background:#f7faf5;border-top:1px solid #e8eee5;color:#738075;font-size:11px;">ShopNest · Secure shopping, made simple</td></tr></table></td></tr></table></body></html>`
  };
}

export async function sendLoginOtpEmail({ customer, otp }) {
  if (!isEmailConfigured()) throw new Error('Email delivery is not configured.');
  const transporter = createTransporter();
  const message = buildLoginOtpEmail({
    customerName: customer?.name,
    otp,
    clientUrl: process.env.CLIENT_URL
  });
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to: customer.email,
    ...message
  });
}

export function buildOrderConfirmationEmail({ order, customerName, clientUrl }) {
  const safeName = escapeHtml(customerName || order?.shippingAddress?.name || 'Valued Customer');
  const displayOrderId = escapeHtml(order?.orderId || order?._id || '');
  const orderDate = escapeHtml(formatDate(order?.createdAt));
  const expectedDelivery = order?.expectedDelivery ? escapeHtml(formatDate(order.expectedDelivery)) : '';
  const paymentMethod = escapeHtml(order?.paymentMethod || 'Cash on Delivery');
  const paymentStatus = escapeHtml(order?.paymentStatus || 'Pending');
  const orderStatus = escapeHtml(order?.status || 'Processing');
  const baseUrl = String(clientUrl || process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const ordersUrl = `${baseUrl}/orders`;

  const addr = order?.shippingAddress || {};
  const addressLines = [
    addr.name,
    [addr.address, addr.address2].filter(Boolean).join(', '),
    [addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
    addr.country || 'India',
    addr.phone ? `Phone: ${addr.phone}` : ''
  ].filter(Boolean);

  const items = Array.isArray(order?.items) ? order.items : [];
  const itemsRowsHtml = items.map((item) => {
    const itemName = escapeHtml(item?.name || 'Product');
    const qty = Number(item?.quantity || 1);
    const unitPrice = Number(item?.price || 0);
    const lineTotal = unitPrice * qty;
    const rawImg = String(item?.image || '').trim();
    const imageUrl = /^https?:\/\//i.test(rawImg) ? rawImg : rawImg.startsWith('/') ? `${baseUrl}${rawImg}` : '';
    const thumbHtml = imageUrl
      ? `<img src="${escapeHtml(imageUrl)}" alt="${itemName}" width="56" height="56" style="width:56px;height:56px;object-fit:cover;border-radius:10px;border:1px solid #e3ece0;display:block;" />`
      : `<div style="width:56px;height:56px;border-radius:10px;background:#edf7ea;border:1px solid #d7ebd2;color:#287a32;font-weight:700;font-size:16px;line-height:56px;text-align:center;">SN</div>`;

    return `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #eef2ec;vertical-align:middle;width:68px;">
          ${thumbHtml}
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #eef2ec;vertical-align:middle;">
          <div style="font-size:14px;font-weight:600;color:#1f2d22;line-height:1.4;">${itemName}</div>
          <div style="font-size:12px;color:#6c776e;margin-top:3px;">Qty: ${qty} &times; ${escapeHtml(formatMoney(unitPrice))}</div>
        </td>
        <td style="padding:12px 0;border-bottom:1px solid #eef2ec;vertical-align:middle;text-align:right;font-size:14px;font-weight:600;color:#1f2d22;white-space:nowrap;">
          ${escapeHtml(formatMoney(lineTotal))}
        </td>
      </tr>
    `;
  }).join('');

  const subtotal = Number(order?.subtotal || 0);
  const delivery = Number(order?.delivery || 0);
  const discount = Number(order?.discount || 0);
  const tax = Number(order?.tax || 0);
  const total = Number(order?.total || 0);

  const discountRowHtml = discount > 0
    ? `
      <tr>
        <td style="padding:5px 0;font-size:13px;color:#5b675d;">Discount${order?.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</td>
        <td style="padding:5px 0;font-size:13px;color:#287a32;font-weight:600;text-align:right;">&minus; ${escapeHtml(formatMoney(discount))}</td>
      </tr>
    `
    : '';

  const taxRowHtml = tax > 0
    ? `
      <tr>
        <td style="padding:5px 0;font-size:13px;color:#5b675d;">Tax (GST)</td>
        <td style="padding:5px 0;font-size:13px;color:#1f2d22;font-weight:500;text-align:right;">${escapeHtml(formatMoney(tax))}</td>
      </tr>
    `
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your ShopNest Order Has Been Confirmed!</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f7f1;font-family:'Segoe UI',Arial,sans-serif;color:#253329;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f7f1;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background-color:#ffffff;border:1px solid #e2ebe0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #eef2ec;background-color:#ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="display:inline-block;width:36px;height:36px;line-height:36px;text-align:center;background-color:#287a32;color:#ffffff;font-weight:700;font-size:16px;border-radius:10px;vertical-align:middle;">S</span>
                    <span style="display:inline-block;margin-left:10px;vertical-align:middle;">
                      <strong style="font-size:20px;color:#1b6324;letter-spacing:-0.3px;">ShopNest</strong><br />
                      <span style="font-size:11px;color:#6c776e;">Fresh &amp; Curated Essentials</span>
                    </span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#edf7ea;border:1px solid #cce3c6;color:#216b2b;font-size:12px;font-weight:600;">
                      &#10003; Your order is confirmed!
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 28px 10px;">
              <h1 style="margin:0 0 8px;font-size:22px;color:#17251a;font-weight:700;">Hi ${safeName},</h1>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#4a584c;">
                Thank you for shopping with ShopNest! Your order has been placed successfully.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:14px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f6faf4;border:1px solid #e3ece0;border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;width:50%;vertical-align:top;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#6c776e;">Order ID</div>
                    <div style="font-size:14px;font-weight:700;color:#1f2d22;margin-top:3px;">${displayOrderId}</div>
                  </td>
                  <td style="padding:14px 16px;width:50%;vertical-align:top;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#6c776e;">Order Date</div>
                    <div style="font-size:14px;font-weight:600;color:#1f2d22;margin-top:3px;">${orderDate}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 16px 14px;width:50%;vertical-align:top;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#6c776e;">Payment Method</div>
                    <div style="font-size:13px;font-weight:600;color:#1f2d22;margin-top:3px;">${paymentMethod} (${paymentStatus})</div>
                  </td>
                  <td style="padding:0 16px 14px;width:50%;vertical-align:top;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#6c776e;">Order Status</div>
                    <div style="font-size:13px;font-weight:600;color:#287a32;margin-top:3px;">${orderStatus}</div>
                  </td>
                </tr>
                ${expectedDelivery ? `<tr><td colspan="2" style="padding:0 16px 14px;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#6c776e;">Expected Delivery</div><div style="font-size:13px;font-weight:600;color:#287a32;margin-top:3px;">${expectedDelivery}</div></td></tr>` : ''}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:8px 28px 4px;">
              <div style="font-size:14px;font-weight:700;color:#17251a;margin-bottom:6px;">Order Items</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                ${itemsRowsHtml}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:14px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafcf9;border:1px solid #e7eee4;border-radius:12px;padding:14px 16px;">
                <tr>
                  <td style="padding:5px 0;font-size:13px;color:#5b675d;">Subtotal</td>
                  <td style="padding:5px 0;font-size:13px;color:#1f2d22;font-weight:500;text-align:right;">${escapeHtml(formatMoney(subtotal))}</td>
                </tr>
                <tr>
                  <td style="padding:5px 0;font-size:13px;color:#5b675d;">Shipping Charges</td>
                  <td style="padding:5px 0;font-size:13px;color:${delivery > 0 ? '#1f2d22' : '#287a32'};font-weight:600;text-align:right;">${delivery > 0 ? escapeHtml(formatMoney(delivery)) : 'Free'}</td>
                </tr>
                ${discountRowHtml}
                ${taxRowHtml}
                <tr>
                  <td style="padding:10px 0 2px;border-top:1px solid #e2ebe0;font-size:15px;font-weight:700;color:#17251a;">Total Paid / Payable</td>
                  <td style="padding:10px 0 2px;border-top:1px solid #e2ebe0;font-size:16px;font-weight:700;color:#287a32;text-align:right;">${escapeHtml(formatMoney(total))}</td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:4px 28px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f6faf4;border:1px solid #e3ece0;border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-size:12px;font-weight:700;color:#17251a;margin-bottom:6px;">Shipping Address</div>
                    <div style="font-size:13px;line-height:1.55;color:#4a584c;">
                      ${addressLines.map(escapeHtml).join('<br />')}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:6px 28px 26px;">
              <a href="${escapeHtml(ordersUrl)}" style="display:inline-block;background-color:#287a32;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:13px 28px;border-radius:10px;">
                View My Orders
              </a>
            </td>
          </tr>

          <tr>
            <td style="padding:18px 28px;background-color:#f6faf4;border-top:1px solid #e6eee3;text-align:center;">
              <p style="margin:0;font-size:13px;font-weight:600;color:#287a32;">Thank you for shopping with ShopNest. We appreciate your order!</p>
              <p style="margin:6px 0 0;font-size:11px;color:#788379;">This is an automated confirmation for order ${displayOrderId}.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Hi ${customerName || 'Valued Customer'},`,
    '',
    'Your order is confirmed!',
    'Thank you for shopping with ShopNest! Your order has been placed successfully.',
    '',
    `Order ID: ${order?.orderId || order?._id}`,
    `Order Date: ${formatDate(order?.createdAt)}`,
    `Payment Method: ${order?.paymentMethod} (${order?.paymentStatus || 'Pending'})`,
    `Order Status: ${order?.status || 'Processing'}`,
    ...(order?.expectedDelivery ? [`Expected Delivery: ${formatDate(order.expectedDelivery)}`] : []),
    '',
    'Items:',
    ...items.map((item) => `- ${item.name} (Qty: ${item.quantity}) - ${formatMoney(item.price)} each`),
    '',
    `Subtotal: ${formatMoney(subtotal)}`,
    `Shipping: ${delivery > 0 ? formatMoney(delivery) : 'Free'}`,
    ...(discount > 0 ? [`Discount: -${formatMoney(discount)}`] : []),
    ...(tax > 0 ? [`Tax: ${formatMoney(tax)}`] : []),
    `Final Total: ${formatMoney(total)}`,
    '',
    'Shipping Address:',
    ...addressLines,
    '',
    `View My Orders: ${ordersUrl}`,
    '',
    'Thank you for shopping with ShopNest. We appreciate your order!'
  ].join('\n');

  return {
    subject: 'Your ShopNest Order Has Been Confirmed!',
    html,
    text
  };
}

export async function sendOrderConfirmationEmail({ order, customer }) {
  const orderKey = String(order?._id || order?.orderId || '');
  const recipient = String(customer?.email || '').trim().toLowerCase();

  if (!orderKey || !order?.orderId) {
    console.error('[emailService] Cannot send order confirmation: saved order ID is missing.');
    return false;
  }
  if (!emailPattern.test(recipient)) {
    console.error(`[emailService] Invalid customer account email for order ${order.orderId}; confirmation was not sent.`);
    return false;
  }
  console.info(`[emailService] Starting confirmation email for order ${order.orderId}.`);
  console.info(`[emailService] Customer recipient identified: ${maskEmail(recipient)}.`);
  if (sentOrderIds.has(orderKey)) {
    console.info(`[emailService] Confirmation already accepted for order ${order.orderId}; duplicate send skipped.`);
    return true;
  }
  if (inFlightOrderIds.has(orderKey)) return false;

  const missing = ['EMAIL_HOST', 'EMAIL_USER', 'EMAIL_PASS'].filter((key) => !process.env[key]);
  const port = Number(process.env.EMAIL_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) missing.push('EMAIL_PORT');
  if (missing.length) {
    console.error(`[emailService] Cannot send confirmation for order ${order.orderId}; configure ${[...new Set(missing)].join(', ')} in server/.env.`);
    return false;
  }

  inFlightOrderIds.add(orderKey);
  try {
    const now = new Date();
    const claim = await Order.findOneAndUpdate({
      _id: orderKey,
      confirmationEmailSentAt: { $exists: false },
      $or: [
        { confirmationEmailAttemptedAt: { $exists: false } },
        { confirmationEmailAttemptedAt: { $lte: new Date(now.getTime() - confirmationLeaseMs) } }
      ]
    }, { $set: { confirmationEmailAttemptedAt: now } }, { new: true });

    if (!claim) {
      const savedOrder = await Order.findById(orderKey).select('confirmationEmailSentAt');
      if (savedOrder?.confirmationEmailSentAt) {
        sentOrderIds.add(orderKey);
        console.info(`[emailService] Confirmation already accepted for order ${order.orderId}; duplicate send skipped.`);
        return true;
      }
      console.warn(`[emailService] Confirmation for order ${order.orderId} was not resent because another attempt is active or recent.`);
      return false;
    }

    const transporter = createTransporter();
    const { subject, html, text } = buildOrderConfirmationEmail({
      order,
      customerName: customer?.name,
      clientUrl: process.env.CLIENT_URL
    });

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to: recipient,
      subject,
      html,
      text
    });

    const accepted = (info.accepted || []).some((address) => String(address?.address || address).trim().toLowerCase() === recipient);
    const rejected = (info.rejected || []).some((address) => String(address?.address || address).trim().toLowerCase() === recipient);
    if (!accepted || rejected) {
      const password = String(process.env.EMAIL_PASS || '');
      let providerResponse = String(info.response || '').replaceAll(recipient, maskEmail(recipient));
      if (password) providerResponse = providerResponse.replaceAll(password, '[redacted]');
      providerResponse = providerResponse.replace(/[\r\n]+/g, ' ').slice(0, 240);
      console.error(`[emailService] SMTP provider rejected the customer recipient for order ${order.orderId} (responseCode=${info.responseCode || 'n/a'}, response=${providerResponse || 'n/a'}).`);
      return false;
    }

    try {
      await Order.updateOne({ _id: orderKey, confirmationEmailSentAt: { $exists: false } }, {
        $set: {
          confirmationEmailSentAt: new Date(),
          confirmationEmailMessageId: String(info.messageId || '')
        }
      });
    } catch (error) {
      console.error(`[emailService] Provider accepted the confirmation for order ${order.orderId}, but the sent marker could not be saved (code=${error?.code || 'DB_ERROR'}).`);
    }

    sentOrderIds.add(orderKey);
    console.info(`[emailService] SMTP provider accepted confirmation for order ${order.orderId} to ${maskEmail(recipient)} (messageId=${info.messageId || 'n/a'}).`);
    return true;
  } catch (error) {
    logTransportError(`[emailService] Failed to deliver confirmation for order ${order.orderId}`, error);
    return false;
  } finally {
    inFlightOrderIds.delete(orderKey);
  }
}
