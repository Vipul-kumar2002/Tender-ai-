import { Component } from 'react';

// If a page crashes, show what happened instead of a blank white screen.
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('UI crashed:', error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <div className="max-w-xl rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
          <h1 className="text-xl font-bold text-slate-900">Something went wrong on this page</h1>
          <p className="mt-1 text-sm text-slate-600">The rest of the app is fine. Reload the page, and if it happens again send this message to the developer:</p>
          <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-rose-200">{String(this.state.error?.stack || this.state.error?.message || this.state.error).slice(0, 1200)}</pre>
          <div className="mt-4 flex gap-2"><button className="btn" onClick={() => window.location.reload()}>Reload page</button><a className="btn-ghost" href="/">Go to Dashboard</a></div>
        </div>
      </div>
    );
  }
}
