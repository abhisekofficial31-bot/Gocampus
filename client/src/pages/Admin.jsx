import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import ConfirmButton from '../components/ConfirmButton';
import PhotoViewer from '../components/PhotoViewer';
import Payouts from '../components/Payouts';
import PremiumAdmin from '../components/PremiumAdmin';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { useToast } from '../components/Toast';

export default function Admin() {
  const { user } = useAuth();
  if (!user?.isAdmin) return <Navigate to="/dashboard" replace />;
  return <AdminPage />;
}

function AdminPage() {
  const toast = useToast();
  const [reports, setReports] = useState(null);
  const [viewing, setViewing] = useState(null);

  const load = useCallback(async () => {
    try { setReports((await api.get('/admin/reports')).data.reports); }
    catch (e) { toast(errMsg(e), 'error'); setReports([]); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const act = async (id, action) => {
    try { await api.patch(`/admin/reports/${id}`, { action }); } catch (e) { toast(errMsg(e), 'error'); }
    load();
  };

  return (
    <div className="wrap page">
      <div className="page-head"><div><h1>Moderation</h1><p className="sub">Handle each report within 24 hours.</p></div></div>
      <Link className="panel np-link" to="/admin/peers"><b>Nearby peers dashboard</b><span className="muted">Live online, offline and busy delivery partners</span></Link>
      <Payouts />
      <PremiumAdmin />
      <h2 className="section-title">Reports</h2>
      {reports === null ? <div className="skeleton" /> : reports.length === 0 ? (
        <div className="empty"><h3>No open reports</h3></div>
      ) : reports.map((r) => (
        <div className="panel report-row" key={r._id}>
          <p><strong>{r.reason}</strong></p>
          <p>
            {r.itemId ? `Bazaar: ${r.itemId.title} (${r.itemId.hostel}) ${r.itemId.description}` : r.taskId ? `Gig: ${r.taskId.title} (${r.taskId.location}) ${r.taskId.description}` : 'Already removed'}
          </p>
          {r.itemId?.photoCount > 0 && <button type="button" className="view-image" onClick={() => setViewing(r.itemId)}>👁 view image</button>}
          <p className="muted">Reported: {r.reported?.name} ({r.reported?.email}). By: {r.reporter?.name}</p>
          <div className="chit-actions">
            <ConfirmButton onConfirm={() => act(r._id, 'dismiss')}>Dismiss</ConfirmButton>
            <ConfirmButton onConfirm={() => act(r._id, 'remove')}>Remove post</ConfirmButton>
            <ConfirmButton onConfirm={() => act(r._id, 'ban')}>Suspend user</ConfirmButton>
          </div>
        </div>
      ))}
      {viewing && <PhotoViewer item={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
