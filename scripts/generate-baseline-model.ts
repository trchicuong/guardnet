/**
 * Pure-Node deterministic Gradient Boosted Decision Tree (CART) trainer.
 * Generates data/models/phishing-gbdt-v1.json identically to scripts/train-model.py
 * without requiring a Python/scikit-learn environment on Windows.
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

function generateDataset(nSamples = 2000, seed = 42): { X: number[][]; y: number[] } {
  const rand = makeRng(seed);
  const randInt = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
  const randFloat = (min: number, max: number) => min + rand() * (max - min);
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)]!;

  const X: number[][] = [];
  const y: number[] = [];

  for (let i = 0; i < nSamples; i++) {
    const isPhish = i % 2 === 1;
    if (isPhish) {
      X.push([
        randInt(45, 160),
        randInt(2, 6),
        randInt(1, 5),
        randFloat(0.05, 0.35),
        randFloat(3.2, 4.5),
        randInt(1, 4),
        rand() < 0.15 ? 1 : 0,
        rand() < 0.55 ? 1 : 0,
        pick([0, 12, 15, 18, 22, 25]),
        rand() < 0.08 ? 1 : 0,
        rand() < 0.12 ? 1 : 0,
        pick([0, 1, 1, 2, 6, 10]),
        randInt(1, 3),
        randInt(1, 2),
        rand() < 0.55 ? 1 : 0,
        pick([0, 0, 1, 2]),
        randFloat(0.35, 0.95),
        randFloat(0.15, 0.9),
        randFloat(0.05, 0.8),
        rand() < 0.6 ? 1 : 0,
      ]);
      y.push(1);
    } else {
      X.push([
        randInt(18, 65),
        randInt(1, 2),
        randInt(0, 1),
        randFloat(0.0, 0.08),
        randFloat(2.2, 3.5),
        randInt(0, 1),
        0,
        rand() < 0.96 ? 1 : 0,
        pick([0, 0, 0, 0, 10]),
        0,
        0,
        randInt(5, 10),
        randInt(0, 2),
        pick([0, 0, 1]),
        0,
        0,
        randFloat(0.02, 0.35),
        randFloat(0.0, 0.12),
        randFloat(0.0, 0.05),
        0,
      ]);
      y.push(0);
    }
  }
  return { X, y };
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));
}

function fitRegressionTree(
  X: number[][],
  residuals: number[],
  hessians: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
): GBDTNode {
  const sumR = indices.reduce((acc, idx) => acc + residuals[idx]!, 0);
  const sumH = indices.reduce((acc, idx) => acc + hessians[idx]!, 0);
  const leafValue = Number((sumR / (sumH + 1.0)).toFixed(6));

  if (depth >= maxDepth || indices.length < minSamplesLeaf * 2) {
    return { v: leafValue };
  }

  let bestGain = 1e-6;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  const totalScore = (sumR * sumR) / (sumH + 1.0);
  const numFeatures = X[0]!.length;

  for (let f = 0; f < numFeatures; f++) {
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
        (leftR * leftR) / (leftH + 1.0) + (rightR * rightR) / (rightH + 1.0) - totalScore;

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
    l: fitRegressionTree(X, residuals, hessians, bestLeft, depth + 1, maxDepth, minSamplesLeaf),
    r: fitRegressionTree(X, residuals, hessians, bestRight, depth + 1, maxDepth, minSamplesLeaf),
  };
}

function evalNode(node: GBDTNode, row: number[]): number {
  let cur: GBDTNode = node;
  while ('f' in cur) {
    cur = row[cur.f]! <= cur.t ? cur.l : cur.r;
  }
  return cur.v;
}

function main(): void {
  const { X, y } = generateDataset(2000, 42);
  const split = 1600;
  const XTrain = X.slice(0, split);
  const yTrain = y.slice(0, split);
  const XTest = X.slice(split);
  const yTest = y.slice(split);

  const numTrees = 32;
  const learningRate = 0.15;
  const maxDepth = 4;
  const baseScore = 0;

  const margins = new Array<number>(XTrain.length).fill(baseScore);
  const allIndices = XTrain.map((_, i) => i);
  const trees: GBDTNode[] = [];

  for (let t = 0; t < numTrees; t++) {
    const residuals = new Array<number>(XTrain.length);
    const hessians = new Array<number>(XTrain.length);
    for (let i = 0; i < XTrain.length; i++) {
      const p = sigmoid(margins[i]!);
      residuals[i] = yTrain[i]! - p;
      hessians[i] = Math.max(1e-4, p * (1 - p));
    }

    const tree = fitRegressionTree(XTrain, residuals, hessians, allIndices, 0, maxDepth, 15);
    trees.push(tree);
    for (let i = 0; i < XTrain.length; i++) {
      margins[i] = margins[i]! + learningRate * evalNode(tree, XTrain[i]!);
    }
  }

  const model: GBDTModel = {
    version: '1.0.0',
    featureNames: [...GBDT_FEATURE_NAMES],
    baseScore,
    learningRate,
    trees,
  };

  const classifier = new GBDTClassifier(model);
  let correct = 0;
  for (let i = 0; i < XTest.length; i++) {
    const p = classifier.predictProbability(XTest[i]!);
    if ((p >= 0.5 ? 1 : 0) === yTest[i]) correct++;
  }
  const acc = correct / XTest.length;

  const outPath = path.join(ROOT, 'data', 'models', 'phishing-gbdt-v1.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const serialized = `${JSON.stringify(model)}\n`;
  fs.writeFileSync(outPath, serialized);

  console.log(
    `[GuardNet] Trained GBDT (${trees.length} trees, ${serialized.length} bytes), holdout accuracy=${(acc * 100).toFixed(2)}%`,
  );
}

main();
