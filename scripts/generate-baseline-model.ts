/**
 * Pure-Node deterministic Gradient Boosted Decision Tree (CART) trainer.
 * Generates data/models/phishing-gbdt-v1.json (26 features, 40 trees)
 * using multi-archetype balanced data including runtime exfil/ClickFix/redirect cues,
 * feature subsampling (colsample_bytree), L2 regularization, and minimum split gain.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GBDT_FEATURE_NAMES,
  GBDTClassifier,
  type GBDTModel,
  type GBDTNode,
} from '../src/core/detectors/ml-classifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function generateDataset(nSamples = 4800, seed = 20261205): { X: number[][]; y: number[] } {
  const rand = makeRng(seed);
  const randInt = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
  const randFloat = (min: number, max: number) => min + rand() * (max - min);
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)]!;

  const X: number[][] = [];
  const y: number[] = [];

  for (let i = 0; i < nSamples; i++) {
    const isPhish = i % 2 === 1;
    const u = rand();

    if (!isPhish) {
      if (u < 0.35) {
        // 1. Standard corporate / web app
        X.push([
          randInt(18, 70),
          randInt(1, 2),
          randInt(0, 1),
          randFloat(0.0, 0.08),
          randFloat(2.2, 3.6),
          randInt(0, 1),
          0,
          rand() < 0.97 ? 1 : 0,
          pick([0, 0, 0, 0, 10]),
          0,
          0,
          randInt(5, 10),
          randInt(0, 1),
          0,
          0,
          pick([0, 0, 0, 1]),
          randFloat(0.02, 0.45),
          randFloat(0.0, 0.08),
          randFloat(0.0, 0.04),
          0,
          0,
          randFloat(0.0, 0.2),
          0,
          0, // hasExfilSinkRef
          0, // hasClickFixLure
          pick([0, 0, 0, 1]), // redirectHopCount
        ]);
      } else if (u < 0.65) {
        // 2. High-external-link benign sites (blogs, docs, portals, news)
        X.push([
          randInt(25, 110),
          randInt(1, 3),
          randInt(0, 3),
          randFloat(0.0, 0.12),
          randFloat(2.4, 3.7),
          randInt(0, 2),
          0,
          1,
          pick([0, 0, 0, 10, 12, 15]),
          0,
          0,
          randInt(4, 10),
          randInt(0, 1),
          0,
          0,
          pick([0, 0, 1, 2]),
          randFloat(0.4, 0.95),
          randFloat(0.0, 0.1),
          randFloat(0.0, 0.05),
          0,
          0,
          randFloat(0.0, 0.25),
          0,
          0,
          0,
          pick([0, 0, 1]),
        ]);
      } else if (u < 0.85) {
        // 3. Legitimate SaaS / login portal (with occasional redirect from SSO/email)
        X.push([
          randInt(22, 85),
          randInt(1, 3),
          randInt(0, 2),
          randFloat(0.0, 0.1),
          randFloat(2.3, 3.6),
          randInt(0, 2),
          0,
          1,
          pick([0, 0, 0, 0, 12]),
          0,
          0,
          randInt(5, 10),
          randInt(1, 2),
          1,
          0,
          pick([0, 0, 1]),
          randFloat(0.1, 0.65),
          randFloat(0.0, 0.1),
          0,
          0,
          0,
          randFloat(0.0, 0.25),
          0,
          0,
          0,
          pick([0, 0, 1]),
        ]);
      } else if (u < 0.87) {
        // 4. Benign static portfolio / docs on free hosting
        X.push([
          randInt(24, 90),
          randInt(2, 3),
          randInt(0, 2),
          randFloat(0.0, 0.15),
          randFloat(2.5, 3.7),
          randInt(1, 2),
          0,
          1,
          0,
          0,
          0,
          randInt(5, 10),
          0,
          0,
          0,
          0,
          randFloat(0.15, 0.85),
          randFloat(0.0, 0.08),
          0,
          0,
          1,
          randFloat(0.0, 0.2),
          0,
          0,
          0,
          0,
        ]);
      } else if (u < 0.94) {
        // 5. Benign multi-form e-commerce store or community forum / SPA (search + login + cart forms)
        X.push([
          randInt(25, 105),
          randInt(1, 3),
          randInt(0, 2),
          randFloat(0.0, 0.12),
          randFloat(2.4, 3.7),
          randInt(0, 2),
          0,
          1,
          pick([0, 0, 0, 10, 12]),
          0,
          0,
          randInt(5, 10),
          randInt(2, 5),
          randInt(1, 2),
          0,
          pick([0, 0, 1]),
          randFloat(0.05, 0.55),
          randFloat(0.0, 0.08),
          randFloat(0.0, 0.03),
          0,
          0,
          randFloat(0.05, 0.35),
          0,
          0,
          0,
          pick([0, 0, 1]),
        ]);
      } else {
        // 6. Educational / security article mentioning phishing phrases (no forms/exfil)
        X.push([
          randInt(25, 95),
          randInt(1, 3),
          randInt(0, 2),
          randFloat(0.0, 0.08),
          randFloat(2.4, 3.6),
          randInt(0, 2),
          0,
          1,
          0,
          0,
          0,
          randInt(5, 10),
          0,
          0,
          0,
          0,
          randFloat(0.05, 0.45),
          randFloat(0.2, 1.0),
          randFloat(0.0, 0.25),
          0,
          0,
          randFloat(0.0, 0.15),
          0,
          0,
          0,
          0,
        ]);
      }
      y.push(0);
    } else {
      // Phishing & Behavioral Malware archetypes
      if (u < 0.25) {
        // 1. Brand impersonation phishing kit
        const useFavicon = rand() < 0.45;
        X.push([
          randInt(38, 150),
          randInt(2, 5),
          randInt(1, 4),
          randFloat(0.0, 0.25),
          randFloat(3.0, 4.3),
          randInt(0, 3),
          0,
          rand() < 0.65 ? 1 : 0,
          pick([0, 12, 15, 18, 22, 25]),
          0,
          0,
          pick([0, 1, 2, 6, 9]),
          randInt(1, 3),
          randInt(1, 2),
          rand() < 0.6 ? 1 : 0,
          pick([0, 0, 1, 2]),
          randFloat(0.02, 0.9),
          randFloat(0.15, 0.85),
          randFloat(0.0, 0.4),
          1,
          rand() < 0.25 ? 1 : 0,
          randFloat(0.35, 0.95),
          useFavicon ? 1 : 0,
          rand() < 0.25 ? 1 : 0,
          0,
          pick([0, 1, 2]),
        ]);
      } else if (u < 0.48) {
        // 2. Self-contained / low-external-link credential phish
        X.push([
          randInt(35, 140),
          randInt(2, 5),
          randInt(1, 4),
          randFloat(0.04, 0.3),
          randFloat(3.2, 4.4),
          randInt(1, 3),
          rand() < 0.12 ? 1 : 0,
          rand() < 0.55 ? 1 : 0,
          pick([12, 15, 18, 22, 25]),
          rand() < 0.08 ? 1 : 0,
          0,
          pick([0, 1, 2, 7]),
          randInt(1, 2),
          1,
          1,
          pick([0, 1, 2]),
          randFloat(0.0, 0.3),
          randFloat(0.1, 0.75),
          randFloat(0.0, 0.3),
          rand() < 0.5 ? 1 : 0,
          0,
          randFloat(0.5, 0.95),
          rand() < 0.3 ? 1 : 0,
          rand() < 0.3 ? 1 : 0,
          0,
          pick([0, 1, 2, 3]),
        ]);
      } else if (u < 0.68) {
        // 3. Abused free hosting / tunnel credential phish
        X.push([
          randInt(36, 135),
          randInt(2, 4),
          randInt(1, 4),
          randFloat(0.02, 0.3),
          randFloat(3.0, 4.3),
          randInt(1, 3),
          0,
          1,
          0,
          0,
          0,
          pick([1, 2, 5, 8]),
          randInt(1, 2),
          1,
          rand() < 0.5 ? 1 : 0,
          pick([0, 1]),
          randFloat(0.05, 0.8),
          randFloat(0.15, 0.8),
          randFloat(0.05, 0.5),
          rand() < 0.65 ? 1 : 0,
          1,
          randFloat(0.4, 0.95),
          rand() < 0.4 ? 1 : 0,
          rand() < 0.35 ? 1 : 0,
          0,
          pick([0, 1, 2]),
        ]);
      } else if (u < 0.86) {
        // 4. Zero-hour JS Telegram/Webhook exfiltration phish or ClickFix fake CAPTCHA
        const isClickFix = rand() < 0.45;
        X.push([
          randInt(24, 95),
          randInt(1, 3),
          randInt(0, 2),
          randFloat(0.0, 0.18),
          randFloat(2.6, 4.0),
          randInt(0, 2),
          0,
          1,
          pick([0, 0, 12, 15, 18]),
          0,
          0,
          randInt(4, 10),
          isClickFix ? 0 : 1,
          isClickFix ? 0 : 1,
          0,
          0,
          randFloat(0.02, 0.45),
          randFloat(0.1, 0.6),
          randFloat(0.0, 0.5),
          rand() < 0.3 ? 1 : 0,
          rand() < 0.3 ? 1 : 0,
          randFloat(0.1, 0.8),
          0,
          isClickFix ? 0 : 1, // hasExfilSinkRef
          isClickFix ? 1 : 0, // hasClickFixLure
          pick([0, 1, 2]),
        ]);
      } else {
        // 5. Typosquat / homograph / IP / redirect-chain scam bait
        const isHomo = rand() < 0.3;
        const isRawIp = !isHomo && rand() < 0.25;
        X.push([
          randInt(30, 140),
          randInt(1, 5),
          randInt(0, 4),
          randFloat(0.05, 0.4),
          randFloat(3.1, 4.5),
          randInt(0, 3),
          isRawIp ? 1 : 0,
          isRawIp ? 0 : rand() < 0.5 ? 1 : 0,
          isRawIp ? 0 : pick([15, 18, 20, 25]),
          rand() < 0.1 ? 1 : 0,
          isHomo ? 1 : 0,
          isHomo ? 0 : pick([0, 1, 2]),
          randInt(0, 2),
          rand() < 0.65 ? 1 : 0,
          rand() < 0.4 ? 1 : 0,
          pick([0, 1, 2]),
          randFloat(0.05, 0.85),
          randFloat(0.2, 0.9),
          randFloat(0.2, 0.9),
          rand() < 0.4 ? 1 : 0,
          0,
          randFloat(0.2, 0.85),
          0,
          0,
          0,
          pick([1, 2, 3]),
        ]);
      }
      y.push(1);
    }
  }
  return { X, y };
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));
}

function sampleFeatures(total: number, ratio: number, rand: () => number): number[] {
  const indices = Array.from({ length: total }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = indices[i]!;
    indices[i] = indices[j]!;
    indices[j] = tmp;
  }
  const keep = Math.max(1, Math.round(total * ratio));
  return indices.slice(0, keep).sort((a, b) => a - b);
}

function fitRegressionTree(
  X: number[][],
  residuals: number[],
  hessians: number[],
  indices: number[],
  allowedFeatures: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  lambda: number,
  gamma: number,
): GBDTNode {
  const sumR = indices.reduce((acc, idx) => acc + residuals[idx]!, 0);
  const sumH = indices.reduce((acc, idx) => acc + hessians[idx]!, 0);
  const leafValue = Number((sumR / (sumH + lambda)).toFixed(6));

  if (depth >= maxDepth || indices.length < minSamplesLeaf * 2) {
    return { v: leafValue };
  }

  let bestGain = gamma;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  const totalScore = (sumR * sumR) / (sumH + lambda);

  for (const f of allowedFeatures) {
    const sorted = [...indices].sort((a, b) => X[a]![f]! - X[b]![f]!);
    let leftR = 0;
    let leftH = 0;

    for (let pos = 0; pos < sorted.length - 1; pos++) {
      const idx = sorted[pos]!;
      leftR += residuals[idx]!;
      leftH += hessians[idx]!;
      const nextIdx = sorted[pos + 1]!;
      const curVal = X[idx]![f]!;
      const nextVal = X[nextIdx]![f]!;
      if (curVal === nextVal) continue;
      if (pos + 1 < minSamplesLeaf || sorted.length - pos - 1 < minSamplesLeaf) continue;

      const rightR = sumR - leftR;
      const rightH = sumH - leftH;
      const gain =
        (leftR * leftR) / (leftH + lambda) + (rightR * rightR) / (rightH + lambda) - totalScore;

      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = f;
        bestThreshold = Number(((curVal + nextVal) / 2).toFixed(6));
        bestLeft = sorted.slice(0, pos + 1);
        bestRight = sorted.slice(pos + 1);
      }
    }
  }

  if (bestFeature === -1) {
    return { v: leafValue };
  }

  return {
    f: bestFeature,
    t: bestThreshold,
    l: fitRegressionTree(
      X,
      residuals,
      hessians,
      bestLeft,
      allowedFeatures,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      lambda,
      gamma,
    ),
    r: fitRegressionTree(
      X,
      residuals,
      hessians,
      bestRight,
      allowedFeatures,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      lambda,
      gamma,
    ),
  };
}

function evalNode(node: GBDTNode, row: number[]): number {
  let cur: GBDTNode = node;
  while ('f' in cur) {
    cur = row[cur.f]! <= cur.t ? cur.l : cur.r;
  }
  return cur.v;
}

function collectUsedFeatures(node: GBDTNode, out: Set<number>): void {
  if ('f' in node) {
    out.add(node.f);
    collectUsedFeatures(node.l, out);
    collectUsedFeatures(node.r, out);
  }
}

function main(): void {
  const { X, y } = generateDataset(4800, 20261205);
  const split = 3840;
  const XTrain = X.slice(0, split);
  const yTrain = y.slice(0, split);
  const XTest = X.slice(split);
  const yTest = y.slice(split);

  const numTrees = 40;
  const learningRate = 0.12;
  const maxDepth = 4;
  const minSamplesLeaf = 20;
  const lambda = 3.0;
  const gamma = 0.25;
  const colsampleByTree = 0.6;
  const baseScore = 0;

  const featureRand = makeRng(99173);
  const numFeatures = GBDT_FEATURE_NAMES.length;
  const margins = new Array<number>(XTrain.length).fill(baseScore);
  const allIndices = XTrain.map((_, i) => i);
  const trees: GBDTNode[] = [];
  const usedFeatures = new Set<number>();

  for (let t = 0; t < numTrees; t++) {
    const residuals = new Array<number>(XTrain.length);
    const hessians = new Array<number>(XTrain.length);
    for (let i = 0; i < XTrain.length; i++) {
      const p = sigmoid(margins[i]!);
      residuals[i] = yTrain[i]! - p;
      hessians[i] = Math.max(1e-4, p * (1 - p));
    }

    const allowedFeatures = sampleFeatures(numFeatures, colsampleByTree, featureRand);
    const tree = fitRegressionTree(
      XTrain,
      residuals,
      hessians,
      allIndices,
      allowedFeatures,
      0,
      maxDepth,
      minSamplesLeaf,
      lambda,
      gamma,
    );
    collectUsedFeatures(tree, usedFeatures);
    trees.push(tree);
    for (let i = 0; i < XTrain.length; i++) {
      margins[i] = margins[i]! + learningRate * evalNode(tree, XTrain[i]!);
    }
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    version: string;
  };
  const modelVersion = pkg.version;

  const model: GBDTModel = {
    version: modelVersion,
    featureNames: [...GBDT_FEATURE_NAMES],
    baseScore,
    learningRate,
    trees,
  };

  const classifier = new GBDTClassifier(model);
  let correct = 0;
  let falsePositives = 0;
  let benignCount = 0;
  for (let i = 0; i < XTest.length; i++) {
    const p = classifier.predictProbability(XTest[i]!);
    const pred = p >= 0.5 ? 1 : 0;
    if (pred === yTest[i]) correct++;
    if (yTest[i] === 0) {
      benignCount++;
      if (p >= 0.68) falsePositives++;
    }
  }
  const acc = correct / XTest.length;
  const fpr = benignCount > 0 ? falsePositives / benignCount : 0;

  if (usedFeatures.size < 12) {
    throw new Error(`Model collapsed: only ${usedFeatures.size} distinct features used`);
  }
  if (acc < 0.96 || fpr > 0.015) {
    throw new Error(
      `Model quality check failed: acc=${(acc * 100).toFixed(2)}%, fpr=${(fpr * 100).toFixed(2)}%`,
    );
  }

  const outPath = path.join(ROOT, 'data', 'models', 'phishing-gbdt-v1.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const serialized = `${JSON.stringify(model)}\n`;
  fs.writeFileSync(outPath, serialized);

  console.log(
    `[GuardNet] Trained GBDT v${modelVersion} (${trees.length} trees, ${usedFeatures.size}/${numFeatures} features used, ${serialized.length} bytes), holdout accuracy=${(acc * 100).toFixed(2)}%, FPR=${(fpr * 100).toFixed(2)}%`,
  );
}

main();
