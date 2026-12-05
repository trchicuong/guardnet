export const GBDT_FEATURE_NAMES = [
  'urlLength',
  'dotCount',
  'hyphenCount',
  'digitRatio',
  'sldEntropy',
  'subdomainCount',
  'isIp',
  'isHttps',
  'tldRiskWeight',
  'hasAtSymbol',
  'punycodeFlag',
  'minBrandEditDist',
  'formCount',
  'passwordInputCount',
  'crossOriginFormFlag',
  'hiddenIframeCount',
  'externalLinkRatio',
  'urgencyDensity',
  'scamDensity',
  'brandMismatchFlag',
  'isAbusedHosting',
  'deadLinkRatio',
  'faviconBrandMismatch',
  'hasExfilSinkRef',
  'hasClickFixLure',
  'redirectHopCount',
] as const;

export type GBDTNode = { v: number } | { f: number; t: number; l: GBDTNode; r: GBDTNode };

export interface GBDTModel {
  version: string;
  featureNames: string[];
  baseScore: number;
  learningRate: number;
  trees: GBDTNode[];
}

export interface PhishingFeatureInput {
  url: string;
  hostname: string;
  sld: string;
  sldEntropy: number;
  subdomainCount: number;
  isIp: boolean;
  isHttps: boolean;
  tldRiskWeight: number;
  hasAtSymbol: boolean;
  punycodeFlag: boolean;
  minBrandEditDist: number;
  formCount: number;
  passwordInputCount: number;
  crossOriginFormFlag: boolean;
  hiddenIframeCount: number;
  externalLinkRatio: number;
  urgencyDensity: number;
  scamDensity: number;
  brandMismatchFlag: boolean;
  isAbusedHosting?: boolean;
  deadLinkRatio?: number;
  faviconBrandMismatch?: boolean;
  hasExfilSinkRef?: boolean;
  hasClickFixLure?: boolean;
  redirectHopCount?: number;
}

export function extractPhishingFeatures(input: PhishingFeatureInput): number[] {
  const urlLen = input.url.length;
  const dotCount = (input.hostname.match(/\./g) ?? []).length;
  const hyphenCount = (input.hostname.match(/-/g) ?? []).length;
  const digitCount = (input.hostname.match(/\d/g) ?? []).length;
  const digitRatio = input.hostname.length > 0 ? digitCount / input.hostname.length : 0;

  return [
    urlLen,
    dotCount,
    hyphenCount,
    digitRatio,
    input.sldEntropy,
    input.subdomainCount,
    input.isIp ? 1 : 0,
    input.isHttps ? 1 : 0,
    input.tldRiskWeight,
    input.hasAtSymbol ? 1 : 0,
    input.punycodeFlag ? 1 : 0,
    Math.min(10, Math.max(0, input.minBrandEditDist)),
    input.formCount,
    input.passwordInputCount,
    input.crossOriginFormFlag ? 1 : 0,
    input.hiddenIframeCount,
    Math.min(1, Math.max(0, input.externalLinkRatio)),
    Math.min(1, Math.max(0, input.urgencyDensity)),
    Math.min(1, Math.max(0, input.scamDensity)),
    input.brandMismatchFlag ? 1 : 0,
    input.isAbusedHosting ? 1 : 0,
    Math.min(1, Math.max(0, input.deadLinkRatio ?? 0)),
    input.faviconBrandMismatch ? 1 : 0,
    input.hasExfilSinkRef ? 1 : 0,
    input.hasClickFixLure ? 1 : 0,
    Math.min(5, Math.max(0, input.redirectHopCount ?? 0)),
  ];
}

function evalTree(node: GBDTNode, features: readonly number[]): number {
  let current: GBDTNode = node;
  while ('f' in current) {
    const val = features[current.f] ?? 0;
    current = val <= current.t ? current.l : current.r;
  }
  return current.v;
}

function sigmoid(x: number): number {
  if (x >= 30) return 1;
  if (x <= -30) return 0;
  return 1 / (1 + Math.exp(-x));
}

export class GBDTClassifier {
  private readonly model: GBDTModel;

  constructor(model: GBDTModel) {
    this.model = model;
  }

  predictProbability(features: readonly number[]): number {
    let margin = this.model.baseScore;
    const lr = this.model.learningRate;
    for (let i = 0; i < this.model.trees.length; i++) {
      margin += lr * evalTree(this.model.trees[i]!, features);
    }
    return sigmoid(margin);
  }
}
