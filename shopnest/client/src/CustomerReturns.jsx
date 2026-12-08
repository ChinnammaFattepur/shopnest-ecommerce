import React, { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Clock3, ImagePlus, PackageCheck, RefreshCw, RotateCcw, Upload, X } from 'lucide-react';
import { toast } from 'react-toastify';
import api from './services/api';
import { money } from './data';
import './customer-returns.css';

const reasons = ['Damaged product', 'Not as described', 'Size not suitable', 'Defective item', 'Wrong item received', 'Changed mind', 'Other'];
const dateLabel = value => value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

function compressImage(file) {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return reject(new Error('Choose a JPG, PNG, or WEBP image.'));
    if (file.size > 5 * 1024 * 1024) return reject(new Error('Each image must be 5 MB or smaller.'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('The selected file is not a valid image.'));
      image.onload = () => {
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) return reject(new Error('Could not process the selected image.'));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let data = canvas.toDataURL('image/jpeg', 0.72);
        if (data.length > 440000) {
          canvas.width = Math.max(1, Math.round(canvas.width * 0.72));
          canvas.height = Math.max(1, Math.round(canvas.height * 0.72));
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          data = canvas.toDataURL('image/jpeg', 0.62);
        }
        if (data.length > 440000) return reject(new Error('This image could not be compressed enough. Choose a smaller image.'));
        resolve(data);
      };
      image.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function ReturnRequestForm({ order, item, onClose, onSubmitted }) {
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState(reasons[0]);
  const [comments, setComments] = useState('');
  const [images, setImages] = useState([]);
  const [imageError, setImageError] = useState('');
  const [processingImages, setProcessingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const refundEstimate = money(Number(item.price || 0) * Number(quantity));

  const chooseImages = async event => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (images.length + files.length > 3) { setImageError('Choose up to 3 supporting images.'); return; }
    setProcessingImages(true); setImageError('');
    try {
      const encoded = await Promise.all(files.map(compressImage));
      setImages(current => [...current, ...encoded].slice(0, 3));
    } catch (error) {
      setImageError(error.message || 'Could not process the selected images.');
    } finally {
      setProcessingImages(false);
    }
  };

  const submit = async event => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/returns', { orderId: order._id, orderItemId: item.orderItemId, quantity, reason, comments: comments.trim(), images });
      toast.success('Return request submitted. You can track its status below.');
      onSubmitted(data);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not submit your return request.');
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="sn-customer-return-overlay" onMouseDown={event => event.target === event.currentTarget && !submitting && onClose()}><form className="sn-customer-return-form" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="sn-customer-return-title">
    <header><div><span><RotateCcw size={19} /></span><div><h3 id="sn-customer-return-title">Request a return</h3><p>Order #{order.orderId || order._id}</p></div></div><button type="button" aria-label="Close" disabled={submitting} onClick={onClose}><X size={18} /></button></header>
    <div className="sn-customer-return-product">{item.image ? <img src={item.image} alt="" /> : <PackageCheck />}<span><b>{item.name}</b><small>Purchased quantity: {item.quantity} · {money(item.price)} each</small></span></div>
    <label>Quantity to return<select value={quantity} onChange={event => setQuantity(Number(event.target.value))}>{Array.from({ length: Number(item.quantity) }, (_, index) => index + 1).map(value => <option key={value} value={value}>{value}</option>)}</select></label>
    <label>Return reason<select value={reason} onChange={event => setReason(event.target.value)}>{reasons.map(value => <option key={value}>{value}</option>)}</select></label>
    <p className="sn-customer-return-estimate">Estimated refund: <b>{refundEstimate}</b> <small>Final amount is confirmed by ShopNest after review.</small></p>
    <label>Additional comments <small>Optional</small><textarea rows="3" maxLength="2000" value={comments} onChange={event => setComments(event.target.value)} placeholder="Tell us a little more about the issue" /></label>
    <div className="sn-customer-return-upload"><span>Supporting photos <small>Optional · up to 3 images, max 5 MB each</small></span><label><Upload size={14} />{processingImages ? 'Preparing…' : 'Add photos'}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={processingImages || submitting} onChange={chooseImages} /></label></div>
    {imageError && <small className="sn-customer-return-error" role="alert">{imageError}</small>}
    {images.length > 0 && <div className="sn-customer-return-thumbs">{images.map((image, index) => <div key={`${index}-${image.slice(-12)}`}><img src={image} alt={`Return attachment ${index + 1}`} /><button type="button" aria-label="Remove image" onClick={() => setImages(current => current.filter((_, imageIndex) => imageIndex !== index))}><X size={13} /></button></div>)}</div>}
    <footer><button type="button" className="sn-customer-return-cancel" disabled={submitting} onClick={onClose}>Cancel</button><button type="submit" className="sn-customer-return-submit" disabled={submitting || processingImages}>{submitting ? 'Submitting…' : 'Submit return request'}</button></footer>
  </form></div>;
}

export default function CustomerReturns() {
  const [eligibleOrders, setEligibleOrders] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = useState('');

  const load = () => {
    setLoading(true); setError('');
    Promise.all([api.get('/returns/eligible-orders'), api.get('/returns/my-returns')])
      .then(([eligible, history]) => { setEligibleOrders(eligible.data || []); setRequests(history.data || []); })
      .catch(error => setError(error.response?.data?.message || 'Could not load your return requests.'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const handleSubmitted = request => {
    setRequests(current => [request, ...current]);
    setEligibleOrders(current => current.map(order => order._id === request.order ? { ...order, items: order.items.filter(item => item.orderItemId !== request.orderItemId) } : order).filter(order => order.items.length));
    setSelected(null);
  };

  return <section className="sn-customer-returns">
    <header className="sn-customer-returns-heading"><div><span className="sn-customer-returns-icon"><RefreshCw size={17} /></span><div><h3>Returns & Refunds</h3><p>Request a return and follow its progress here.</p></div></div></header>
    {error && <p className="sn-customer-returns-error" role="alert">{error}<button type="button" onClick={load}>Retry</button></p>}
    {loading ? <p className="sn-customer-returns-empty">Loading return information…</p> : <>
      {eligibleOrders.length > 0 && <div className="sn-customer-eligible"><h4>Eligible items</h4><p>Delivered items can be returned within the return window.</p>{eligibleOrders.map(order => <article className="sn-customer-eligible-order" key={order._id}><div className="sn-customer-eligible-head"><b>Order #{order.orderId || order._id}</b><small><CalendarDays size={13} /> Delivered {dateLabel(order.updatedAt)} · {order.returnWindowDays}-day window</small></div>{order.items.map(item => <div className="sn-customer-eligible-item" key={item.orderItemId}>{item.image ? <img src={item.image} alt="" /> : <PackageCheck />}<span><b>{item.name}</b><small>Qty {item.quantity} · {money(item.price)} each</small></span><button type="button" onClick={() => setSelected({ order, item })}>Request return <ArrowRight size={14} /></button></div>)}</article>)}</div>}
      {requests.length > 0 && <div className="sn-customer-return-history"><h4>Your requests</h4>{requests.map(request => <article className="sn-customer-return-request" key={request._id}><div className="sn-customer-return-request-main">{request.productImage ? <img src={request.productImage} alt="" /> : <PackageCheck />}<div><b>{request.productName}</b><small>Request #{request.returnId || String(request._id).slice(-8).toUpperCase()} · Order #{request.orderId} · Requested {dateLabel(request.createdAt)}</small><span className={`sn-customer-return-status status-${request.status.toLowerCase().replaceAll(' ', '-')}`}>{request.status}</span></div><button type="button" onClick={() => setExpanded(expanded === request._id ? '' : request._id)}>{expanded === request._id ? 'Hide history' : 'Track status'}</button></div>{expanded === request._id && <div className="sn-customer-return-tracking"><p><b>Reason:</b> {request.reason} · <b>Refund amount:</b> {money(request.refundAmount)}</p>{request.rejectionReason && <p><b>Update:</b> {request.rejectionReason}</p>}{request.refundStatus === 'Refunded' && <p><b>Refund reference:</b> {request.refundReferenceId || 'Verified by ShopNest'}</p>}<ol>{(request.history || []).map((entry, index) => <li key={`${request._id}-${index}`}><i /><span><b>{entry.status}</b><small>{new Date(entry.createdAt).toLocaleString()}</small>{entry.note && <small>{entry.note}</small>}</span></li>)}</ol></div>}</article>)}</div>}
      {!eligibleOrders.length && !requests.length && <p className="sn-customer-returns-empty">No eligible delivered orders or return requests right now.</p>}
      {!eligibleOrders.length && requests.length > 0 && <p className="sn-customer-returns-footnote"><Clock3 size={13} /> Only delivered items within the configured return window are eligible.</p>}
    </>}
    {selected && <ReturnRequestForm order={selected.order} item={selected.item} onClose={() => setSelected(null)} onSubmitted={handleSubmitted} />}
  </section>;
}
