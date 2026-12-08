import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownToLine, ArrowRight, Banknote, CalendarDays, CheckCircle2, Clock3, Download, Eye, Filter, Package, RefreshCw, RotateCcw, Search, Settings, ShieldCheck, Truck, X } from 'lucide-react';
import { toast } from 'react-toastify';
import api from './services/api';
import { money } from './data';
import './returns.css';

const returnStatuses = ['Pending', 'Approved', 'Rejected', 'Return Received', 'Refund Processing', 'Refunded'];
const refundMethods = ['Original Payment Method', 'UPI', 'Bank Transfer', 'Cash', 'Other'];
const statusTone = status => String(status || '').toLowerCase().replaceAll(' ', '-');
const displayReturnId = request => request?.returnId || `RET${String(request?._id || '').slice(-8).toUpperCase()}`;
const dateKey = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const displayDate = value => value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const displayDateTime = value => value ? new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

function ReturnDetails({ request, busy, onClose, onStatus, onReject, onProcess, onRefund }) {
  return <div className="sn-returns-overlay" onMouseDown={event => event.target === event.currentTarget && !busy && onClose()}><section className="sn-returns-detail-modal" role="dialog" aria-modal="true" aria-labelledby="sn-returns-detail-title">
    <header className="sn-returns-modal-heading"><div><span className="sn-returns-detail-icon"><RotateCcw size={19} /></span><div><p>RETURN REQUEST</p><h2 id="sn-returns-detail-title">#{displayReturnId(request)}</h2></div></div><button type="button" aria-label="Close" disabled={busy} onClick={onClose}><X size={19} /></button></header>
    <div className="sn-returns-detail-status"><span className={`sn-returns-status status-${statusTone(request.status)}`}>{request.status}</span><span>Requested {displayDateTime(request.createdAt)}</span></div>
    <div className="sn-returns-detail-grid">
      <section><h3>Customer</h3><b>{request.customerName}</b><small>{request.customerEmail || request.user?.email || 'Email not available'}</small>{request.customerPhone && <small>{request.customerPhone}</small>}</section>
      <section><h3>Order & Payment</h3><b>#{request.orderId}</b><small>{request.paymentMethod} · {request.order?.paymentStatus || 'Payment status unavailable'}</small><small>Original order amount: {money(request.orderAmount)}</small><Link to={`/orders/${request.order?._id || request.order}`} onClick={onClose}>View Original Order <ArrowRight size={13} /></Link></section>
      <section className="sn-returns-product-detail"><h3>Product</h3><div>{request.productImage ? <img src={request.productImage} alt="" /> : <Package />}<span><b>{request.productName}</b><small>Quantity requested: {request.quantity}</small><small>Unit price: {money(request.unitPrice)}</small></span></div></section>
      <section><h3>Refund</h3><b className="sn-returns-refund-amount">{money(request.refundAmount)}</b><small>Refund status: {request.refundStatus || 'Not Started'}</small>{request.refundMethod && <small>Method: {request.refundMethod}</small>}{request.refundReferenceId && <small>Reference: {request.refundReferenceId}</small>}{request.refundDate && <small>Refund date: {displayDateTime(request.refundDate)}</small>}</section>
      <section><h3>Return reason</h3><b>{request.reason}</b><small>{request.comments || 'No additional customer comments.'}</small>{request.rejectionReason && <small className="sn-returns-rejection-note">Rejection reason: {request.rejectionReason}</small>}</section>
      <section className="sn-returns-attachments"><h3>Uploaded product images</h3>{request.images?.length ? <div>{request.images.map((image, index) => <a href={image} target="_blank" rel="noreferrer" key={`${request._id}-image-${index}`}><img src={image} alt={`Customer return attachment ${index + 1}`} /></a>)}</div> : <small>No supporting images uploaded.</small>}</section>
    </div>
    <section className="sn-returns-timeline"><h3>Status history</h3>{request.history?.length ? <ol>{request.history.map((entry, index) => <li key={`${request._id}-history-${index}`}><i /><div><b>{entry.status}</b><small>{displayDateTime(entry.createdAt)}</small>{entry.note && <small>{entry.note}</small>}</div></li>)}</ol> : <p>No status history yet.</p>}</section>
    {request.adminNotes && <p className="sn-returns-admin-note"><b>Admin notes:</b> {request.adminNotes}</p>}
    <div className="sn-returns-payment-note"><ShieldCheck size={16} /><span>No automatic payment refund provider is connected. Start the refund workflow after return verification, then record completion only after an administrator confirms the external refund and reference.</span></div>
    <footer className="sn-returns-actions">
      {request.status === 'Pending' && <><button type="button" className="sn-returns-reject-button" disabled={busy} onClick={onReject}>Reject Return</button><button type="button" className="sn-returns-action-button" disabled={busy} onClick={() => onStatus(request, 'Approved')}>Approve Return</button></>}
      {request.status === 'Approved' && <button type="button" className="sn-returns-action-button" disabled={busy} onClick={() => onStatus(request, 'Return Received')}>Mark as Return Received</button>}
      {request.status === 'Return Received' && <button type="button" className="sn-returns-action-button" disabled={busy} onClick={() => onProcess(request)}>Process Refund</button>}
      {request.status === 'Refund Processing' && <button type="button" className="sn-returns-action-button" disabled={busy} onClick={() => onRefund(request)}>Record Verified Refund</button>}
      <button type="button" className="sn-returns-secondary-button" disabled={busy} onClick={onClose}>Close</button>
    </footer>
  </section></div>;
}

function RejectReturnForm({ request, onClose, onSubmit, busy }) {
  const [reason, setReason] = useState('');
  return <div className="sn-returns-overlay" onMouseDown={event => event.target === event.currentTarget && !busy && onClose()}><form className="sn-returns-action-modal" onSubmit={event => { event.preventDefault(); onSubmit(reason); }} role="dialog" aria-modal="true" aria-labelledby="sn-returns-reject-title">
    <header><span className="sn-returns-warning-icon"><AlertTriangle size={18} /></span><div><h2 id="sn-returns-reject-title">Reject return request</h2><p>Request #{displayReturnId(request)}</p></div><button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
    <label>Reason for rejection<textarea required maxLength={1000} rows="3" value={reason} onChange={event => setReason(event.target.value)} placeholder="Explain why this request is being rejected" /></label>
    <footer><button type="button" className="sn-returns-secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="sn-returns-reject-button" disabled={busy || !reason.trim()}>{busy ? 'Saving…' : 'Confirm rejection'}</button></footer>
  </form></div>;
}

function RefundForm({ request, onClose, onSubmit, busy }) {
  const [refundMethod, setRefundMethod] = useState(request.paymentMethod === 'Cash on Delivery' ? 'Bank Transfer' : 'Original Payment Method');
  const [refundReferenceId, setRefundReferenceId] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [verified, setVerified] = useState(false);
  return <div className="sn-returns-overlay" onMouseDown={event => event.target === event.currentTarget && !busy && onClose()}><form className="sn-returns-action-modal" onSubmit={event => { event.preventDefault(); onSubmit({ refundMethod, refundReferenceId, adminNotes, verified }); }} role="dialog" aria-modal="true" aria-labelledby="sn-returns-refund-title">
    <header><span className="sn-returns-refund-icon"><Banknote size={18} /></span><div><h2 id="sn-returns-refund-title">Record verified refund</h2><p>{money(request.refundAmount)} · {request.paymentMethod}</p></div><button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
    <p className="sn-returns-manual-note">Complete the refund using the original provider or an approved manual method before recording it here. ShopNest has no connected automatic refund provider.</p>
    <label>Refund method<select value={refundMethod} onChange={event => setRefundMethod(event.target.value)}>{refundMethods.map(method => <option key={method}>{method}</option>)}</select></label>
    <label>Transaction / reference ID<input required minLength="2" maxLength="120" value={refundReferenceId} onChange={event => setRefundReferenceId(event.target.value)} placeholder="Enter provider transaction reference" /></label>
    <label>Admin notes <small>Optional</small><textarea rows="2" maxLength="2000" value={adminNotes} onChange={event => setAdminNotes(event.target.value)} placeholder="Internal note for this refund" /></label>
    <label className="sn-returns-verify-check"><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} /><span>I confirm the refund was sent and independently verified.</span></label>
    <footer><button type="button" className="sn-returns-secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="sn-returns-action-button" disabled={busy || !verified || refundReferenceId.trim().length < 2}>{busy ? 'Recording…' : 'Confirm verified refund'}</button></footer>
  </form></div>;
}

export default function ReturnsPage() {
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All Status');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState(null);
  const [modal, setModal] = useState('');
  const [busy, setBusy] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const pageSize = 5;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [list, stats] = await Promise.all([api.get('/admin/returns'), api.get('/admin/returns/summary')]);
      setRequests(list.data || []); setSummary(stats.data || {});
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load return requests.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return [...requests].filter(request => {
      const matchesSearch = !search || `${request.returnId} ${request._id} ${request.orderId} ${request.customerName} ${request.customerEmail}`.toLowerCase().includes(search);
      const matchesStatus = status === 'All Status' || request.status === status;
      const key = dateKey(request.createdAt);
      return matchesSearch && matchesStatus && (!dateFrom || key >= dateFrom) && (!dateTo || key <= dateTo);
    }).sort((a, b) => (new Date(a.createdAt) - new Date(b.createdAt)) * (sort === 'newest' ? -1 : 1));
  }, [requests, query, status, dateFrom, dateTo, sort]);
  useEffect(() => { setPage(1); }, [query, status, dateFrom, dateTo, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openDetails = async request => {
    try {
      const { data } = await api.get(`/admin/returns/${request._id}`);
      setDetails(data);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not load return details.');
    }
  };

  const changeStatus = async (request, nextStatus, rejectionReason = '') => {
    if (nextStatus === 'Approved' && !window.confirm('Approve this return request?')) return;
    if (nextStatus === 'Return Received' && !window.confirm('Confirm the returned item has been received and verified?')) return;
    if (nextStatus === 'Refund Processing' && !window.confirm('Start the manual refund workflow? No payment will be sent by ShopNest automatically.')) return;
    setBusy(true);
    try {
      const { data } = await api.patch(`/admin/returns/${request._id}/status`, { status: nextStatus, rejectionReason });
      setDetails(data); setModal('');
      toast.success(`Return marked ${nextStatus}.`);
      await load();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not update return status.');
    } finally { setBusy(false); }
  };

  const recordRefund = async values => {
    if (!window.confirm('Confirm that you independently verified this refund and its reference?')) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/returns/${details._id}/refund`, values);
      setDetails(data); setModal(''); toast.success('Verified refund recorded.'); await load();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not record this refund.');
    } finally { setBusy(false); }
  };

  const exportCsv = () => {
    const values = [['Return ID', 'Order ID', 'Customer', 'Product', 'Quantity', 'Reason', 'Request Date', 'Refund Amount', 'Status'], ...filtered.map(request => [displayReturnId(request), request.orderId, request.customerName, request.productName, request.quantity, request.reason, request.createdAt, request.refundAmount, request.status])];
    const csv = values.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'shopnest-returns.csv'; anchor.click(); URL.revokeObjectURL(url);
  };

  const cards = [
    { label: 'Total Return Requests', value: summary?.total ?? '—', icon: Package, tone: 'green', note: 'All requests received' },
    { label: 'Pending Requests', value: summary?.pending ?? '—', icon: Clock3, tone: 'amber', note: 'Awaiting review' },
    { label: 'Approved Returns', value: summary?.approved ?? '—', icon: CheckCircle2, tone: 'green', note: 'Approved for return' },
    { label: 'Completed Refunds', value: summary?.refunded ?? '—', icon: Banknote, tone: 'green', note: 'Verified and completed' }
  ];

  return <section className="sn-returns-page">
    <div className="sn-returns-page-heading"><div className="sn-returns-heading-icon"><RefreshCw size={24} /></div><div className="sn-returns-heading-copy"><div className="sn-returns-breadcrumb">Dashboard <span>›</span> Returns & Refunds</div><p className="sn-returns-eyebrow">CUSTOMER CARE</p><h1>Returns & Refunds</h1><p>Manage customer return requests, exchanges and refunds in one place.</p></div><div className="sn-returns-heading-actions"><button type="button" className="sn-returns-policy-button" onClick={() => setPolicyOpen(true)}><Settings size={15} /> Return Policy</button><button type="button" className="sn-returns-primary-button" onClick={() => { setStatus('Return Received'); window.setTimeout(() => document.querySelector('.sn-returns-table-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0); }}><Banknote size={15} /> Process Refund</button></div></div>
    <div className="sn-returns-summary">{cards.map(({ label, value, icon: Icon, tone, note }) => <article className="sn-returns-summary-card" key={label}><span className={`sn-returns-summary-icon tone-${tone}`}><Icon size={20} /></span><div><small>{label}</small><strong>{value}</strong><span>{note}</span></div></article>)}</div>
    <div className="sn-returns-toolbar"><label className="sn-returns-search"><Search size={17} /><input aria-label="Search returns" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by Return ID, Order ID or Customer…" /></label><label className="sn-returns-select"><select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option>All Status</option>{returnStatuses.map(value => <option key={value}>{value}</option>)}</select></label><label className="sn-returns-date"><CalendarDays size={16} /><input aria-label="Start date" type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} /><span>to</span><input aria-label="End date" type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} /></label><label className="sn-returns-select"><Filter size={15} /><select aria-label="Sort requests" value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label><button type="button" className="sn-returns-export" aria-label="Export return requests" onClick={exportCsv}><Download size={17} /></button></div>
    {error && <div className="sn-returns-error" role="alert">{error}<button type="button" onClick={load}>Retry</button></div>}
    <section className="sn-returns-table-card"><div className="sn-returns-table-wrap"><table className="sn-returns-table"><thead><tr><th>Return ID</th><th>Order ID</th><th>Customer</th><th>Product</th><th>Reason</th><th>Request Date</th><th>Refund Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{!loading && visible.map(request => <tr key={request._id}><td><b>#{displayReturnId(request)}</b></td><td>#{request.orderId}</td><td><b>{request.customerName}</b><small>{request.customerEmail}</small></td><td className="sn-returns-product-cell">{request.productImage ? <img src={request.productImage} alt="" /> : <span><Package size={17} /></span>}<div><b>{request.productName}</b><small>Qty: {request.quantity}</small></div></td><td>{request.reason}</td><td>{displayDate(request.createdAt)}</td><td><b>{money(request.refundAmount)}</b></td><td><span className={`sn-returns-status status-${statusTone(request.status)}`}>{request.status}</span></td><td><button type="button" className="sn-returns-view-button" aria-label={`View return ${request.orderId}`} onClick={() => openDetails(request)}><Eye size={17} /></button></td></tr>)}{!loading && !visible.length && <tr><td colSpan="9" className="sn-returns-empty"><Package size={20} /><b>{requests.length ? 'No requests match these filters.' : 'No return requests yet.'}</b><span>Customer return requests will appear here when submitted.</span></td></tr>}</tbody></table>{loading && <div className="sn-returns-loading"><span />Loading return requests…</div>}</div><footer className="sn-returns-table-footer"><span>Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} requests</span><div><button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(current => current - 1)}>‹</button><span>{page} / {pages}</span><button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(current => current + 1)}>›</button><button type="button" className="sn-returns-footer-export" onClick={exportCsv}><ArrowDownToLine size={14} /> Export</button></div></footer></section>
    {details && <ReturnDetails request={details} busy={busy} onClose={() => setDetails(null)} onStatus={changeStatus} onReject={() => setModal('reject')} onProcess={() => changeStatus(details, 'Refund Processing')} onRefund={() => setModal('refund')} />}
    {modal === 'reject' && details && <RejectReturnForm request={details} busy={busy} onClose={() => setModal('')} onSubmit={reason => changeStatus(details, 'Rejected', reason)} />}
    {modal === 'refund' && details && <RefundForm request={details} busy={busy} onClose={() => setModal('')} onSubmit={recordRefund} />}
    {policyOpen && <div className="sn-returns-overlay" onMouseDown={event => event.target === event.currentTarget && setPolicyOpen(false)}><section className="sn-returns-action-modal" role="dialog" aria-modal="true" aria-labelledby="sn-returns-policy-title"><header><span className="sn-returns-detail-icon"><Settings size={18} /></span><div><h2 id="sn-returns-policy-title">Return Policy</h2><p>ShopNest return eligibility</p></div><button type="button" aria-label="Close" onClick={() => setPolicyOpen(false)}><X size={18} /></button></header><p className="sn-returns-policy-copy">Customers may request a return for delivered orders within the configured return window. The server uses <code>RETURN_WINDOW_DAYS</code> (7 days by default). Each order item can have one return request. Requests are reviewed by an administrator before any refund is recorded.</p><footer><button type="button" className="sn-returns-action-button" onClick={() => setPolicyOpen(false)}>Done</button></footer></section></div>}
  </section>;
}
