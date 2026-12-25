import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, BedDouble, Building2, Clock3, Users } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api.js';
import CheckboxFilter from '../components/common/CheckboxFilter.jsx';

const money = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format((paise || 0) / 100);
const label = (value = '') => value.replaceAll('_', ' ').toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());

function Empty({ children }) {
  return <div className="dashboard-empty"><Clock3 size={16} /><b>{children}</b></div>;
}

function Progress({ value, max, tone = 'blue', label: accessibleLabel }) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  return <div className={`dashboard-progress ${tone}`} role="progressbar" aria-label={accessibleLabel} aria-valuemin="0" aria-valuemax={max} aria-valuenow={value}>
    <span style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
  </div>;
}

export default function DashboardPage() {
  const { firstName } = useOutletContext();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedHostels, setSelectedHostels] = useState([]);
  const [month, setMonth] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(new Date()));

  useEffect(() => {
    setLoading(true);
    setError('');
    api.get('/dashboards/owner', { params: { month, ...(selectedHostels.length ? { hostelIds: selectedHostels.join(',') } : {}) } })
      .then((response) => setData(response.data.data.dashboard))
      .catch((requestError) => setError(getErrorMessage(requestError)))
      .finally(() => setLoading(false));
  }, [month, selectedHostels]);

  if (loading && !data) return <div className="feature-loading">Loading your property dashboard…</div>;
  if (error) return <div className="feature-error" role="alert">{error}<button onClick={() => window.location.reload()}>Try again</button></div>;

  const hostels = data.hostels || [];
  const occupancyPercent = data.totalBeds > 0 ? Math.round((data.occupiedBeds / data.totalBeds) * 100) : 0;
  return <div className="feature-page dashboard-page dashboard-redesign">
    <header className="dashboard-header">
      <div className="dashboard-heading">
        <span className="eyebrow">PROPERTY OVERVIEW <span className="eyebrow-dot" />LIVE SUMMARY</span>
        <h1>{data.overviewHostels?.length === 1 ? data.overviewHostels[0].name : `Welcome back, ${firstName}`}</h1>
        <p>{data.overviewHostels?.length === 1 ? data.overviewHostels[0].city : 'Room capacity and tenant activity across your properties.'}</p>
      </div>
      <div className="dashboard-header-controls">
        {hostels.length > 1 && <div className="dashboard-property-control">
          <CheckboxFilter label="Properties" value={selectedHostels} onChange={setSelectedHostels} options={hostels.map((hostel) => ({ value: hostel._id, label: hostel.name }))} />
        </div>}
        <Link className="button button-secondary" to="/payments">View rent</Link>
        <Link className="button button-secondary" to="/tenants">Manage tenants</Link>
        <Link className="button button-primary" to="/hostels">Manage properties <ArrowRight size={15} /></Link>
      </div>
      {loading && <span className="dashboard-refreshing" role="status">Updating overview…</span>}
    </header>

    <section className="dashboard-kpis" aria-label="Property metrics">
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><BedDouble size={15} />Total beds</div>
        <strong>{data.totalBeds}</strong>
        <small>Across active rooms</small>
      </article>
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><BedDouble size={15} />Occupancy</div>
        <strong>{data.occupiedBeds} <span>/ {data.totalBeds}</span><em>{occupancyPercent}%</em></strong>
        <Progress value={data.occupiedBeds} max={data.totalBeds} label="Bed occupancy" />
      </article>
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><Building2 size={15} />Available beds</div>
        <strong>{data.availableBeds}</strong>
        <small>{data.availableRooms} rooms with availability</small>
      </article>
      <article className="dashboard-kpi">
        <div className="dashboard-kpi-label"><Users size={15} />Active tenants</div>
        <strong>{data.activeTenants}</strong>
        <small>{data.totalRooms} rooms · {data.totalHostels} properties</small>
      </article>
    </section>

    <section className="panel dashboard-panel dashboard-capacity-panel">
        <div className="dashboard-panel-heading"><div><span className="dashboard-section-kicker">ROOM MIX</span><h2>Capacity by sharing</h2><p>Occupied beds in active rooms</p></div></div>
        {data.sharingSummary?.length ? <div className="sharing-capacity-list">{data.sharingSummary.map((item) => {
          const percent = item.totalCapacity > 0 ? Math.round((item.occupiedBeds / item.totalCapacity) * 100) : 0;
          return <article className="sharing-capacity-item" key={item.sharingType}>
            <div className="sharing-capacity-top"><b>{item.sharingType}-sharing</b><span>{item.totalRooms} rooms</span></div>
            <div className="sharing-capacity-count"><strong>{item.occupiedBeds}</strong><span> / {item.totalCapacity} beds</span><b>{percent}%</b></div>
            <Progress value={item.occupiedBeds} max={item.totalCapacity} label={`${item.sharingType}-sharing occupancy`} />
          </article>;
        })}</div> : <Empty>No active rooms configured</Empty>}
    </section>

    <div className="dashboard-footer"><span>Rent dues and balances use verified payments only.</span><span className="footer-spacer" /><span>{data.totalHostels} properties · {data.totalRooms} rooms</span></div>
  </div>;
}
