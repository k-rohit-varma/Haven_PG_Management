import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api.js';
import Pagination from '../components/common/Pagination.jsx';
import { useToast } from '../components/common/ToastContext.jsx';
import './AuditLogPage.css';

const date = (value) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value));

export default function AuditLogPage() {
  const { showToast } = useToast();
  const [filters, setFilters] = useState({ action: '', entityType: '', actorId: '', from: '', to: '' }); const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1); const [pageSize, setPageSize] = useState(10); const [data, setData] = useState({ items: [], pagination: { pages: 1, total: 0 } }); const [loading, setLoading] = useState(true); const [deleting, setDeleting] = useState(false); const [error, setError] = useState('');
  const [oldestCount, setOldestCount] = useState(10);
  const requestSequence = useRef(0);
  const load = useCallback(async () => { const sequence = ++requestSequence.current; setLoading(true); setError(''); try { const params = { page, limit: pageSize, ...applied }; if (params.from) params.from = `${params.from}T00:00:00.000Z`; if (params.to) params.to = `${params.to}T23:59:59.999Z`; Object.keys(params).forEach((key) => { if (!params[key]) delete params[key]; }); const { data: response } = await api.get('/admin/audit-logs', { params }); if (sequence === requestSequence.current) setData(response.data); } catch (e) { if (sequence === requestSequence.current) setError(getErrorMessage(e)); } finally { if (sequence === requestSequence.current) setLoading(false); } }, [page, pageSize, applied]);
  useEffect(() => { load(); }, [load]);
  function apply(event) { event.preventDefault(); setPage(1); setApplied({ ...filters }); }
  async function deleteAll() {
    if (!window.confirm('Permanently delete all system audit logs? This cannot be undone.')) return;
    requestSequence.current += 1;
    setDeleting(true); setError('');
    try {
      const { data: response } = await api.delete('/admin/audit-logs');
      setData({ items: [], pagination: { page: 1, limit: pageSize, pages: 1, total: 0 } });
      setPage(1);
      showToast(`Permanently deleted ${response.data.deletedCount} audit log${response.data.deletedCount === 1 ? '' : 's'}.`);
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setDeleting(false); }
  }
  async function deleteOldest() {
    if (!window.confirm(`Permanently delete the ${oldestCount} oldest audit logs, from oldest to newest? This cannot be undone.`)) return;
    requestSequence.current += 1;
    setDeleting(true); setError('');
    try {
      const { data: response } = await api.delete('/admin/audit-logs/oldest', { params: { count: oldestCount } });
      showToast(`Permanently deleted ${response.data.deletedCount} oldest audit log${response.data.deletedCount === 1 ? '' : 's'}.`);
      if (page !== 1) setPage(1);
      else await load();
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setDeleting(false); }
  }
  async function deleteOne(log) {
    if (!window.confirm(`Permanently delete “${log.action.replaceAll('_', ' ')}” from ${date(log.occurredAt)}? This cannot be undone.`)) return;
    requestSequence.current += 1;
    setDeleting(true); setError('');
    try {
      await api.delete(`/admin/audit-logs/${log._id}`);
      showToast('Audit log permanently deleted.');
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else await load();
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setDeleting(false); }
  }
  return <div className="feature-page admin-page"><div className="feature-heading"><div><span className="eyebrow">SYSTEM HISTORY</span><h1>Audit log</h1><p>Recorded administrative and business actions with before/after values.</p></div><button className="button button-secondary" onClick={load}><RefreshCw size={14} />Refresh</button></div>
    <form className="rent-filters panel audit-filters" onSubmit={apply}><label>Action<input value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} placeholder="e.g. PAYMENT_APPROVED" /></label><label>Entity<select value={filters.entityType} onChange={(e) => setFilters({ ...filters, entityType: e.target.value })}><option value="">All entities</option>{['USER','HOSTEL','ROOM','STAY','TENANT_APPLICATION','RENT_DUE','PAYMENT','RENT_CHANGE_REQUEST','DEPOSIT_TRANSACTION'].map((v) => <option key={v}>{v}</option>)}</select></label><label>Actor ID<input value={filters.actorId} onChange={(e) => setFilters({ ...filters, actorId: e.target.value })} placeholder="MongoDB user ID" /></label><label>From<input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} /></label><label>To<input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} /></label><button className="button button-primary">Apply filters</button></form>
<<<<<<< HEAD
    {error && <div className="feature-error" role="alert">{error}<button onClick={load}>Try again</button></div>}{loading ? <div className="feature-loading">Loading audit entries…</div> : <section className="panel admin-panel"><div className="panel-header"><div><h2>{data.pagination.total} recorded events</h2><p>Only administrators can view system-wide audit records.</p></div></div>{data.items.length ? <div className="audit-list">{data.items.map((log) => <article className="audit-item" key={log._id}><div className="audit-icon"><ShieldCheck size={16} /></div><div className="audit-copy"><b>{log.action.replaceAll('_', ' ')}</b><span>{date(log.occurredAt)} · {log.actorId?.name || 'Unknown actor'} ({log.actorId?.role || '—'})</span><span>{log.entityType} · {log.entityId}</span><small>{log.reason}</small><details><summary>View recorded values</summary><pre>{JSON.stringify({ before: log.before, after: log.after }, null, 2)}</pre></details></div></article>)}</div> : <div className="rent-empty"><Activity size={18} /><b>No matching audit records</b></div>}
      <Pagination page={page} pages={data.pagination.pages || 1} total={data.pagination.total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} /></section>}
=======
    {error && <div className="feature-error" role="alert">{error}<button onClick={load}>Try again</button></div>}{loading ? <div className="feature-loading">Loading audit entries…</div> : <section className="panel admin-panel"><div className="panel-header"><div><h2>{data.pagination.total} recorded events</h2><p>Only administrators can view system-wide audit records.</p></div><div className="audit-log-actions"><label>Delete oldest<select aria-label="Number of oldest audit logs to delete" value={oldestCount} disabled={deleting} onChange={(event) => setOldestCount(Number(event.target.value))}><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label><button className="button button-danger" disabled={deleting} onClick={deleteOldest}><Trash2 size={14} />{deleting ? 'Deleting…' : `Delete oldest ${oldestCount}`}</button><button className="button button-danger" disabled={deleting} onClick={deleteAll}><Trash2 size={14} />Delete all</button></div></div>{data.items.length ? <div className="audit-list">{data.items.map((log) => <article className="audit-item" key={log._id}><div className="audit-icon"><ShieldCheck size={16} /></div><div className="audit-copy"><b>{log.action.replaceAll('_', ' ')}</b><span>{date(log.occurredAt)} · {log.actorId?.name || 'Unknown actor'} ({log.actorId?.role || '—'})</span><span>{log.entityType} · {log.entityId}</span><small>{log.reason}</small><details><summary>View recorded values</summary><pre>{JSON.stringify({ before: log.before, after: log.after }, null, 2)}</pre></details></div><button className="audit-delete-button" title="Delete this audit log permanently" aria-label={`Delete audit log ${log.action.replaceAll('_', ' ')} from ${date(log.occurredAt)}`} disabled={deleting} onClick={() => deleteOne(log)}><Trash2 size={15} /></button></article>)}</div> : <div className="rent-empty"><Activity size={18} /><b>No matching audit records</b></div>}
      <Pagination page={page} pages={data.pagination.pages || 1} total={data.pagination.total} pageSize={pageSize} pageSizes={[10, 20, 50]} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} /></section>}
>>>>>>> d7892d2 (job reconcil-due)
  </div>;
}
