import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, RotateCw } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api.js';
import { useToast } from '../components/common/ToastContext.jsx';
import Pagination from '../components/common/Pagination.jsx';
import './PaymentsPage.css';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const date = (value) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(value));
const money = (value = 0) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value / 100);
const dueStatusLabel = { OVERDUE: 'Overdue rent', PAID_ALL: 'Rent paid', UPCOMING: 'Upcoming rent', PARTIALLY_PAID: 'Partially paid rent', PAYMENT_PENDING: 'Payment pending', PAID: 'Paid rent', PAID_LATE: 'Paid late rent' };

export default function PaymentsPage() {
  const { showToast } = useToast();
  const [dues, setDues] = useState([]); const [payments, setPayments] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [duePage, setDuePage] = useState(1); const [paymentPage, setPaymentPage] = useState(1); const [duePageSize, setDuePageSize] = useState(10); const [paymentPageSize, setPaymentPageSize] = useState(10);
  const [duePagination, setDuePagination] = useState({ pages: 1, total: 0 }); const [paymentPagination, setPaymentPagination] = useState({ pages: 1, total: 0 });
  const [hostels, setHostels] = useState([]); const [activeTab, setActiveTab] = useState('overdue'); const [draftFilters, setDraftFilters] = useState({ search: '', hostelId: '', month: '', dueStatus: 'OVERDUE' }); const [filters, setFilters] = useState({ search: '', hostelId: '', month: '', dueStatus: 'OVERDUE' });
  const requestSequence = useRef(0);
  const [reconciling, setReconciling] = useState(false); const [idempotencyKey, setIdempotencyKey] = useState(''); const [selected, setSelected] = useState(null); const [amount, setAmount] = useState(''); const [paidOn, setPaidOn] = useState(today()); const [method, setMethod] = useState('CASH'); const [reference, setReference] = useState(''); const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true); setError('');
    const common = { ...(filters.search.trim().length >= 2 ? { search: filters.search.trim() } : {}), ...(filters.hostelId ? { hostelId: filters.hostelId } : {}), ...(filters.month ? { month: filters.month } : {}) };
    try {
      const dueStatusFilter = filters.dueStatus === 'OVERDUE' ? { overdueOnly: 'true' } : filters.dueStatus === 'PAID_ALL' ? { paidOnly: 'true' } : filters.dueStatus ? { status: filters.dueStatus } : {};
      const [dueResponse, paymentResponse] = await Promise.all([
        api.get('/rent-dues', { params: { page: duePage, limit: duePageSize, ...common, ...dueStatusFilter } }),
        api.get('/payments/owner', { params: { page: paymentPage, limit: paymentPageSize, ...common } }),
      ]);
      if (sequence === requestSequence.current) {
        setDues(dueResponse.data.data.items); setDuePagination(dueResponse.data.data.pagination);
        setPayments(paymentResponse.data.data.items); setPaymentPagination(paymentResponse.data.data.pagination);
      }
    } catch (e) { if (sequence === requestSequence.current) setError(getErrorMessage(e)); }
    finally { if (sequence === requestSequence.current) setLoading(false); }
  }, [filters, duePage, duePageSize, paymentPage, paymentPageSize]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get('/hostels', { params: { page: 1, limit: 100 } }).then(({ data }) => setHostels(data.data.items)).catch(() => setHostels([])); }, []);
  function chooseTab(tab) {
    const dueStatus = tab === 'overdue' ? 'OVERDUE' : tab === 'paid' ? 'PAID_ALL' : tab === 'dues' ? '' : filters.dueStatus;
    setActiveTab(tab);
    if (tab !== 'payments') {
      const nextFilters = { ...filters, dueStatus };
      setFilters(nextFilters); setDraftFilters(nextFilters);
    }
    setDuePage(1); setPaymentPage(1);
  }
  function applyFilters() {
    setFilters(draftFilters); setDuePage(1); setPaymentPage(1);
    if (activeTab !== 'payments') setActiveTab(draftFilters.dueStatus === 'OVERDUE' ? 'overdue' : draftFilters.dueStatus === 'PAID_ALL' ? 'paid' : 'dues');
  }
  function clearFilters() {
    const empty = { search: '', hostelId: '', month: '', dueStatus: '' };
    setDraftFilters(empty); setFilters(empty); setActiveTab('dues'); setDuePage(1); setPaymentPage(1);
  }
  async function reconcile() { setReconciling(true); try { const response = await api.post('/rent-dues/reconcile'); const result = response.data.data.reconciliation; await load(); showToast(`Rent dues checked for ${result.checked} stays: ${result.created} created, ${result.skipped} already present.`); } catch (e) { showToast(getErrorMessage(e), 'error'); } finally { setReconciling(false); } }
  function open(due) { setIdempotencyKey(globalThis.crypto.randomUUID()); setSelected(due); setAmount((due.outstandingPaise / 100).toFixed(2)); setPaidOn(today()); setMethod('CASH'); setReference(''); }
  async function submit(event) { event.preventDefault(); const amountPaise = Math.round(Number(amount) * 100); if (!Number.isSafeInteger(amountPaise) || amountPaise < 1 || amountPaise > selected.outstandingPaise) return; setSaving(true); try { await api.post('/payments', { rentDueId: selected._id, idempotencyKey, amountPaise, paidOn, method, transactionReference: reference }); setSelected(null); setIdempotencyKey(''); await load(); showToast('Payment recorded and rent balance updated.'); } catch (e) { showToast(getErrorMessage(e), 'error'); } finally { setSaving(false); } }
  const counterLabel = activeTab === 'payments' ? 'Payment history' : dueStatusLabel[filters.dueStatus] || 'All rent dues';
  return <div className="feature-page payments-page">
    <div className="feature-heading">
      <div><span className="eyebrow">RENT TRACKING</span><h1>Rent & payments</h1><p>Review balances and record payments received from tenants.</p></div>
      <div className="payment-actions"><button className="button button-secondary" onClick={load}><RotateCw size={14} />Refresh</button><button className="button button-secondary" onClick={reconcile} disabled={reconciling}>{reconciling ? 'Checking…' : 'Reconcile dues'}</button></div>
    </div>
    <div className="payment-view-tabs" role="tablist" aria-label="Rent and payment views">
      <button type="button" role="tab" aria-selected={activeTab === 'overdue'} className={activeTab === 'overdue' ? 'selected' : ''} onClick={() => chooseTab('overdue')}>Overdue</button>
      <button type="button" role="tab" aria-selected={activeTab === 'paid'} className={activeTab === 'paid' ? 'selected' : ''} onClick={() => chooseTab('paid')}>Rent paid</button>
      <button type="button" role="tab" aria-selected={activeTab === 'dues'} className={activeTab === 'dues' ? 'selected' : ''} onClick={() => chooseTab('dues')}>All rent dues</button>
      <button type="button" role="tab" aria-selected={activeTab === 'payments'} className={activeTab === 'payments' ? 'selected' : ''} onClick={() => chooseTab('payments')}>Payment history</button>
    </div>
    <div className="feature-toolbar payments-filterbar">
      <label className="search-box"><input aria-label="Search tenant payments" placeholder="Search tenant name" value={draftFilters.search} onChange={(event) => setDraftFilters({ ...draftFilters, search: event.target.value })} /></label>
      <label className="filter-select-label">Property<select value={draftFilters.hostelId} onChange={(event) => setDraftFilters({ ...draftFilters, hostelId: event.target.value })}><option value="">All properties</option>{hostels.map((hostel) => <option key={hostel._id} value={hostel._id}>{hostel.name}</option>)}</select></label>
      <label className="filter-select-label">Billing month<input type="month" value={draftFilters.month} onChange={(event) => setDraftFilters({ ...draftFilters, month: event.target.value })} /></label>
      {activeTab !== 'payments' && <label className="filter-select-label">Due status<select value={draftFilters.dueStatus} onChange={(event) => setDraftFilters({ ...draftFilters, dueStatus: event.target.value })}><option value="">All dues</option><option value="OVERDUE">Overdue</option><option value="PAID_ALL">Rent paid (on time or late)</option>{['UPCOMING', 'PARTIALLY_PAID', 'PAYMENT_PENDING', 'PAID', 'PAID_LATE'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></label>}
      <button className="button button-primary" onClick={applyFilters}>Apply</button>
      <button className="button button-secondary" onClick={clearFilters}>Clear</button>
    </div>
    <section className="payment-counter-card" aria-live="polite" aria-label="Record counter">
      <div><span className="eyebrow">COUNTER</span><b>{counterLabel}</b></div>
      <strong>{(activeTab === 'payments' ? paymentPagination.total : duePagination.total).toLocaleString('en-IN')}<small>records</small></strong>
    </section>
    {error && <div className="feature-error" role="alert">{error}<button onClick={load}>Try again</button></div>}
    {loading ? <div className="feature-loading">Loading rent records…</div> : <>
      {activeTab !== 'payments' && <section className="panel rent-panel">
        <div className="panel-header"><div><h2>{activeTab === 'overdue' ? 'Overdue rent' : activeTab === 'paid' ? 'Rent paid' : 'Rent obligations'}</h2><p>{activeTab === 'overdue' ? 'Unpaid balances past their due date.' : activeTab === 'paid' ? 'Rent dues settled in full, including late payments.' : 'Rent due, payments received, and remaining balance by period.'}</p></div></div>
        {dues.length ? <div className="table-wrap payments-table-wrap"><table><thead><tr><th>TENANT / PERIOD</th><th>PROPERTY / ROOM</th><th>DUE DATE</th><th>DUE</th><th>PAID</th><th>OUTSTANDING</th><th>STATUS</th><th>PAYMENT</th><th>PROFILE</th></tr></thead><tbody>{dues.map((due) => <tr key={due._id}><td><b>{due.tenantId?.name}</b><small>{due.billingPeriod}</small></td><td>{due.hostelId?.name} · {due.roomId?.identifier}</td><td>{date(due.dueDate)}</td><td>{money(due.amountDuePaise)}</td><td>{money(due.amountSettledPaise)}</td><td>{money(due.outstandingPaise)}</td><td>{due.status}</td><td>{due.outstandingPaise > 0 && <button className="text-link" onClick={() => open(due)}>Record payment</button>}</td><td>{due.tenantId?._id && <Link className="text-link" to={`/tenants/${due.tenantId._id}`}>Open profile</Link>}</td></tr>)}</tbody></table></div> : <div className="rent-empty"><CreditCard size={18} /><b>{activeTab === 'overdue' ? 'No overdue rent' : activeTab === 'paid' ? 'No paid rent records' : 'No rent dues yet'}</b><span>{activeTab === 'dues' ? 'Run reconciliation to create any missing rent periods for existing stays.' : ''}</span></div>}
        <Pagination page={duePage} pages={duePagination.pages || 1} total={duePagination.total} pageSize={duePageSize} pageSizes={[10, 20, 50]} onPageChange={setDuePage} onPageSizeChange={(size) => { setDuePage(1); setDuePageSize(size); }} />
      </section>}
      {activeTab === 'payments' && <section className="panel rent-panel">
        <div className="panel-header"><div><h2>Payment history</h2><p>Historical tenant submissions remain visible alongside recorded payments.</p></div></div>
        {payments.length ? <div className="table-wrap payments-table-wrap"><table><thead><tr><th>TENANT / PERIOD</th><th>PAID ON</th><th>AMOUNT</th><th>METHOD</th><th>STATUS</th><th>REFERENCE</th><th /></tr></thead><tbody>{payments.map((payment) => <tr key={payment._id}><td>{payment.tenantId?.name}<small>{payment.rentDueId?.billingPeriod || 'Rent payment'}</small></td><td>{date(payment.paidOn)}</td><td>{money(payment.amountPaise)}</td><td>{payment.method?.replaceAll('_', ' ')}</td><td>{payment.status}</td><td>{payment.transactionReference || '—'}</td><td>{payment.tenantId?._id && <Link className="text-link" to={`/tenants/${payment.tenantId._id}`}>Open profile</Link>}</td></tr>)}</tbody></table></div> : <div className="rent-empty"><b>No payments recorded</b><span>Recorded payments will appear here.</span></div>}
        <Pagination page={paymentPage} pages={paymentPagination.pages || 1} total={paymentPagination.total} pageSize={paymentPageSize} pageSizes={[10, 20, 50]} onPageChange={setPaymentPage} onPageSizeChange={(size) => { setPaymentPage(1); setPaymentPageSize(size); }} />
      </section>}
    </>}
    {selected && <div className="dialog-backdrop" role="presentation"><section className="form-dialog" role="dialog" aria-modal="true" aria-labelledby="record-payment-title"><button className="dialog-close" aria-label="Close dialog" onClick={() => setSelected(null)}>×</button><span className="eyebrow">RECORD RECEIVED PAYMENT</span><h2 id="record-payment-title">{selected.tenantId?.name} · {selected.billingPeriod}</h2><p>Outstanding balance: {money(selected.outstandingPaise)}.</p><form className="stacked-form" onSubmit={submit}><label>Amount (₹)<input required type="number" min="0.01" step="0.01" max={selected.outstandingPaise / 100} value={amount} onChange={(event) => setAmount(event.target.value)} /></label><div className="form-columns"><label>Payment date<input required type="date" max={today()} value={paidOn} onChange={(event) => setPaidOn(event.target.value)} /></label><label>Method<select value={method} onChange={(event) => setMethod(event.target.value)}>{['CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'OTHER'].map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label></div><label>Reference <span className="optional-label">Optional</span><input maxLength="100" value={reference} onChange={(event) => setReference(event.target.value)} /></label><div className="dialog-actions"><button type="button" className="button button-secondary" onClick={() => setSelected(null)}>Cancel</button><button className="button button-primary" disabled={saving}>{saving ? 'Recording…' : 'Record payment'}</button></div></form></section></div>}
  </div>;
}
