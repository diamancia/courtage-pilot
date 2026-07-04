// courtage-pilot — genere un tableau de bord HTML autonome a partir du pipeline
// tournant en local (offline) sur les fixtures + configs. Aucune infra requise.
// Lancer : npm run report  -> ecrit reports/dashboard.html
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadAppConfig, loadRoutingMatrix, loadProduits, loadDepartements, loadCaps } from '../config/index.js';
import { computeGeste, type GesteInput } from '../gestes/engine.js';
import { Router } from '../routing/router.js';
import { StubClassifier } from '../classification/stub-classifier.js';
import { processEmail, type Pipeline } from '../pipeline/process-email.js';
import { SAMPLE_EMAILS } from '../fixtures/sample-emails.js';
import type { ProcessedEmail } from '../domain/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..', '..');

interface Row {
  subject: string;
  attendu: string;
  type: string;
  sousType: string | null;
  confiance: number;
  statut: string;
  departement: string | null;
  delai: number | null;
  ok: boolean;
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function countBy<T>(items: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return m;
}

async function main(): Promise<void> {
  const cfg = loadAppConfig();
  const pipeline: Pipeline = {
    classifier: new StubClassifier(),
    router: new Router(loadRoutingMatrix()),
    confidenceThreshold: cfg.confidenceThreshold,
  };

  const processed: ProcessedEmail[] = [];
  for (const s of SAMPLE_EMAILS) processed.push(await processEmail(s, pipeline));

  const rows: Row[] = processed.map((p, i) => ({
    subject: SAMPLE_EMAILS[i]!.subject,
    attendu: SAMPLE_EMAILS[i]!.expectedType,
    type: p.classification.type,
    sousType: p.classification.sousType,
    confiance: p.classification.confiance,
    statut: p.statut,
    departement: p.routing?.departement ?? null,
    delai: p.routing?.delaiCibleJours ?? null,
    ok: p.classification.type === SAMPLE_EMAILS[i]!.expectedType,
  }));

  const total = rows.length;
  const correct = rows.filter((r) => r.ok).length;
  const traites = rows.filter((r) => r.statut === 'traite').length;
  const enRevue = rows.filter((r) => r.statut === 'pending_review').length;
  const typeCounts = countBy(rows, (r) => r.type);
  const deptCounts = countBy(rows.filter((r) => r.departement), (r) => r.departement!);

  const produits = loadProduits();
  const branches = Object.entries(produits.branches).map(([k, b]) => ({
    key: k,
    label: b.label,
    n: b.produits.length,
  }));
  const nbProduits = branches.reduce((s, b) => s + b.n, 0);

  const departements = loadDepartements().departements;
  const nbDeptMetier = departements.filter((d) => d.categorie === 'metier').length;

  // Pool destinataires pilote (si genere)
  let poolTotal = 0;
  let poolFictifs = 0;
  const poolPath = join(projectRoot, 'refs', 'emails_pilote.txt');
  if (existsSync(poolPath)) {
    const lines = readFileSync(poolPath, 'utf-8').split('\n').map((l) => l.trim()).filter(Boolean);
    poolTotal = lines.length;
    poolFictifs = lines.filter((l) => l.endsWith('@pilote.test')).length;
  }

  // Demo moteur gestes commerciaux
  const caps = loadCaps();
  const gesteScenarios: { label: string; input: GesteInput }[] = [
    { label: 'Auto K2 — geste modéré', input: { classementK: 'K2', branche: 'auto', primeNette: 10000, montantDemande: 800 } },
    { label: 'Auto K1 — prime élevée', input: { classementK: 'K1', branche: 'auto', primeNette: 50000, montantDemande: 2500 } },
    { label: 'MRP K1 — dépassement', input: { classementK: 'K1', branche: 'mrp', primeNette: 1000, montantDemande: 300 } },
    { label: 'Nouveau client auto full option', input: { branche: 'auto', primeNette: 8000, nouveauClient: true, fullOptionEntree: true, montantDemande: 400 } },
  ];
  const gestes = gesteScenarios.map((s) => ({ label: s.label, input: s.input, d: computeGeste(s.input, caps) }));

  const content = render({
    total,
    correct,
    traites,
    enRevue,
    seuil: cfg.confidenceThreshold,
    rows,
    typeCounts,
    deptCounts,
    branches,
    nbProduits,
    nbDept: departements.length,
    nbDeptMetier,
    poolTotal,
    poolFictifs,
    gestes,
  });

  const outDir = join(projectRoot, 'reports');
  mkdirSync(outDir, { recursive: true });
  const fullFile = join(outDir, 'dashboard.html');
  const fragFile = join(outDir, 'dashboard.artifact.html');
  writeFileSync(fullFile, fullDocument(content), 'utf-8');
  writeFileSync(fragFile, content, 'utf-8');
  console.log(`[report] complet (local)  : ${fullFile}`);
  console.log(`[report] fragment Artifact : ${fragFile}`);
  console.log(`[report] ${total} flux, ${correct}/${total} classes, ${enRevue} en revue`);
}

interface RenderData {
  total: number;
  correct: number;
  traites: number;
  enRevue: number;
  seuil: number;
  rows: Row[];
  typeCounts: Map<string, number>;
  deptCounts: Map<string, number>;
  branches: { key: string; label: string; n: number }[];
  nbProduits: number;
  nbDept: number;
  nbDeptMetier: number;
  poolTotal: number;
  poolFictifs: number;
  gestes: { label: string; input: GesteInput; d: ReturnType<typeof computeGeste> }[];
}

function bars(entries: [string, number][], accentVar: string): string {
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(
      ([label, v]) => `
      <div class="bar-row">
        <div class="bar-label">${esc(label)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / max) * 100}%;background:${accentVar}"></div></div>
        <div class="bar-val">${v}</div>
      </div>`,
    )
    .join('');
}

function render(d: RenderData): string {
  const pct = Math.round((d.correct / d.total) * 100);
  const statutPill = (s: string) =>
    s === 'traite'
      ? '<span class="pill pill-ok">traité</span>'
      : '<span class="pill pill-warn">en revue</span>';

  const rowsHtml = d.rows
    .map(
      (r) => `
      <tr>
        <td class="obj">${esc(r.subject)}</td>
        <td><code>${esc(r.type)}</code>${r.sousType ? ` <span class="sub">/ ${esc(r.sousType)}</span>` : ''}
            ${r.ok ? '' : ' <span class="pill pill-crit" title="attendu : ' + esc(r.attendu) + '">écart</span>'}</td>
        <td class="num">${r.confiance.toFixed(2)}</td>
        <td>${statutPill(r.statut)}</td>
        <td>${r.departement ? '<code>' + esc(r.departement) + '</code>' : '—'}</td>
        <td class="num">${r.delai ?? '—'}</td>
      </tr>`,
    )
    .join('');

  const nf = (n: number) => n.toLocaleString('fr-FR');
  const gestePill = (s: string) =>
    s === 'auto_valide'
      ? '<span class="pill pill-ok">auto-validé</span>'
      : '<span class="pill pill-warn">à valider</span>';
  const gestesHtml = d.gestes
    .map(
      (g) => `
      <tr>
        <td class="obj">${esc(g.label)}</td>
        <td><code>${esc(g.input.branche)}</code>${g.input.classementK ? ' <span class="sub">' + esc(g.input.classementK) + '</span>' : ''}</td>
        <td class="num">${nf(g.input.primeNette)}</td>
        <td class="num">${nf(g.input.montantDemande)}</td>
        <td class="num">${g.d.forfaitApplique ? nf(g.d.plafondFinal) + ' <span class="sub">forfait</span>' : nf(g.d.plafondFinal)}</td>
        <td class="num">${g.d.depassement > 0 ? '<span style="color:var(--warn)">+' + nf(g.d.depassement) + '</span>' : '—'}</td>
        <td>${gestePill(g.d.statut)}</td>
      </tr>`,
    )
    .join('');
  const gestesAValider = d.gestes.filter((g) => g.d.statut === 'en_attente_validation').length;

  const branchesHtml = d.branches
    .map(
      (b) => `<div class="chip"><span class="chip-label">${esc(b.label)}</span><span class="chip-n">${b.n}</span></div>`,
    )
    .join('');

  return `<style>
  :root{
    --bg:#f4f6f7; --panel:#ffffff; --panel-2:#eef2f3; --line:#dbe4e6;
    --ink:#0e1a1f; --muted:#57696f; --accent:#0e7c72; --accent-soft:#0e7c7222;
    --ok:#1c7a44; --ok-soft:#1c7a4420; --warn:#a75c0c; --warn-soft:#a75c0c20;
    --crit:#b3261e; --crit-soft:#b3261e18;
    --font:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
    --mono:ui-monospace,"Cascadia Code","SF Mono",Menlo,Consolas,monospace;
  }
  @media (prefers-color-scheme:dark){
    :root{
      --bg:#0b1315; --panel:#111e21; --panel-2:#0d181b; --line:#1e2e33;
      --ink:#e7eef0; --muted:#8ba1a7; --accent:#2bb3a3; --accent-soft:#2bb3a322;
      --ok:#3fbf6f; --ok-soft:#3fbf6f22; --warn:#e0a44a; --warn-soft:#e0a44a22;
      --crit:#e5675e; --crit-soft:#e5675e22;
    }
  }
  :root[data-theme="light"]{
    --bg:#f4f6f7; --panel:#ffffff; --panel-2:#eef2f3; --line:#dbe4e6;
    --ink:#0e1a1f; --muted:#57696f; --accent:#0e7c72; --accent-soft:#0e7c7222;
    --ok:#1c7a44; --ok-soft:#1c7a4420; --warn:#a75c0c; --warn-soft:#a75c0c20;
    --crit:#b3261e; --crit-soft:#b3261e18;
  }
  :root[data-theme="dark"]{
    --bg:#0b1315; --panel:#111e21; --panel-2:#0d181b; --line:#1e2e33;
    --ink:#e7eef0; --muted:#8ba1a7; --accent:#2bb3a3; --accent-soft:#2bb3a322;
    --ok:#3fbf6f; --ok-soft:#3fbf6f22; --warn:#e0a44a; --warn-soft:#e0a44a22;
    --crit:#e5675e; --crit-soft:#e5675e22;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--font);
    line-height:1.5;-webkit-font-smoothing:antialiased}
  .wrap{max-width:1080px;margin:0 auto;padding:32px 20px 64px}
  header.top{display:flex;flex-wrap:wrap;align-items:flex-end;gap:16px;justify-content:space-between;
    padding-bottom:20px;border-bottom:1px solid var(--line);margin-bottom:28px}
  .brand{font-size:22px;font-weight:700;letter-spacing:-.02em}
  .brand .dot{color:var(--accent)}
  .sub-title{color:var(--muted);font-size:14px;margin-top:2px}
  .tag{font-size:12px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;
    color:var(--accent);background:var(--accent-soft);border:1px solid var(--accent);
    padding:4px 10px;border-radius:999px}
  h2{font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;
    color:var(--muted);margin:36px 0 14px}
  .grid-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}
  .kpi{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px 18px}
  .kpi .n{font-size:30px;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
  .kpi .l{font-size:12.5px;color:var(--muted);margin-top:2px}
  .kpi .hint{font-size:11.5px;color:var(--muted);margin-top:6px}
  .kpi.accent .n{color:var(--accent)}
  .kpi.ok .n{color:var(--ok)} .kpi.warn .n{color:var(--warn)}
  .panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden}
  .table-scroll{overflow-x:auto}
  table{width:100%;border-collapse:collapse;font-size:13.5px;min-width:620px}
  th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--line);vertical-align:top}
  th{font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600}
  tr:last-child td{border-bottom:none}
  td.obj{max-width:320px;color:var(--ink)}
  td.num{text-align:right;font-variant-numeric:tabular-nums;color:var(--muted)}
  code{font-family:var(--mono);font-size:12px;background:var(--panel-2);padding:1px 6px;border-radius:5px}
  .sub{color:var(--muted);font-size:12px}
  .pill{display:inline-block;font-size:11.5px;font-weight:600;padding:2px 9px;border-radius:999px;white-space:nowrap}
  .pill-ok{color:var(--ok);background:var(--ok-soft)}
  .pill-warn{color:var(--warn);background:var(--warn-soft)}
  .pill-crit{color:var(--crit);background:var(--crit-soft)}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:18px}
  @media (max-width:760px){.two{grid-template-columns:1fr}}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px}
  .card h3{margin:0 0 14px;font-size:14px;font-weight:650}
  .bar-row{display:grid;grid-template-columns:130px 1fr 32px;align-items:center;gap:10px;margin:9px 0}
  .bar-label{font-size:12.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bar-track{height:9px;background:var(--panel-2);border-radius:6px;overflow:hidden}
  .bar-fill{height:100%;border-radius:6px;min-width:3px}
  .bar-val{font-size:12.5px;text-align:right;font-variant-numeric:tabular-nums;color:var(--muted)}
  .chips{display:flex;flex-wrap:wrap;gap:9px}
  .chip{display:flex;align-items:center;gap:8px;background:var(--panel-2);border:1px solid var(--line);
    border-radius:9px;padding:7px 11px;font-size:13px}
  .chip-n{font-weight:700;color:var(--accent);font-variant-numeric:tabular-nums}
  .note{font-size:12.5px;color:var(--muted);margin-top:10px}
  .note b{color:var(--ink);font-weight:600}
  footer{margin-top:40px;padding-top:20px;border-top:1px solid var(--line);
    color:var(--muted);font-size:12.5px}
  footer code{font-size:11.5px}
  .lead{font-size:14px;color:var(--muted);max-width:64ch;margin:0 0 4px}
</style>
<div class="wrap">
  <header class="top">
    <div>
      <div class="brand">courtage<span class="dot">·</span>pilot</div>
      <div class="sub-title">Tableau de bord pilote — supervision d'un réseau d'intermédiaires d'assurance</div>
    </div>
    <div class="tag">démo · données de test</div>
  </header>

  <p class="lead">Aperçu du pipeline tournant en local : qualification IA des mails, seuil de confiance,
  et routage vers le département compétent — sans base de données ni envoi réel.</p>

  <h2>Vue d'ensemble</h2>
  <div class="grid-kpi">
    <div class="kpi accent"><div class="n">${d.total}</div><div class="l">Flux qualifiés</div><div class="hint">emails de test</div></div>
    <div class="kpi ok"><div class="n">${pct}<span style="font-size:18px">%</span></div><div class="l">Classification correcte</div><div class="hint">${d.correct}/${d.total} vs attendu</div></div>
    <div class="kpi warn"><div class="n">${d.enRevue}</div><div class="l">En revue humaine</div><div class="hint">seuil confiance ${d.seuil}</div></div>
    <div class="kpi"><div class="n">${d.nbDept}</div><div class="l">Départements</div><div class="hint">${d.nbDeptMetier} métier · ${d.nbDept - d.nbDeptMetier} transverses</div></div>
    <div class="kpi"><div class="n">${d.branches.length}</div><div class="l">Branches produit</div><div class="hint">${d.nbProduits} produits</div></div>
    ${d.poolTotal ? `<div class="kpi"><div class="n">${d.poolTotal}</div><div class="l">Destinataires pilote</div><div class="hint">${d.poolTotal - d.poolFictifs} réels · ${d.poolFictifs} fictifs</div></div>` : ''}
  </div>

  <h2>Flux qualifiés &amp; routage</h2>
  <div class="panel"><div class="table-scroll">
    <table>
      <thead><tr><th>Objet</th><th>Type détecté</th><th>Conf.</th><th>Statut</th><th>Département</th><th>SLA (j)</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div></div>

  <h2>Répartitions</h2>
  <div class="two">
    <div class="card">
      <h3>Par type détecté</h3>
      ${bars([...d.typeCounts.entries()], 'var(--accent)')}
    </div>
    <div class="card">
      <h3>Par département routé</h3>
      ${bars([...d.deptCounts.entries()], 'var(--ok)')}
    </div>
  </div>

  <h2>Gestes commerciaux — plafonds &amp; validation</h2>
  <div class="panel"><div class="table-scroll">
    <table>
      <thead><tr><th>Scénario</th><th>Branche</th><th>Prime nette</th><th>Demandé</th><th>Plafond</th><th>Dépass.</th><th>Décision</th></tr></thead>
      <tbody>${gestesHtml}</tbody>
    </table>
  </div></div>
  <p class="note" style="margin-top:10px">Barème K1/K2/K3 + bonus fidélité, plafonné par branche (Auto = min 10 % / 2000 DH · MRP = 25 % · RC = 8 %),
  forfait 400 DH pour un nouveau client auto full option — depuis <b>config/caps.json</b>.
  ${gestesAValider} scénario(s) sur ${d.gestes.length} nécessite(nt) une validation hiérarchique.</p>

  <h2>Taxonomie produits (éditable)</h2>
  <div class="card">
    <div class="chips">${branchesHtml}</div>
    <div class="note">${d.branches.length} branches, ${d.nbProduits} produits — issus de <b>config/produits.json</b>,
    déduits des services de la compagnie. Extensible au fil de l'eau.</div>
  </div>

  <footer>
    Généré par <code>npm run report</code> — pipeline offline sur ${d.total} mails fixtures
    (classifieur heuristique de démo ; en production : API Claude, sortie JSON stricte).
    Aucune écriture en base, aucun email envoyé. Prochaine étape : brancher Postgres + Redis
    pour persister et router en réel (règles éditables sans redéploiement).
  </footer>
</div>`;
}

/** Enveloppe le contenu (style + markup) dans un document HTML complet, pour ouverture locale. */
function fullDocument(content: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>courtage-pilot — tableau de bord</title>
</head>
<body>
${content}
</body>
</html>`;
}

main().catch((err) => {
  console.error('[report] erreur :', err);
  process.exit(1);
});
