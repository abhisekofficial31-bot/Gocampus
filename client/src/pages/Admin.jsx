import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import ConfirmButton from '../components/ConfirmButton';
import { useToast } from '../components/Toast';

export default function Admin() {
  const toast = useToast();
  const [reports, setReports] = useState(null);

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
      {reports === null ? <div className="skeleton" /> : reports.length === 0 ? (
        <div className="empty"><h3>No open reports</h3></div>
      ) : reports.map((r) => (
        <div className="panel report-row" key={r._id}>
          <p><strong>{r.reason}</strong></p>
          <p>Task: {r.taskId ? `${r.taskId.title} (${r.taskId.location}) ${r.taskId.description}` : 'already removed'}</p>
          <p className="muted">Reported: {r.reported?.name} ({r.reported?.email}). By: {r.reporter?.name}</p>
          <div className="chit-actions">
            <ConfirmButton onConfirm={() => act(r._id, 'dismiss')}>Dismiss</ConfirmButton>
            <ConfirmButton onConfirm={() => act(r._id, 'remove')}>Remove task</ConfirmButton>
            <ConfirmButton onConfirm={() => act(r._id, 'ban')}>Suspend user</ConfirmButton>
          </div>
        </div>
      ))}
    </div>
  );
}
