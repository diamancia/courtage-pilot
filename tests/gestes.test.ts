import { describe, it, expect } from 'vitest';
import { computeGeste } from '../src/gestes/engine.js';
import { loadCaps } from '../src/config/index.js';

const caps = loadCaps();

describe('computeGeste', () => {
  it('auto K2 dans le plafond -> auto_valide (min 10% prime / 2000 DH)', () => {
    // prime 10000 -> 10% = 1000 < 2000, taux K2=0.12 -> max client 1200, plafond branche 1000.
    const d = computeGeste(
      { classementK: 'K2', branche: 'auto', primeNette: 10000, montantDemande: 800 },
      caps,
    );
    expect(d.plafondBranche).toBe(1000);
    expect(d.montantMaxClient).toBe(1200);
    expect(d.plafondFinal).toBe(1000); // plafonne par la branche
    expect(d.statut).toBe('auto_valide');
    expect(d.depassement).toBe(0);
  });

  it('auto : plafond valeur 2000 DH prime elevee', () => {
    // prime 50000 -> 10% = 5000, plafond valeur 2000 -> retient 2000.
    const d = computeGeste(
      { classementK: 'K1', branche: 'auto', primeNette: 50000, montantDemande: 2500 },
      caps,
    );
    expect(d.plafondFinal).toBe(2000);
    expect(d.statut).toBe('en_attente_validation');
    expect(d.depassement).toBe(500);
  });

  it('bonus fidelite +5pts si client ancien et <=1 sinistre', () => {
    const sans = computeGeste(
      { classementK: 'K3', branche: 'mrp', primeNette: 1000, montantDemande: 0 },
      caps,
    );
    const avec = computeGeste(
      {
        classementK: 'K3',
        branche: 'mrp',
        primeNette: 1000,
        montantDemande: 0,
        clientAncien: true,
        sinistresSur3Ans: 1,
      },
      caps,
    );
    expect(sans.tauxClient).toBe(0.05);
    expect(avec.tauxClient).toBe(0.1); // 0.05 + 0.05
    expect(avec.bonusFidelite).toBe(0.05);
  });

  it('pas de bonus si trop sinistre', () => {
    const d = computeGeste(
      {
        classementK: 'K1',
        branche: 'mrp',
        primeNette: 1000,
        montantDemande: 0,
        clientAncien: true,
        sinistresSur3Ans: 3,
      },
      caps,
    );
    expect(d.bonusFidelite).toBe(0);
  });

  it('mrp plafonne a 25% de la prime nette', () => {
    const d = computeGeste(
      { classementK: 'K1', branche: 'mrp', primeNette: 1000, montantDemande: 300 },
      caps,
    );
    // K1 = 0.20 -> max client 200 ; plafond branche 25% = 250 ; min = 200.
    expect(d.plafondFinal).toBe(200);
    expect(d.statut).toBe('en_attente_validation'); // 300 > 200
  });

  it('nouveau client full option auto -> forfait 400 DH', () => {
    const d = computeGeste(
      {
        branche: 'auto',
        primeNette: 8000,
        nouveauClient: true,
        fullOptionEntree: true,
        montantDemande: 400,
      },
      caps,
    );
    expect(d.forfaitApplique).toBe(true);
    expect(d.plafondFinal).toBe(400);
    expect(d.statut).toBe('auto_valide');
  });

  it('classement manquant -> escalade', () => {
    const d = computeGeste({ branche: 'auto', primeNette: 5000, montantDemande: 100 }, caps);
    expect(d.statut).toBe('en_attente_validation');
    expect(d.motif).toMatch(/classement/);
  });

  it('branche non plafonnee -> validation requise', () => {
    const d = computeGeste(
      { classementK: 'K1', branche: 'transport', primeNette: 5000, montantDemande: 100 },
      caps,
    );
    expect(d.plafondBranche).toBeNull();
    expect(d.statut).toBe('en_attente_validation');
  });
});
