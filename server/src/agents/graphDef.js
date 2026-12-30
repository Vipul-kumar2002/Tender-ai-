// Description of the LangGraph pipeline as data (shown on the AI Agents page).
// agents/graph.js builds the real StateGraph; tests/graphDef.test.js checks both stay in sync.
export const GRAPH_DEF = {
  nodes: [
    { id: 'parser', agent: 'parser', reads: ['files'], writes: ['parsedPages'] },
    { id: 'extractEligibility', agent: 'eligibility', reads: ['parsedPages'], writes: ['criteria'] },
    { id: 'extractProofs', agent: 'proofs', reads: ['parsedPages'], writes: ['proofRules'] },
    { id: 'extractSummary', agent: 'summary', reads: ['parsedPages'], writes: ['summary'] },
    { id: 'extractAnnexures', agent: 'annexures', reads: ['parsedPages'], writes: ['annexures'] },
    { id: 'extractKeyFacts', agent: 'keyFacts', reads: ['parsedPages'], writes: ['keyFacts'] },
    { id: 'complianceCheck', agent: 'compliance', reads: ['criteria', 'proofRules', 'tender'], writes: ['compliance'] },
    { id: 'fillAnnexures', agent: 'annexureFill', reads: ['annexures', 'tender'], writes: ['fillPlan', 'outputs'] },
    { id: 'qaAudit', agent: 'qa', reads: ['annexures', 'criteria', 'parsedPages', 'outputs'], writes: ['qaIssues'] },
  ],
  // [from, to]; the five extractors run in parallel and join into complianceCheck
  edges: [
    ['__start__', 'parser'],
    ['parser', 'extractEligibility'], ['parser', 'extractProofs'], ['parser', 'extractAnnexures'], ['parser', 'extractKeyFacts'], ['parser', 'extractSummary'],
    ['extractEligibility', 'complianceCheck'], ['extractProofs', 'complianceCheck'], ['extractAnnexures', 'complianceCheck'], ['extractKeyFacts', 'complianceCheck'], ['extractSummary', 'complianceCheck'],
    ['complianceCheck', 'fillAnnexures'], ['fillAnnexures', 'qaAudit'], ['qaAudit', '__end__'],
  ],
  state: ['tenderId', 'runId', 'tender', 'files', 'parsedPages', 'criteria', 'proofRules', 'annexures', 'keyFacts', 'summary', 'compliance', 'fillPlan', 'outputs', 'qaIssues', 'errors'],
};
