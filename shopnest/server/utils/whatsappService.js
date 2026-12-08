const phoneDigits = value => String(value || '').replace(/\D/g, '');

export const normalizeWhatsAppNumber = value => {
  const digits = phoneDigits(value);
  const international = digits.length === 10 ? `91${digits}` : digits;
  return /^\d{8,15}$/.test(international) ? international : '';
};

export const isWhatsAppConfigured = () => Boolean(
  process.env.WHATSAPP_ACCESS_TOKEN &&
  process.env.WHATSAPP_PHONE_NUMBER_ID &&
  process.env.WHATSAPP_API_VERSION
);

export async function sendWhatsAppTemplate({ to, template, parameters }) {
  const recipient = normalizeWhatsAppNumber(to);
  if (!recipient) throw new Error('Invalid WhatsApp phone number');
  if (!isWhatsAppConfigured()) throw new Error('WhatsApp Cloud API is not configured');
  if (!/^[a-z0-9_]{2,}$/i.test(String(template || ''))) throw new Error('Approved WhatsApp message template is not configured');
  const apiVersion = process.env.WHATSAPP_API_VERSION;
  const response = await fetch(`https://graph.facebook.com/${apiVersion}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: recipient,
      type: 'template',
      template: {
        name: template,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en' },
        components: [{ type: 'body', parameters: parameters.map(text => ({ type: 'text', text: String(text ?? '').slice(0, 1024) })) }]
      }
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error?.error_data?.details || data.error?.message || `WhatsApp API returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return { messageId: data.messages?.[0]?.id, recipient };
}

export const orderWhatsAppParameters = order => [
  order.shippingAddress?.name || 'ShopNest Customer',
  order.orderId || String(order._id),
  new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN'),
  `INR ${Number(order.total || 0).toFixed(2)}`,
  order.paymentMethod || 'N/A',
  order.status || 'Processing'
];
