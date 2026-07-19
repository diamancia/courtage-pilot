'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { BRANCHES, ORIGINES, CLASSIF_TYPE_OPTIONS, ORIGINE_FLUX_OPTIONS } from '@/lib/products';
import { qualifierParMotsCles, estCritique } from '@/lib/keywords';
import { formaterMail } from '@/lib/mail-template';
import type { RoutageResolu } from '@/lib/routing';
import type { Proposition } from '@/lib/qualify';
import { analyserAction, previewRoutageAction, enregistrerInjection } from './actions';

type CompagnieOpt = { id: string; code: string; nom: string };

export function InjectionForm({
  cabinetNom,
  claudeDispo,
  compagnies,
}: {
  cabinetNom: string;
  claudeDispo: boolean;
  compagnies: CompagnieOpt[];
}) {
  const [objet, setObjet] = useState('');
  const [corps, setCorps] = useState('');
  const [moteur, setMoteur] = useState<'mots-cles' | 'claude'>('mots-cles');
  const [compagnieId, setCompagnieId] = useState('');
  const [origineFlux, setOrigineFlux] = useState('client');

  // Corrections manuelles (priment sur la proposition auto).
  const [overrideType, setOverrideType] = useState<string | null>(null);
  const [overrideSousType, setOverrideSousType] = useState<string | null>(null);
  // Proposition Claude (si le moteur Claude a été lancé).
  const [claudeProp, setClaudeProp] = useState<Proposition | null>(null);
  const [source, setSource] = useState<'mots-cles' | 'claude'>('mots-cles');

  const [routage, setRoutage] = useState<RoutageResolu | null>(null);
  const [montantSinistre, setMontantSinistre] = useState('');
  const [numeroReference, setNumeroReference] = useState('');
  const [montantGeste, setMontantGeste] = useState('');
  const [clientNom, setClientNom] = useState('');
  const [origine, setOrigine] = useState('');
  const [commentaire, setCommentaire] = useState('');

  const [analysing, startAnalyse] = useTransition();
  const [routing, startRouting] = useTransition();

  const hasText = objet.trim().length > 0 || corps.trim().length > 0;

  // Qualification EN DIRECT par mots-clés (recalculée à chaque frappe).
  const kw = useMemo(() => qualifierParMotsCles(objet, corps), [objet, corps]);

  // Proposition de base = Claude si lancé, sinon le live mots-clés.
  const base =
    source === 'claude' && claudeProp
      ? { type: claudeProp.type as string, sousType: claudeProp.sousType, confiance: claudeProp.confiance, justification: claudeProp.justification, moteur: 'claude' as const, repli: claudeProp.repli }
      : { type: kw.type, sousType: kw.sousType, confiance: kw.confiance, justification: kw.justification, moteur: 'mots-cles' as const, repli: false };

  // Valeurs effectives (correction manuelle prioritaire).
  const type = overrideType ?? base.type;
  const sousType = overrideSousType ?? base.sousType ?? '';
  const critique = estCritique(type);
  // Un choix humain = confiance pleine ; sinon celle de la proposition.
  const confiance = overrideType ? 1 : base.confiance;
  const faibleConfiance = confiance < 0.8;

  // Routage recalculé (débouncé) à chaque changement de type/produit.
  useEffect(() => {
    if (!hasText) return;
    let vivant = true;
    const id = setTimeout(() => {
      startRouting(async () => {
        const r = await previewRoutageAction(type, sousType || null, compagnieId || null);
        if (vivant) setRoutage(r);
      });
    }, 350);
    return () => {
      vivant = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, sousType, compagnieId, hasText]);

  function analyserClaude() {
    startAnalyse(async () => {
      const res = await analyserAction(objet, corps, 'claude', compagnieId || null);
      setClaudeProp(res.proposition);
      setSource('claude');
      setOverrideType(null);
      setOverrideSousType(null);
      setRoutage(res.routage);
    });
  }

  const mail = formaterMail({
    type,
    sousType: sousType || null,
    objet,
    corps,
    champs: { montantSinistre, numeroReference, montantGeste, clientNom },
    commentaire,
    cabinetNom,
    departementNom: routage?.departementNom,
    destinataireNom: routage?.destinataireNom,
    destinataireEmail: routage?.destinataireEmail,
    delaiCibleJours: routage?.delaiCibleJours,
    compagnieNom: routage?.compagnieNom,
  });

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {/* ---- 1. Saisie du flux ---- */}
      <section className="section">
        <header>
          <h2>1 · Le flux reçu</h2>
          <span className="count">qualification en direct</span>
        </header>
        <div style={{ padding: 16, display: 'grid', gap: 14 }}>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Objet</span>
            <input value={objet} onChange={(e) => setObjet(e.target.value)} placeholder="Ex: Déclaration sinistre flotte auto — client Alami" />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Corps du message</span>
            <textarea value={corps} onChange={(e) => setCorps(e.target.value)} rows={5} placeholder="Tapez ou collez le mail : les mots-clés qualifient automatiquement (auto, flotte, sinistre, recouvrement, VIP…)." />
          </label>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
            <label className="field" style={{ margin: 0, minWidth: 220 }}>
              <span className="lbl">Origine du flux</span>
              <select value={origineFlux} onChange={(e) => setOrigineFlux(e.target.value)}>
                {ORIGINE_FLUX_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ margin: 0, minWidth: 220 }}>
              <span className="lbl">Moteur de qualification</span>
              <select
                value={moteur}
                onChange={(e) => {
                  const v = e.target.value as 'mots-cles' | 'claude';
                  setMoteur(v);
                  if (v === 'mots-cles') setSource('mots-cles');
                }}
              >
                <option value="mots-cles">Mots-clés (en direct, gratuit)</option>
                <option value="claude" disabled={!claudeDispo}>
                  Claude API {claudeDispo ? '' : '(clé absente)'}
                </option>
              </select>
            </label>
            {moteur === 'claude' && (
              <button type="button" className="btn" onClick={analyserClaude} disabled={analysing || !hasText}>
                {analysing ? 'Analyse Claude…' : 'Analyser avec Claude'}
              </button>
            )}
          </div>
        </div>
      </section>

      {hasText && (
        <form action={enregistrerInjection} style={{ display: 'grid', gap: 24 }}>
          <input type="hidden" name="objet" value={objet} />
          <input type="hidden" name="corps" value={corps} />
          <input type="hidden" name="moteur" value={base.moteur} />
          <input type="hidden" name="confiance" value={confiance} />
          <input type="hidden" name="compagnieId" value={compagnieId} />
          <input type="hidden" name="origineFlux" value={origineFlux} />

          {/* ---- 2. Qualification proposée (éditable) ---- */}
          <section className="section" style={critique ? { borderColor: 'var(--danger)' } : undefined}>
            <header>
              <h2>2 · Qualification proposée</h2>
              <span className="count">
                {base.moteur === 'claude' ? 'Claude' : 'mots-clés'}
                {base.repli ? ' (repli)' : ''} · confiance {Math.round(confiance * 100)}%
              </span>
            </header>
            <div style={{ padding: 16, display: 'grid', gap: 14 }}>
              {critique && (
                <p className="badge danger" style={{ alignSelf: 'start' }}>
                  🔴 Dossier critique ({type}) — nécessitera une validation de la Direction avant envoi.
                </p>
              )}
              <p className="badge neutral" style={{ alignSelf: 'start' }}>
                💡 {base.justification} — corrigez si besoin.
              </p>
              {faibleConfiance && !critique && (
                <p className="badge warn" style={{ alignSelf: 'start' }}>
                  Confiance faible → ira en « à revoir » tant qu’un type sûr n’est pas confirmé.
                </p>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
                <label className="field" style={{ margin: 0 }}>
                  <span className="lbl">Type *</span>
                  <select name="type" value={type} onChange={(e) => setOverrideType(e.target.value)} required>
                    {CLASSIF_TYPE_OPTIONS.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field" style={{ margin: 0 }}>
                  <span className="lbl">Produit / branche</span>
                  <select name="sousType" value={sousType} onChange={(e) => setOverrideSousType(e.target.value)}>
                    <option value="">— (non précisé) —</option>
                    {BRANCHES.map((b) => (
                      <optgroup key={b.key} label={b.label}>
                        {b.produits.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className="field" style={{ margin: 0 }}>
                  <span className="lbl">Compagnie concernée</span>
                  <select value={compagnieId} onChange={(e) => setCompagnieId(e.target.value)}>
                    <option value="">— Interne (réseau) —</option>
                    {compagnies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom}
                      </option>
                    ))}
                  </select>
                </label>
                {type === 'reclamation' && (
                  <label className="field" style={{ margin: 0 }}>
                    <span className="lbl">Origine</span>
                    <select name="origine" value={origine} onChange={(e) => setOrigine(e.target.value)}>
                      <option value="">— (non précisé) —</option>
                      {ORIGINES.map((o) => (
                        <option key={o.code} value={o.code}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </div>
          </section>

          {/* ---- 3. Champs structurés ---- */}
          <section className="section">
            <header>
              <h2>3 · Informations du dossier</h2>
            </header>
            <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
              <label className="field" style={{ margin: 0 }}>
                <span className="lbl">Client</span>
                <input name="clientNom" value={clientNom} onChange={(e) => setClientNom(e.target.value)} placeholder="Nom du client" />
              </label>
              <label className="field" style={{ margin: 0 }}>
                <span className="lbl">N° attestation / dossier</span>
                <input name="numeroReference" value={numeroReference} onChange={(e) => setNumeroReference(e.target.value)} placeholder="Ex: ATT-2026-00842" />
              </label>
              {type === 'sinistre' && (
                <label className="field" style={{ margin: 0 }}>
                  <span className="lbl">Montant du sinistre (DH)</span>
                  <input name="montantSinistre" value={montantSinistre} onChange={(e) => setMontantSinistre(e.target.value)} inputMode="decimal" placeholder="Ex: 12000" />
                </label>
              )}
              {type === 'geste_commercial' && (
                <label className="field" style={{ margin: 0 }}>
                  <span className="lbl">Montant geste commercial (DH)</span>
                  <input name="montantGeste" value={montantGeste} onChange={(e) => setMontantGeste(e.target.value)} inputMode="decimal" placeholder="Ex: 500" />
                </label>
              )}
              <label className="field" style={{ margin: 0, gridColumn: '1 / -1' }}>
                <span className="lbl">Proposition / commentaire</span>
                <textarea name="commentaire" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} rows={2} placeholder="Votre proposition de traitement, contexte…" />
              </label>
            </div>
          </section>

          {/* ---- 4. Routage + aperçu ---- */}
          <section className="section">
            <header>
              <h2>4 · Destinataire & mail prêt à envoyer</h2>
              {routing && <span className="count">routage…</span>}
            </header>
            <div style={{ padding: 16, display: 'grid', gap: 14 }}>
              {routage?.introuvable ? (
                <p className="badge warn" style={{ alignSelf: 'start' }}>
                  Aucune règle de routage pour ce type/produit → ira en « à revoir ».
                </p>
              ) : (
                <p style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className={`badge ${routage?.source === 'compagnie' ? 'ok' : 'neutral'}`}>
                    {routage?.source === 'compagnie' ? `Compagnie · ${routage?.compagnieNom}` : 'Interne (réseau)'}
                  </span>
                  <span className="chip">{routage?.departementNom ?? '—'}</span>
                  <span className="mono">{routage?.destinataireEmail ?? '(destinataire à définir)'}</span>
                  {routage?.delaiCibleJours != null && (
                    <span className="badge neutral">SLA {routage.delaiCibleJours} j</span>
                  )}
                </p>
              )}
              <div>
                <div className="lbl" style={{ fontWeight: 600, marginBottom: 6 }}>Aperçu du mail</div>
                <pre
                  style={{
                    margin: 0,
                    padding: 14,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    whiteSpace: 'pre-wrap',
                    fontSize: 13,
                    fontFamily: 'ui-monospace, Menlo, monospace',
                  }}
                >
                  {`Objet: ${mail.objet}\n\n${mail.corps}`}
                </pre>
              </div>
              <div>
                <button type="submit" className="btn">
                  {critique ? 'Injecter (validation Direction requise)' : 'Injecter & préparer l’envoi'}
                </button>
              </div>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
