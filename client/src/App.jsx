import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import Vault from './pages/Vault';
import Tenders from './pages/Tenders';
import TenderDetail from './pages/TenderDetail';
import Agents from './pages/Agents';
import Usage from './pages/Usage';
import Masters from './pages/Masters';
import ErrorBoundary from './components/ErrorBoundary';

function Private({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-8">Loading…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

// "/" is the public home page for visitors and the dashboard once signed in.
function Root() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-[#120d0a]" />;
  return user ? <Dashboard /> : <Home />;
}

export default function App() {
  return (
    <AuthProvider>
      <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Root />} />
          <Route path="/vault" element={<Private><Vault /></Private>} />
          <Route path="/tenders" element={<Private><Tenders /></Private>} />
          <Route path="/agents" element={<Private><Agents /></Private>} />
          <Route path="/masters" element={<Navigate to="/masters/documents" replace />} />
          <Route path="/masters/:kind" element={<Private><Masters /></Private>} />
          <Route path="/usage" element={<Private><Usage /></Private>} />
          <Route path="/tenders/:id" element={<Private><TenderDetail /></Private>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </ErrorBoundary>
    </AuthProvider>
  );
}
