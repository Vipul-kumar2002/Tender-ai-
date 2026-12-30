import { describe, it, expect } from 'vitest';
import { graph } from '../src/agents/graph.js';
import { GRAPH_DEF } from '../src/agents/graphDef.js';

describe('graph definition', () => {
  it('matches the compiled LangGraph graph', async () => {
    const g = await graph.getGraphAsync();
    const nodes = Object.keys(g.nodes).filter((n) => !n.startsWith('__')).sort();
    expect(nodes).toEqual(GRAPH_DEF.nodes.map((n) => n.id).sort());
    const edge = (e) => `${e.source}>${e.target}`;
    expect(g.edges.map(edge).sort()).toEqual(GRAPH_DEF.edges.map(([a, b]) => `${a}>${b}`).sort());
  });
});
