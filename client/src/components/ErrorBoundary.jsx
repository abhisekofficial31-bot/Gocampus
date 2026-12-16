import { Component } from 'react';

// If a screen crashes, show a message instead of a blank page
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="wrap page" style={{ textAlign: 'center', paddingTop: 60 }}>
        <h2>Something went wrong</h2>
        <p>Please reload the page.</p>
        <p><small>{String(this.state.error?.message || this.state.error)}</small></p>
        <button className="btn btn-primary" onClick={() => { localStorage.removeItem('token'); location.href = '/'; }}>Reload</button>
      </div>
    );
  }
}
