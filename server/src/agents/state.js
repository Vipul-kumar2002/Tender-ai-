import { Annotation } from '@langchain/langgraph';

const last = (a, b) => (b === undefined ? a : b);
const concat = (a, b) => (a || []).concat(b || []);

export const State = Annotation.Root({
  tenderId: Annotation({ reducer: last, default: () => null }),
  runId: Annotation({ reducer: last, default: () => null }),
  tender: Annotation({ reducer: last, default: () => null }),
  files: Annotation({ reducer: last, default: () => [] }),
  parsedPages: Annotation({ reducer: last, default: () => [] }),
  criteria: Annotation({ reducer: last, default: () => [] }),
  proofRules: Annotation({ reducer: last, default: () => [] }),
  annexures: Annotation({ reducer: last, default: () => [] }),
  keyFacts: Annotation({ reducer: last, default: () => [] }),
  summary: Annotation({ reducer: last, default: () => null }),
  brief: Annotation({ reducer: last, default: () => null }),
  compliance: Annotation({ reducer: last, default: () => [] }),
  fillPlan: Annotation({ reducer: last, default: () => null }),
  outputs: Annotation({ reducer: last, default: () => [] }),
  qaIssues: Annotation({ reducer: last, default: () => [] }),
  errors: Annotation({ reducer: concat, default: () => [] }),
});
