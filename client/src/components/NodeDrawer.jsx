import { useEffect } from 'react';

const Row = ({ label, children }) => <div><div className="label">{label}</div>{children}</div>;
const Chip = ({ children, tone = 'bg-slate-50 text-slate-700 ring-slate-200' }) => <span className={`rounded-md px-2 py-0.5 font-mono text-xs ring-1 ring-inset ${tone}`}>{children}</span>;

export default function NodeDrawer({ node, state, onClose, onOpenAgent }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  if (!node) return null;
  return (
    <div className="card animate-fade-up space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">{node.name} <code className="ml-1 rounded bg-slate-100 px-1.5 text-xs font-normal text-slate-500">{node.id}</code></h3>
          <div className="mt-1 flex flex-wrap gap-2">
            <span className={`pill ${node.uses_llm ? 'pill-blue' : 'pill-slate'}`}>{node.uses_llm ? 'Gemini node' : 'Rule based node'}</span>
            {node.parallel && <span className="pill pill-amber">runs in parallel</span>}
            {node.in.length > 1 && <span className="pill pill-slate">waits for {node.in.length} nodes (join)</span>}
          </div>
        </div>
        <div className="flex gap-2"><button className="btn-ghost" onClick={() => onOpenAgent(node.agent)}>Open agent card</button><button className="btn-ghost" onClick={onClose}>✕</button></div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Row label="Receives from (edges in)"><div className="flex flex-wrap gap-1.5">{node.in.map((x) => <Chip key={x}>{x}</Chip>)}</div></Row>
        <Row label="Sends to (edges out)"><div className="flex flex-wrap gap-1.5">{node.out.map((x) => <Chip key={x}>{x}</Chip>)}</div></Row>
        <Row label="Reads from graph state"><div className="flex flex-wrap gap-1.5">{node.reads.map((x) => <Chip key={x} tone="bg-sky-50 text-sky-700 ring-sky-200">{x}</Chip>)}</div></Row>
        <Row label="Writes to graph state"><div className="flex flex-wrap gap-1.5">{node.writes.map((x) => <Chip key={x} tone="bg-indigo-50 text-indigo-700 ring-indigo-200">{x}</Chip>)}</div></Row>
        {node.uses_llm && <Row label="Model"><span className="font-mono text-sm">{node.model}</span><span className="ml-2 text-xs text-slate-500">thinking: {node.thinking}</span><div className="text-xs text-slate-500">Output is forced into a zod schema (<code>withStructuredOutput</code>).</div></Row>}
        {node.uses_llm && <Row label="Tools bound (LangChain)">{node.tools.length ? <div className="flex flex-wrap gap-1.5">{node.tools.map((x) => <Chip key={x} tone="bg-emerald-50 text-emerald-700 ring-emerald-200">{x}</Chip>)}</div> : <span className="text-xs text-slate-500">none enabled</span>}</Row>}
      </div>
      {state && <p className="text-xs text-slate-500">Latest run: <b>{state.status}</b>{state.message ? ` · ${state.message}` : ''}{state.tool_calls ? ` · ${state.tool_calls} tool call(s)` : ''}</p>}
      <p className="text-xs text-slate-400">Graph state keys: {node.reads.length + node.writes.length} used by this node. State is shared by all nodes; writes are merged by reducers.</p>
    </div>
  );
}
