// Contracts of functions that `vsc check` cannot prove, checked with generated inputs from VerifyScript.
// Run `pnpm --filter @understand-anything/core build` first, then `node --test verifyscript.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { findCounterexample } from '@verifyscript/core';

// The dashboard and plugin sources import other sources without `.ts`.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.')) {
      const url = new URL(specifier, context.parentURL);
      const source = url.href.endsWith('.js') ? url.href.replace(/\.js$/, '.ts') : `${url.href}.ts`;
      if (!existsSync(fileURLToPath(url)) && existsSync(fileURLToPath(source))) return { url: source, format: 'module-typescript', shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const plugin = new URL('./understand-anything-plugin/', process.env.UA_ROOT ? `file://${process.env.UA_ROOT}/` : import.meta.url);
const load = (file) => import(new URL(file, plugin).href);
const core = await load('packages/core/dist/index.js');
const { deriveContainers } = await load('packages/core/dist/containers.js');
const { detectCommunities } = await load('packages/core/dist/louvain.js');
await core.initializeBlockGrammars();
const { tokenize, tokenizeQuery } = await load('packages/core/dist/search-tokenizer.js');
const { repairElkInput } = await load('packages/dashboard/src/utils/elk-layout.ts');
const { aggregateLayerEdges } = await load('packages/dashboard/src/utils/edgeAggregation.ts');
const { containmentChain } = await load('packages/dashboard/src/utils/containment.ts');
const { computeForceLayout } = await load('packages/dashboard/src/utils/force-layout.ts');
const { normalizeCodeLessons } = await load('packages/dashboard/src/utils/codeLessons.ts');
const { buildDiffContext, formatDiffAnalysis } = await load('src/diff-analyzer.ts');
const { estimateTokens, formatContextForPrompt } = await load('src/context-format.ts');
const { buildChatContext } = await load('src/context-builder.ts');
const { buildExplainContext } = await load('src/explain-builder.ts');
const { buildOnboardingGuide } = await load('src/onboard-builder.ts');

const holds = (name, generate, property, numRuns = 1000) => test(name, () => {
  const failure = findCounterexample(generate, property, { numRuns });
  assert.equal(failure, undefined, failure && `${JSON.stringify(failure.input)} (seed ${failure.seed}, trial ${failure.trial})`);
});
const pick = (i, values) => values[i(0, values.length - 1)];
const list = (i, low, high, make) => Array.from({ length: i(low, high) }, () => make(i));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const distinct = (values) => new Set(values).size === values.length;

const folders = ['src', 'api', 'lib', 'services', 'components', 'models', 'tests', 'docs', 'utils', 'core'];
const path = (i) => [...list(i, 0, 3, (j) => pick(j, folders)), `${pick(i, ['a', 'b', 'index', 'App', 'user'])}.${pick(i, ['ts', 'py', 'md', 'json'])}`].join('/');
const file = (p, extra) => ({ id: `file:${p}`, type: 'file', name: p.split('/').at(-1), filePath: p, summary: 'Reads a file', tags: ['x'], complexity: 'simple', ...extra });
const graph = (i, low = 0, high = 10) => {
  const nodes = [...new Set(list(i, low, high, path))].map((p) => file(p, { complexity: pick(i, ['simple', 'moderate', 'complex']), type: pick(i, ['file', 'file', 'file', 'config']) }));
  for (const n of nodes) n.id = `${n.type}:${n.filePath}`;
  const edges = nodes.length < 2 ? [] : list(i, 0, 14, (j) => ({ source: pick(j, nodes).id, target: pick(j, nodes).id, type: pick(j, ['imports', 'calls', 'related']), direction: 'forward', weight: j(0, 10) / 10 }));
  return { version: '1.0.0', project: { name: 'p', languages: ['typescript'], frameworks: [], description: 'd', analyzedAt: '2026-01-01T00:00:00.000Z', gitCommitHash: 'abc' }, nodes, edges, layers: [], tour: [] };
};
const text = (i, words, low = 0, high = 14, separator = '') => list(i, low, high, (j) => pick(j, words)).join(separator);

// Graph analysis
holds('detectCommunities gives every node one community, numbered from zero', graph, ({ nodes, edges }) => {
  const ids = nodes.map((n) => n.id), found = detectCommunities(ids, edges), used = new Set(found.values());
  return found.size === ids.length && ids.every((id) => found.has(id)) && [...used].every((n) => n >= 0 && n < used.size);
});
holds('deriveContainers puts every node in one container or in `ungrouped`', graph, ({ nodes, edges }) => {
  const { containers, ungrouped } = deriveContainers(nodes, edges);
  return same([...containers.flatMap((c) => c.nodeIds), ...ungrouped].sort(), nodes.map((n) => n.id).sort());
});
holds('detectLayers puts every file node in at most one layer', graph, (g) => {
  const ids = core.detectLayers(g).flatMap((l) => l.nodeIds);
  return distinct(ids) && g.nodes.filter((n) => n.type === 'file').every((n) => ids.includes(n.id));
});
holds('generateHeuristicTour numbers its steps and names existing nodes', graph, (g) => {
  const ids = new Set(g.nodes.map((n) => n.id));
  return core.generateHeuristicTour(g).every((s, n) => s.order === n + 1 && s.nodeIds.length > 0 && s.nodeIds.every((id) => ids.has(id)));
});
holds('validateGraph accepts a valid graph without changing it', (i) => graph(i, 1), (g) => {
  const result = core.validateGraph(structuredClone(g));
  return result.success && result.issues.length === 0 && same(result.data.nodes, g.nodes) && same(result.data.edges, g.edges);
});
holds('validateGraph accepts its own result', (i) => {
  const g = graph(i, 1);
  for (const n of g.nodes) if (i(0, 2) === 0) n.type = pick(i, ['func', 'method', 'FILE', 'doc', 'nonsense']);
  for (const n of g.nodes) if (i(0, 2) === 0) n.complexity = pick(i, ['easy', 'High', 'nonsense', undefined]);
  for (const e of g.edges) if (i(0, 2) === 0) { e.type = pick(i, ['uses', 'extends', 'nonsense']); e.weight = pick(i, [-1, 2, '0.5', undefined]); e.direction = pick(i, ['to', 'both', undefined]); }
  return g;
}, (g) => {
  const first = core.validateGraph(structuredClone(g));
  if (!first.success) return true;
  const second = core.validateGraph(structuredClone(first.data));
  return second.success && second.issues.length === 0 && same(first.data, second.data);
});
holds('normalizeNodeId is idempotent', (i) => ({ id: `${pick(i, ['file:', 'func:', 'class:', 'function:', 'p:file:', ''])}${path(i)}${pick(i, ['', ':run'])}`, type: pick(i, ['file', 'function', 'class']), filePath: 'src/a.ts', name: 'run' }),
  ({ id, ...n }) => { const once = core.normalizeNodeId(id, n); return core.normalizeNodeId(once, n) === once; });
holds('normalizeComplexity gives one of three levels', (i) => ({ value: pick(i, ['simple', ' Low ', 'HIGH', 'intermediate', 'x', '', i(-5, 15), null, undefined, NaN]) }),
  ({ value }) => ['simple', 'moderate', 'complex'].includes(core.normalizeComplexity(value)));
holds('mergeGraphUpdate replaces the nodes of the changed files and leaves no dangling edges', (i) => ({ g: graph(i), n: i(0, 3) }), ({ g, n }) => {
  const changed = g.nodes.slice(0, n), next = changed.map((x) => ({ ...x, summary: 'new' }));
  const merged = core.mergeGraphUpdate(g, changed.map((x) => x.filePath), next, [], 'def'), ids = new Set(merged.nodes.map((x) => x.id));
  return merged.nodes.length === g.nodes.length && distinct(merged.nodes.map((x) => x.id)) && merged.project.gitCommitHash === 'def'
    && merged.edges.every((e) => ids.has(e.source) && ids.has(e.target));
});
holds('compareFingerprints finds no change between equal fingerprints', (i) => ({ name: text(i, ['a', 'b', 'C'], 1, 4), params: list(i, 0, 3, (j) => pick(j, ['a', 'b'])) }), ({ name, params }) => {
  const make = () => core.extractFileFingerprint('a.ts', 'x', { functions: [{ name, params, lineRange: [1, 3] }], classes: [], imports: [], exports: [{ name, lineNumber: 1 }] });
  return core.compareFingerprints(make(), make()).changeLevel === 'NONE';
});
holds('applyLLMLayers puts every file node in one layer', (i) => ({ g: graph(i), layers: list(i, 0, 3, (j) => ({ name: pick(j, ['Api', 'Data', 'Ui']), description: 'd', filePatterns: list(j, 0, 2, (k) => `${pick(k, folders)}/`) })) }), ({ g, layers }) => {
  const ids = core.applyLLMLayers(g, layers).flatMap((l) => l.nodeIds);
  return distinct(ids) && g.nodes.filter((n) => n.type === 'file').every((n) => ids.includes(n.id));
});

// Search
const phrase = (i) => text(i, ['get', 'User', 'ById', ' ', '_', '-', '/', '.', '数据', '注', 'é', 'the', '3', 'HTTP'], 0, 10);
holds('tokenize gives lower-case tokens without white space', (i) => ({ value: phrase(i) }), ({ value }) => tokenize(value).every((t) => t.length > 0 && t === t.toLowerCase() && !/\s/.test(t)));
holds('tokenizeQuery gives each token once', (i) => ({ value: phrase(i) }), ({ value }) => distinct(tokenizeQuery(value)));
holds('SearchEngine gives each node at most once, best first, within the limit', (i) => ({ g: graph(i), query: `${pick(i, folders)} ${pick(i, ['index', 'user', 'file'])}`, limit: i(1, 5) }), ({ g, query, limit }) => {
  const found = new core.SearchEngine(g.nodes).search(query, { limit });
  return found.length <= limit && distinct(found.map((r) => r.nodeId)) && found.every((r, n) => n === 0 || found[n - 1].score <= r.score) && found.every((r) => r.score >= 0 && r.score <= 1);
}, 400);

// Parsers: the line ranges are inside the file
const inside = (ranges, content) => ranges.every(([a, b]) => a >= 1 && a <= b && b <= content.split('\n').length);
const parser = (name, Parser, key, words, wrap = (x) => x) => holds(`${name} keeps its line ranges inside the file`, (i) => ({ content: wrap(text(i, words, 1, 12, '\n'), i) }), ({ content }) =>
  inside((new Parser().analyzeFile('x', content)[key] ?? []).map((x) => x.lineRange), content));
parser('MarkdownParser', core.MarkdownParser, 'sections', ['# A', '## B', '### C', 'text', '', '```', '~~~', '---', '#no']);
parser('TOMLParser', core.TOMLParser, 'sections', ['[a]', '[a.b]', '[[c]]', 'x = 1', '', '# c']);
parser('YAMLConfigParser', core.YAMLConfigParser, 'sections', ['- a', '- b: 1', '# c', '']);
parser('JSONConfigParser', core.JSONConfigParser, 'sections', ['', '// c'], (text, i) => `{\n${list(i, 0, 5, (j) => `"k${j(0, 99)}": ${pick(j, ['1', '{"a": 2}', '[1,\n2]'])}`).join(',\n')}\n}\n${text}`);
parser('EnvParser', core.EnvParser, 'definitions', ['A=1', 'export B=2', '# c', '', 'x']);
parser('DockerfileParser', core.DockerfileParser, 'services', ['FROM node:20 AS build', 'FROM alpine', 'EXPOSE 80', 'RUN a', '# c', '']);
parser('SQLParser', core.SQLParser, 'definitions', ['CREATE TABLE a (\\n  id INT,\\n  n INT\\n);', 'CREATE VIEW v AS\\nSELECT 1;', 'CREATE INDEX i ON a (id);', '-- c', '']);
parser('GraphQLParser', core.GraphQLParser, 'definitions', ['type A {\n  a: Int\n}', 'enum E {\n  X\n}', 'scalar D', '# c', '']);
parser('ProtobufParser', core.ProtobufParser, 'definitions', ['message A {\n  int32 a = 1;\n}', 'enum E {\n  X = 0;\n}', '// c', '']);
parser('TerraformParser', core.TerraformParser, 'resources', ['resource "a" "b" {\n  x = 1\n}', 'variable "v" {\n}', '# c', '']);
parser('MakefileParser', core.MakefileParser, 'steps', ['all: a', '\techo', 'VAR := 1', '.PHONY: all', '', '# c']);
parser('ShellParser', core.ShellParser, 'functions', ['f() {\n  echo\n}', 'function g {\n  ls\n}', '# c', '']);
holds('EnvParser names every assignment once', (i) => ({ names: list(i, 0, 6, (j) => pick(j, ['A', 'B_1', '_c'])) }), ({ names }) =>
  same(new core.EnvParser().analyzeFile('.env', names.map((n) => `${n}=1`).join('\n')).definitions.map((d) => d.name), names));

// Prompts and answers
holds('parseFileAnalysisResponse reads a fenced answer', (i) => ({ summary: text(i, ['a', ' ', '"', '\\', '{', '}', '\n', '`'], 0, 8), fence: i(0, 1) }), ({ summary, fence }) => {
  const json = JSON.stringify({ fileSummary: summary, tags: ['t'], complexity: 'simple', functionSummaries: {}, classSummaries: {} });
  return summary.includes('```') || core.parseFileAnalysisResponse(fence ? `\`\`\`json\n${json}\n\`\`\`` : json)?.fileSummary === summary;
});
holds('parsePluginConfig reads what serializePluginConfig writes for plugins with a language', (i) => ({ plugins: list(i, 0, 3, (j) => ({ name: pick(j, ['a', 'b']), enabled: j(0, 1) === 1, languages: list(j, 1, 2, (k) => pick(k, ['ts', 'py'])) })) }),
  (config) => same(core.parsePluginConfig(core.serializePluginConfig(config)), config));

// Dashboard
const child = (i, depth) => ({ id: pick(i, ['a', 'b', 'c', 'd', 'e', 'f']), ...(i(0, 1) && { width: 10, height: 10 }), ...(depth && i(0, 2) === 0 && { children: list(i, 0, 2, (j) => child(j, depth - 1)) }) });
// ELK needs IDs that are unique in the whole graph.
const once = (children, seen = new Set()) => children.filter((c) => !seen.has(c.id) && seen.add(c.id)).map((c) => (c.children ? { ...c, children: once(c.children, seen) } : c));
holds('repairElkInput keeps only edges between existing nodes', (i) => ({ id: 'root', children: once(list(i, 0, 5, (j) => child(j, 1))), edges: list(i, 0, 5, (j) => ({ id: `e${j(0, 99)}`, sources: [pick(j, ['a', 'b', 'c', 'z'])], targets: [pick(j, ['a', 'b', 'c', 'z'])] })) }), (input) => {
  const ids = new Set(), walk = (children) => children.forEach((c) => { ids.add(c.id); walk(c.children ?? []); });
  const { input: repaired } = repairElkInput(structuredClone(input));
  walk(repaired.children);
  return repaired.edges.every((e) => [...e.sources, ...e.targets].every((id) => ids.has(id)));
});
holds('aggregateLayerEdges counts every edge between two layers once', (i) => { const g = graph(i); g.layers = ['l1', 'l2', 'l3'].map((id) => ({ id, name: id, description: '', nodeIds: [] })); for (const n of g.nodes) pick(i, g.layers).nodeIds.push(n.id); return g; }, (g) => {
  const layerOf = new Map(g.layers.flatMap((l) => l.nodeIds.map((id) => [id, l.id])));
  const crossing = g.edges.filter((e) => layerOf.get(e.source) !== layerOf.get(e.target));
  return aggregateLayerEdges(g).reduce((sum, a) => sum + a.count, 0) === crossing.length;
});
holds('containmentChain starts with the node, visits none twice and respects the depth', (i) => ({ edges: list(i, 0, 8, (j) => ({ source: pick(j, ['a', 'b', 'c', 'd']), target: pick(j, ['a', 'b', 'c', 'd']), type: 'contains' })), depth: i(0, 4) }), ({ edges, depth }) => {
  const chain = containmentChain({ edges }, 'a', depth);
  return chain[0] === 'a' && distinct(chain) && chain.length <= depth + 1;
});
holds('computeForceLayout places every node at a finite point', (i) => { const g = graph(i); return { nodes: g.nodes.map((n) => ({ id: n.id, width: 20, height: 20 })), edges: g.edges }; }, ({ nodes, edges }) => {
  const placed = computeForceLayout(nodes, edges);
  return same(placed.map((p) => p.id), nodes.map((n) => n.id)) && placed.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}, 60);
holds('normalizeCodeLessons accepts its own result', (i) => ({ version: '1', generatedAt: 'x', files: { 'a.ts': { sections: list(i, 0, 3, (j) => ({ title: pick(j, ['t', '']), lineRange: [j(0, 9), j(0, 9)], explanation: 'e' })) } } }), (data) => {
  const once = normalizeCodeLessons(structuredClone(data));
  return once === null || same(normalizeCodeLessons(structuredClone(once)), once);
});

// Plugin source
holds('buildDiffContext splits the changed files into mapped and unmapped ones', (i) => { const g = graph(i); return { g, files: [...new Set([...g.nodes.slice(0, i(0, 3)).map((n) => n.filePath), ...list(i, 0, 2, path)])] }; }, ({ g, files }) => {
  const context = buildDiffContext(g, files), known = new Set(g.nodes.map((n) => n.filePath));
  const changed = new Set(context.changedNodes.map((n) => n.id));
  return same(context.unmappedFiles, files.filter((f) => !known.has(f))) && context.affectedNodes.every((n) => !changed.has(n.id)) && formatDiffAnalysis(context).length > 0;
});
holds('formatContextForPrompt stays within its budget', (i) => ({ g: graph(i, 1), query: pick(i, folders), maxTokens: i(0, 600) }), ({ g, query, maxTokens }) =>
  estimateTokens(formatContextForPrompt(buildChatContext(g, query), { maxTokens })) <= maxTokens, 300);
holds('buildExplainContext finds every file by its path', (i) => graph(i, 1), (g) => g.nodes.every((n) => buildExplainContext(g, n.filePath).targetNode?.filePath === n.filePath), 300);
holds('buildOnboardingGuide names every file', graph, (g) => { const guide = buildOnboardingGuide(g); return g.nodes.every((n) => guide.includes(`\`${n.filePath}\``)); }, 300);

// Preserve the failing properties too. A counterexample is expected until the
// parser changes. Run with UA_ROOT pointing to the original checkout to replay.
function reproduces(name, Parser, file, generate, property) {
  test(name, () => {
    const parser = new Parser();
    const failure = findCounterexample(
      (i) => ({ content: generate(i) }),
      ({ content }) => property(parser.analyzeFile(file, content)),
      { numRuns: 5000 },
    );
    assert.ok(failure, 'No counterexample found. Check whether the bug has been fixed.');
    assert.equal(property(parser.analyzeFile(file, failure.input.content)), false);
  });
}
reproduces('Markdown misses indented ATX headings', core.MarkdownParser, 'x.md',
  (i) => ' '.repeat(i(0, 3)) + '# Title', (r) => r.sections.length === 1);
reproduces('Markdown includes closing hashes in heading text', core.MarkdownParser, 'x.md',
  (i) => '# Title ' + '#'.repeat(i(0, 6)), (r) => r.sections[0].name === 'Title');
reproduces('Dockerfile loses indented stages', core.DockerfileParser, 'Dockerfile',
  (i) => ' '.repeat(i(0, 3)) + 'FROM alpine\nEXPOSE 80', (r) => r.services.length === 1);
reproduces('Dockerfile loses indented port declarations', core.DockerfileParser, 'Dockerfile',
  (i) => 'FROM alpine\n' + ' '.repeat(i(0, 3)) + 'EXPOSE 80', (r) => r.services[0].ports.includes(80));
reproduces('Makefile drops ordinary hidden file targets', core.MakefileParser, 'Makefile',
  (i) => '.stamp' + i(1, 10) + ':\n\ttouch $@', (r) => r.steps.length === 1);
reproduces('TOML truncates a quoted key containing a bracket', core.TOMLParser, 'x.toml',
  (i) => '["a' + ']'.repeat(i(0, 3)) + 'b"]', (r) => r.sections[0].name.endsWith('b"'));

holds('JSONC reports both bounds of a multiline property', (i) => ({
  before: i(0, 30), inside: i(1, 30), newline: pick(i, ['\n', '\r\n', '\r']),
}), ({ before, inside, newline }) => {
  const content = '{' + newline.repeat(before) + '"key":[' + newline.repeat(inside) + '0]}';
  const section = new core.JSONConfigParser().analyzeFile('a.jsonc', content).sections[0];
  return same(section.lineRange, [before + 1, before + inside + 1]);
});
holds('Markdown references count lines from one', (i) => ({ before: i(0, 30), image: i(0, 1) }),
  ({ before, image }) => {
    const content = 'text\n'.repeat(before) + (image ? '!' : '') + '[file](a.md)';
    return new core.MarkdownParser().extractReferences('a.md', content)[0].line === before + 1;
  });
holds('Shell references strip matching quotes', (i) => ({ quote: pick(i, ['', '"', "'"]), file: path(i) }),
  ({ quote, file }) => {
    const refs = new core.ShellParser().extractReferences('a.sh', 'source ' + quote + file + quote);
    return refs.length === 1 && refs[0].target === file;
  });

holds("token estimates are nonnegative and zero exactly on empty text",
  i => list(i, 0, 40, j => pick(j, ["a", " ", "漢", "あ", "é", "😀", "\n"])).join(""),
  text => {
    const count = estimateTokens(text);
    return Number.isInteger(count) && count >= 0 && (count === 0) === (text.length === 0) &&
      count <= text.length;
  });

holds("token estimates round partial ASCII and CJK groups up",
  i => ({ cjk: i(0, 30), ascii: i(0, 30) }),
  ({ cjk, ascii }) => {
    const result = estimateTokens("a".repeat(ascii) + "漢".repeat(cjk));
    const units = 3 * ascii + 8 * cjk;
    return units <= 12 * result && 12 * result < units + 12;
  });
