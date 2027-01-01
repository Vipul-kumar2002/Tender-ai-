import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import Header from '../components/Header';
import CategoryMaster from '../components/vault/CategoryMaster';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

const INFO = {
  documents: ['Document Master', 'The list of document categories shown in the Category box when you upload a company document. Add the papers your tenders ask for, e.g. GST certificate, PAN card, MSME certificate.'],
  companies: ['Company Master', 'The companies you bid as.'],
};

export default function Masters() {
  const { isAdmin } = useAuth();
  const { kind } = useParams();
  const [cats, setCats] = useState([]);
  const loadCats = useCallback(() => api.get('/vault/document-categories', { params: { all: 1 } }).then((r) => setCats(r.data)), []);
  useEffect(() => { if (isAdmin) loadCats(); }, [isAdmin, loadCats]);
  if (!isAdmin) return <Navigate to="/" replace />;
  if (!INFO[kind]) return <Navigate to="/masters/documents" replace />;
  const [title, help] = INFO[kind];

  return (
    <div className="app-bg min-h-screen lg:pl-64">
      <Header />
      <main className="page mx-auto max-w-6xl space-y-6 p-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Masters</div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="max-w-3xl text-slate-500">{help}</p>
        </div>

        {kind === 'documents' && <CategoryMaster cats={cats} onChanged={loadCats} />}
        {kind === 'companies' && (
          <section className="card animate-fade-up space-y-3 p-6">
            <p className="text-sm text-slate-600">Each company is edited together with its profile, financials, certificates, workforce, projects and documents, so it lives in the Company Vault. Use the company box at the top of the Vault to add, switch or remove a company.</p>
            <Link to="/vault" className="btn inline-flex">Open Company Vault →</Link>
          </section>)}
      </main>
    </div>
  );
}
