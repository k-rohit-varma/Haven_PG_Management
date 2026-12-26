import { useEffect, useMemo, useState } from 'react';
import { BedDouble, Building2, Download, Users } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api.js';
import CheckboxFilter from '../components/common/CheckboxFilter.jsx';

const percent = (value, max) => max > 0 ? Math.round((value / max) * 100) : 0;

function Progress({ value, max, accessibleLabel }) {
  return <div className="dashboard-progress" role="progressbar" aria-label={accessibleLabel} aria-valuemin="0" aria-valuemax={max} aria-valuenow={value}>
    <span style={{ width: `${Math.min(100, Math.max(0, percent(value, max)))}%` }} />
  </div>;
}

function Empty({ children }) {
  return <div className="dashboard-empty"><BedDouble size={16} /><b>{children}</b></div>;
}

export default function AdminOverviewPage() {
  const [hostels, setHostels] = useState([]);
  const [selectedHostelIds, setSelectedHostelIds] = useState([]);
  const [summary, setSummary] = useState(null);
  const [roomSummary, setRoomSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    Promise.all([
      api.get('/admin/summary'),
      api.get('/admin/hostels', { params: { page: 1, limit: 100 } }),
    ]).then(([summaryResponse, hostelResponse]) => {
      if (!current) return;
      const items = hostelResponse.data?.data?.items || [];
      const systemSummary = summaryResponse.data?.data?.summary || {};
      setSummary({
        ...systemSummary,
        users: systemSummary.users || 0,
        userRoles: { ADMIN: 0, OWNER: 0, TENANT: 0, ...systemSummary.userRoles },
        hostels: systemSummary.hostels || 0,
        rooms: systemSummary.rooms || 0,
        activeStays: systemSummary.activeStays || 0,
        vacantCapacity: systemSummary.vacantCapacity || 0,
        sharingSummary: systemSummary.sharingSummary || [],
      });
      setHostels(items);
      setSelectedHostelIds((existing) => existing.filter((id) => items.some((hostel) => hostel._id === id)));
    }).catch((requestError) => { if (current) setError(getErrorMessage(requestError)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!hostels.length) {
      setRoomSummary(null);
      setDetailsLoading(false);
      return undefined;
    }
    let current = true;
    setDetailsLoading(true);
    setDetailsError('');
    api.get('/admin/rooms', {
      params: {
        ...(selectedHostelIds.length ? { hostelIds: selectedHostelIds.join(',') } : {}),
        isActive: 'true', page: 1, limit: 1,
      },
    }).then((response) => {
      if (current) {
        const roomData = response.data?.data || {};
        setRoomSummary({
          sharingSummary: roomData.sharingSummary || [],
          summary: roomData.summary || { activeRooms: 0, occupiedBeds: 0, availableBeds: 0 },
        });
      }
    }).catch((requestError) => { if (current) setDetailsError(getErrorMessage(requestError)); })
      .finally(() => { if (current) setDetailsLoading(false); });
    return () => { current = false; };
  }, [hostels, selectedHostelIds]);

  const visibleHostels = useMemo(() => selectedHostelIds.length
    ? hostels.filter((hostel) => selectedHostelIds.includes(hostel._id))
    : hostels, [hostels, selectedHostelIds]);
  const sharingSummary = roomSummary?.sharingSummary?.length
    ? roomSummary.sharingSummary
    : selectedHostelIds.length ? [] : (summary?.sharingSummary || []);
  const totalBeds = sharingSummary.reduce((total, item) => total + (item.totalCapacity || 0), 0);
  const occupiedBeds = roomSummary?.summary?.occupiedBeds ?? sharingSummary.reduce((total, item) => total + (item.occupiedBeds || 0), 0);
  const availableBeds = roomSummary?.summary?.availableBeds ?? sharingSummary.reduce((total, item) => total + (item.availableBeds || 0), 0);
  const selectedHostelName = visibleHostels.length === 1 ? visibleHostels[0].name : 'System overview';

  async function downloadDatabase() {
    setDownloading(true);
    setDownloadError('');
    try {
      const response = await api.get('/admin/database-export', { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `pg-manager-database-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setDownloadError(getErrorMessage(requestError));
    } finally {
      setDownloading(false);
    }
  }

  if (loading && !summary) return <div className="feature-loading">Loading system overview…</div>;
  if (error && !summary) return <div className="feature-error" role="alert">{error}<button onClick={() => window.location.reload()}>Try again</button></div>;
  if (!summary) return null;

  return <div className="feature-page dashboard-page dashboard-redesign admin-overview-page">
    <header className="dashboard-header">
      <div className="dashboard-heading">
        <span className="eyebrow">ADMIN OVERVIEW <span className="eyebrow-dot" />LIVE SUMMARY</span>
        <h1>{selectedHostelName}</h1>
        <p>{visibleHostels.length === 1 ? visibleHostels[0].city : 'User activity and room capacity across the platform.'}</p>
      </div>
      <div className="dashboard-header-controls">
        {hostels.length > 1 && <div className="dashboard-property-control">
          <CheckboxFilter label="Hostels" value={selectedHostelIds} onChange={setSelectedHostelIds} options={hostels.map((hostel) => ({ value: hostel._id, label: hostel.name }))} />
        </div>}
        <button className="button button-primary" onClick={downloadDatabase} disabled={downloading}><Download size={14} />{downloading ? 'Preparing download…' : 'Download database'}</button>
      </div>
    </header>

    {downloadError && <div className="feature-error" role="alert">{downloadError}<button onClick={downloadDatabase}>Try again</button></div>}
    {error && <div className="feature-error" role="alert">{error}</div>}
    {detailsError && <div className="feature-error" role="alert">{detailsError}</div>}

    <section className="dashboard-kpis" aria-label="System metrics">
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><Users size={15} />Registered users</div>
        <strong>{summary.users}</strong>
        <small>{summary.userRoles.OWNER} owners · {summary.userRoles.ADMIN} admins · {summary.userRoles.TENANT} tenants</small>
      </article>
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><BedDouble size={15} />Occupancy</div>
        <strong>{occupiedBeds} <span>/ {totalBeds}</span><em>{percent(occupiedBeds, totalBeds)}%</em></strong>
        <Progress value={occupiedBeds} max={totalBeds} accessibleLabel="Bed occupancy" />
      </article>
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><Building2 size={15} />Available beds</div>
        <strong>{availableBeds}</strong>
        <small>{roomSummary?.summary?.activeRooms ?? sharingSummary.reduce((total, item) => total + (item.totalRooms || 0), 0)} active rooms</small>
      </article>
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><Users size={15} />Active stays</div>
        <strong>{summary.activeStays}</strong>
        <small>{summary.rooms} rooms · {summary.hostels} properties</small>
      </article>
    </section>

    <section className="panel dashboard-panel dashboard-capacity-panel">
      <div className="dashboard-panel-heading"><div><span className="dashboard-section-kicker">ROOM MIX</span><h2>Capacity by sharing</h2><p>Occupied beds in active rooms{visibleHostels.length ? ` · ${visibleHostels.length} ${visibleHostels.length === 1 ? 'property' : 'properties'}` : ''}</p></div></div>
      {sharingSummary.length ? <div className="sharing-capacity-list">{sharingSummary.map((item) => {
        const occupancy = percent(item.occupiedBeds, item.totalCapacity);
        return <article className="sharing-capacity-item" key={item.sharingType}>
          <div className="sharing-capacity-top"><b>{item.sharingType}-sharing</b><span>{item.totalRooms} rooms</span></div>
          <div className="sharing-capacity-count"><strong>{item.occupiedBeds}</strong><span> / {item.totalCapacity} beds</span><b>{occupancy}%</b></div>
          <Progress value={item.occupiedBeds} max={item.totalCapacity} accessibleLabel={`${item.sharingType}-sharing occupancy`} />
        </article>;
      })}</div> : <Empty>{detailsLoading ? 'Loading room capacity…' : 'No active rooms configured'}</Empty>}
    </section>

    <div className="dashboard-footer"><span>System totals include all users and properties.</span><span className="footer-spacer" /><span>{summary.hostels} properties · {summary.rooms} rooms</span></div>
  </div>;
}
