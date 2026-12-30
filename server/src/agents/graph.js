import { StateGraph, START, END } from '@langchain/langgraph';
import { State } from './state.js';
import { parserNode } from './parser.js';
import { eligibilityNode } from './extractors/eligibility.js';
import { proofsNode } from './extractors/proofs.js';
import { annexuresNode } from './extractors/annexures.js';
import { keyFactsNode } from './extractors/keyFacts.js';
import { briefNode } from './extractors/brief.js';
import { complianceNode } from './compliance.js';
import { annexureFillNode } from './annexureFill.js';
import { qaNode } from './qa.js';
import { append } from '../services/progress.js';

const mark = (runId, node, status) => append(runId, { node, status });

const wrap = (name, fn) => async (state) => {
  await mark(state.runId, name, 'running');
  try {
    const out = await fn(state);
    await mark(state.runId, name, 'done');
    return out;
  } catch (e) {
    await mark(state.runId, name, 'failed');
    throw e;
  }
};

const N = {
  parser: ['parser', parserNode], extractEligibility: ['eligibility', eligibilityNode], extractProofs: ['proofs', proofsNode],
  extractSummary: ['summary', briefNode], extractAnnexures: ['annexures', annexuresNode], extractKeyFacts: ['keyFacts', keyFactsNode], complianceCheck: ['compliance', complianceNode],
  fillAnnexures: ['annexureFill', annexureFillNode], qaAudit: ['qa', qaNode],
};
const nodes = (...names) => names.reduce((g, n) => g.addNode(n, wrap(N[n][0], N[n][1])), new StateGraph(State));

// Step 1 of a run: read the tender, find the eligibility rules and check them against the Vault. Then it stops
// so the user can see match / mismatch before any money is spent on the annexures.
export const checkGraph = nodes('parser', 'extractEligibility', 'extractProofs', 'extractSummary', 'complianceCheck')
  .addEdge(START, 'parser')
  .addEdge('parser', 'extractEligibility')
  .addEdge('parser', 'extractProofs')
  .addEdge('parser', 'extractSummary')
  .addEdge(['extractEligibility', 'extractProofs'], 'complianceCheck')
  .addEdge('complianceCheck', END)
  .addEdge('extractSummary', END)
  .compile();

// Step 2 (after the user says continue): annexures + key facts, auto-fill, QA (the summary was done in step 1). The eligibility results are passed in.
export const fillGraph = new StateGraph(State)
  .addNode('loadPages', async (state) => parserNode(state))
  .addNode('extractAnnexures', wrap('annexures', annexuresNode))
  .addNode('extractKeyFacts', wrap('keyFacts', keyFactsNode))
  .addNode('fillAnnexures', wrap('annexureFill', annexureFillNode))
  .addNode('qaAudit', wrap('qa', qaNode))
  .addEdge(START, 'loadPages')
  .addEdge('loadPages', 'extractAnnexures')
  .addEdge('loadPages', 'extractKeyFacts')
  .addEdge(['extractAnnexures', 'extractKeyFacts'], 'fillAnnexures')
  .addEdge('fillAnnexures', 'qaAudit')
  .addEdge('qaAudit', END)
  .compile();

// The whole pipeline in one go (kept for tests / tools).
export const graph = nodes(...Object.keys(N))
  .addEdge(START, 'parser')
  .addEdge('parser', 'extractEligibility')
  .addEdge('parser', 'extractProofs')
  .addEdge('parser', 'extractAnnexures')
  .addEdge('parser', 'extractKeyFacts')
  .addEdge('parser', 'extractSummary')
  .addEdge(['extractEligibility', 'extractProofs', 'extractAnnexures', 'extractKeyFacts', 'extractSummary'], 'complianceCheck')
  .addEdge('complianceCheck', 'fillAnnexures')
  .addEdge('fillAnnexures', 'qaAudit')
  .addEdge('qaAudit', END)
  .compile();
