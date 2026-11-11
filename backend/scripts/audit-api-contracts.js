#!/usr/bin/env node
// Read-only inventory: load Express routers without starting a server or querying a database.
// Source matches identify candidate consumers, not proof of end-to-end correctness.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const express = require('express');
const originalRouter = express.Router;
const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'];
function location() {
  const frame = new Error().stack.split('\n').find(line => line.includes('/backend/src/') && !line.includes('node_modules'));
  const match = frame?.match(/(\/[^()\n]+\/backend\/src\/[^:()]+):(\d+):\d+\)?$/);
  return match ? `${path.relative(root, match[1])}:${match[2]}` : 'unresolved';
}
express.Router = function (...args) {
  const router = originalRouter(...args);
  router.auditEntries = [];
  for (const method of [...methods, 'use']) {
    const original = router[method];
    router[method] = function (first, ...rest) {
      const routePath = typeof first === 'string' || Array.isArray(first) ? first : '';
      const handlers = (routePath ? rest : [first, ...rest]).flat(Infinity);
      router.auditEntries.push({ method, path: routePath, handlers, source: location() });
      return original.apply(this, [first, ...rest]);
    };
  }
  return router;
};
const normalize = value => ('/' + value).replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/';
const rows = [];
function visit(router, prefix, inherited = []) {
  let guards = [...inherited];
  for (const entry of router.auditEntries || []) {
    for (const part of [].concat(entry.path)) {
      const full = normalize(prefix + '/' + part);
      if (entry.method === 'use') {
        for (const handler of entry.handlers) {
          if (handler?.auditEntries) visit(handler, full, guards);
          else guards.push(`${handler?.name || 'inline middleware'} @ ${entry.source}`);
        }
      } else rows.push({ method: entry.method.toUpperCase(), path: full, source: entry.source,
        guards: [...guards, ...entry.handlers.slice(0, -1).map(h => h?.name || 'inline validation/guard')],
        handler: entry.handlers.at(-1)?.name || 'inline/async handler' });
    }
  }
}
visit(require('../src/routes'), '/api/v1');
visit(require('../src/modules/admin/admin.routes'), '/api/admin');
visit(require('../src/routes/whatsapp-webhook.routes'), '/api/webhooks/whatsapp');
for (const route of [{ method: 'GET', path: '/health' }, { method: 'GET', path: '/ready' }])
  rows.push({ ...route, source: 'backend/src/server.js', guards: [], handler: 'liveness/readiness' });
express.Router = originalRouter;

const parser = require(path.join(root, 'frontend/node_modules/@babel/parser'));
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
    const name = path.join(directory, item.name);
    return item.isDirectory() ? files(name) : /\.(jsx?|tsx?)$/.test(name) ? [name] : [];
  });
}
const sources = files(path.join(root, 'frontend/src')).map(file => ({ file: path.relative(root, file), source: fs.readFileSync(file, 'utf8') }));
const calls = [];
function literal(node) {
  if (node?.type === 'StringLiteral') return node.value;
  if (node?.type === 'TemplateLiteral') return node.quasis.map((q, index) => q.value.cooked + (index < node.expressions.length ? ':dynamic' : '')).join('');
  return null;
}
function walk(node, parents, file, source) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' &&
      ['api', 'axios'].includes(node.callee.object?.name) && methods.includes(node.callee.property?.name)) {
    const property = parents.findLast(p => p.type === 'ObjectProperty');
    const variable = parents.findLast(p => p.type === 'VariableDeclarator');
    const wrapper = property && variable ? `${variable.id.name}.${property.key.name || property.key.value}` : null;
    calls.push({ method: node.callee.property.name.toUpperCase(), path: literal(node.arguments[0]),
      expression: source.slice(node.arguments[0]?.start, node.arguments[0]?.end), file, line: node.loc.start.line, wrapper });
  }
  for (const [key, value] of Object.entries(node)) {
    if (['loc', 'start', 'end', 'extra'].includes(key)) continue;
    if (Array.isArray(value)) value.forEach(child => walk(child, [...parents, node], file, source));
    else if (value && typeof value === 'object') walk(value, [...parents, node], file, source);
  }
}
for (const { file, source } of sources) walk(parser.parse(source, { sourceType: 'module', plugins: ['jsx'] }), [], file, source);
const samePath = (a, b) => {
  const aa = normalize(a).split('/'), bb = normalize(b).split('/');
  return aa.length === bb.length && aa.every((part, index) => part === bb[index] || part.startsWith(':') || bb[index].startsWith(':'));
};
const consumersFor = call => {
  if (!call.wrapper) return [`${call.file}:${call.line}`];
  const refs = sources.flatMap(({ file, source }) => source.split('\n').flatMap((line, index) =>
    line.includes(call.wrapper) ? [`${file}:${index + 1}`] : []));
  return refs.length ? refs : [`wrapper only; consumer needs confirmation: ${call.file}:${call.line} (${call.wrapper})`];
};
for (const row of rows) {
  const matches = calls.filter(call => call.path && call.method === row.method && samePath('/api/v1' + call.path, row.path));
  row.callers = [...new Set(matches.flatMap(consumersFor))];
  row.wrapperDefinitions = matches.map(call => `${call.file}:${call.line}${call.wrapper ? ` (${call.wrapper})` : ''}`);
  row.consumerStatus = row.callers.length ? 'Static candidate; runtime verification separate' :
    /webhook/.test(row.path) ? 'External provider callback; fixture tested, live connection unverified' :
    /^\/(health|ready)$/.test(row.path) ? 'Deployment readiness/liveness probe' :
    row.path.startsWith('/api/admin') || row.path === '/api/v1/register' ? 'Compatibility alias; external consumer needs confirmation' :
    'No explicit frontend Axios match; external/legacy consumer needs confirmation';
  const file = row.source.replace(/:\d+$/, '');
  const moduleDir = path.dirname(path.join(root, file));
  row.implementationFiles = file === 'backend/src/server.js' ? [file] : fs.existsSync(path.join(root, file))
    ? files(moduleDir).filter(f => !f.includes('/node_modules/')).map(f => path.relative(root, f)) : [];
  row.runtimeStatus = 'See module and test evidence; static matching does not certify this route';
}
const distinct = [...new Map(rows.map(row => [`${row.method} ${row.path}`, row])).values()];
const unmatchedCalls = calls.filter(call => !call.path || !distinct.some(row => row.method === call.method && samePath('/api/v1' + call.path, row.path)));
const schema = fs.readFileSync(path.join(root, 'backend/prisma/schema.prisma'), 'utf8');
function git(args) {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
const tracked = git(['ls-files', '-z']);
const manifestPath = path.join(root, 'SOURCE_MANIFEST.json');
const report = {
  generatedAt: new Date().toISOString(), commit: git(['rev-parse', 'HEAD']),
  sourceState: 'Files inspected from the working tree; commit identifies HEAD and may precede uncommitted changes.',
  workingTreeModified: tracked === null ? null : Boolean(git(['status', '--porcelain'])),
  scope: 'Express-mounted explicit methods (HEAD implicit in GET and CORS OPTIONS not counted); /uploads blanket denial and Socket.IO are external entry points, not REST methods.',
  counts: { trackedFiles: tracked === null ? null : tracked.split('\0').filter(Boolean).length,
    releaseManifestFiles: fs.existsSync(manifestPath) ? Object.keys(JSON.parse(fs.readFileSync(manifestPath, 'utf8'))).length : null,
    prismaModels: [...schema.matchAll(/^model\s+/gm)].length,
    migrations: fs.readdirSync(path.join(root, 'backend/prisma/migrations')).filter(n => fs.existsSync(path.join(root, 'backend/prisma/migrations', n, 'migration.sql'))).length,
    versionedMethodPaths: distinct.filter(row => row.path.startsWith('/api/v1/')).length,
    allExplicitMethodPaths: distinct.length, frontendAxiosCalls: calls.length, unmatchedFrontendCalls: unmatchedCalls.length },
  routes: distinct, frontendCalls: calls, unmatchedCalls,
};
const destination = path.resolve(process.argv[2] || path.join(root, 'docs/qa/review-2026-11-11'));
fs.mkdirSync(destination, { recursive: true });
fs.writeFileSync(path.join(destination, 'api-inventory.json'), JSON.stringify(report, null, 2) + '\n');
const columns = ['method', 'path', 'source', 'guards', 'handler', 'wrapperDefinitions', 'callers', 'consumerStatus', 'runtimeStatus'];
const cell = value => '"' + String(Array.isArray(value) ? value.join('; ') : value ?? '').replaceAll('"', '""') + '"';
fs.writeFileSync(path.join(destination, 'api-coverage.csv'), [columns.map(cell).join(','), ...distinct.map(row => columns.map(key => cell(row[key])).join(','))].join('\n') + '\n');
console.log(JSON.stringify({ ...report.counts, unmatchedCalls }, null, 2));
require('../src/config/database').$disconnect();
