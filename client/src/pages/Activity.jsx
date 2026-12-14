import { useLocation, useSearchParams } from 'react-router-dom';
import MyTasks from './MyTasks';
import BazaarActivity from '../components/BazaarActivity';

const TABS = [['tasks', 'Tasks'], ['selling', 'Selling'], ['bought', 'Bought']];

export default function Activity() {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const asked = params.get('tab');
  const tab = TABS.some(([k]) => k === asked) ? asked : 'tasks';

  return (
    <div className="wrap page">
      <div className="page-head"><div><h1>My activity</h1></div></div>
      <div className="tabs main-tabs" role="tablist" aria-label="My activity">
        {TABS.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}>{label}</button>
        ))}
      </div>
      {tab === 'tasks' ? <MyTasks /> : <BazaarActivity tab={tab} fresh={state?.fresh} />}
    </div>
  );
}
