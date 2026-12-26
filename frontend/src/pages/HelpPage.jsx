import { Activity, BedDouble, Bell, Building2, CreditCard, FileText, LayoutDashboard, SlidersHorizontal, Users } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext.jsx';
import './HelpPage.css';

const ownerFeatures = [
  { title: 'Overview', icon: LayoutDashboard, description: 'A quick summary of your properties and room capacity.', steps: ['Choose properties to include in the summary.', 'Check total beds, occupancy, and available beds.', 'Use sharing type capacity to see where rooms are full or have space.'] },
  { title: 'My properties', icon: Building2, description: 'Set up your hostels and the rooms in each one.', steps: ['Create a property with its name and location.', 'Add rooms and set sharing type, capacity, and rent.', 'Update property or room details when something changes.'] },
  { title: 'Tenants', icon: Users, description: 'Keep tenant contact details and room assignments together.', steps: ['Create a tenant and assign a property, room, joining date, and agreed rent.', 'Use Active stay and Left to find current and previous stays.', 'Open a profile to see stay history, rent periods, and payments. Rejoining starts a separate stay.'] },
  { title: 'Payments', icon: CreditCard, description: 'Understand rent due and record payments received.', steps: ['Each rent row belongs to a billing month and has a due date.', 'Check the paid amount and remaining balance before recording money.', 'Reconcile dues to create missing rent periods and refresh their statuses. Reconciliation also runs automatically every 12 hours.'] },
];

const adminFeatures = [
  { title: 'System overview', icon: LayoutDashboard, description: 'See system-wide property, occupancy, rent, and payment information.', steps: ['Select properties to narrow the summary.', 'Review system capacity and urgent rent information.', 'Use the lists below the summary to inspect overdue dues and payments.'] },
  { title: 'Admin workspace', icon: Building2, description: 'Manage accounts and make supported system corrections.', steps: ['Use the Users tab to create owners and manage accounts.', 'Use Properties to review hostels and rooms, and assign one or more active owners to a hostel.', 'Use Corrections for approved stay financial adjustments.'] },
  { title: 'Properties, tenants, and payments', icon: Users, description: 'The everyday management pages are available to admins too.', steps: ['Review properties and room capacity.', 'Find tenant profiles and their stay history.', 'Review rent periods and recorded payments.'] },
  { title: 'Audit logs', icon: FileText, description: 'Review administrative and business actions.', steps: ['Filter records by action, entity, actor, or date.', 'Open a record to inspect its recorded values.', 'Individual and bulk log deletion is permanent and available only to admins.'] },
];

const commonTips = [
  { title: 'Filters and search', text: 'Use search and filters to narrow a list. Multi-select property, room, and status filters can include more than one choice.' },
  { title: 'Long lists', text: 'At the bottom of a list, choose how many rows to show or move between pages.' },
  { title: 'Notifications', text: 'The bell in the top bar shows account notifications. Open one to read it and go to its related item when available.' },
];

export default function HelpPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const features = isAdmin ? adminFeatures : ownerFeatures;
  return <main className="feature-page help-page">
    <header className="help-page-heading"><span className="eyebrow">{isAdmin ? 'ADMIN GUIDE' : 'OWNER GUIDE'}</span><h1>Help &amp; guide</h1><p>A plain-language guide to what each part of Haven does and how to use it.</p></header>
    <section className="help-start-card"><div className="help-start-mark"><Activity size={20} /></div><div><span className="help-card-kicker">A GOOD PLACE TO START</span><h2>{isAdmin ? 'Review the system, then manage its records.' : 'Set up a property, add rooms, then assign tenants.'}</h2><p>{isAdmin ? 'The overview helps you spot system activity. The admin workspace is where you manage accounts and supported corrections.' : 'Once rooms are ready, tenant profiles keep room assignments, rent, and stay history in one place.'}</p></div></section>
    <section className="help-feature-section"><div className="help-section-heading"><div><span className="eyebrow">PAGES AND FEATURES</span><h2>{isAdmin ? 'Your admin workspace' : 'Your owner workspace'}</h2></div><p>Each page has a focused job. Here is what to look for.</p></div><div className="help-feature-grid">{features.map(({ title, icon: Icon, description, steps }) => <article className="help-feature-card" key={title}><div className="help-feature-icon"><Icon size={18} /></div><div className="help-feature-copy"><h3>{title}</h3><p>{description}</p><ul>{steps.map((step) => <li key={step}>{step}</li>)}</ul></div></article>)}</div></section>
    <section className="help-tips-section"><div className="help-section-heading"><div><span className="eyebrow">EVERYDAY TIPS</span><h2>Small things that help</h2></div></div><div className="help-tips-grid">{commonTips.map(({ title, text }, index) => <article className="help-tip-card" key={title}><span className="help-tip-number">0{index + 1}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}</div></section>
    {!isAdmin && <section className="help-note"><BedDouble size={17} /><p><b>Stay history is kept.</b> When a tenant leaves or rejoins, their previous stay and its financial history remain available on the tenant profile.</p></section>}
    {isAdmin && <section className="help-note"><SlidersHorizontal size={17} /><p><b>Admin actions affect shared records.</b> Check the selected property and record before applying a correction or permanently deleting an audit log.</p></section>}
    <section className="help-notification-note"><Bell size={15} /><span>Theme and notifications are available in the top bar on every page.</span></section>
  </main>;
}
