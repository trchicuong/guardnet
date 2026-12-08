import detectorLists from '../../../data/rulesets/detector-lists.json';
import type { PageSnapshot, ThreatSignal } from '../engine/types';
import { extractEtldPlusOne, isDomainInList } from './policy-gate';

const TRUSTED_PAYMENT_GATEWAYS: readonly string[] = detectorLists.trustedPaymentGateways;

export function analyzeFormsAndDom(etldPlusOne: string, snapshot: PageSnapshot): ThreatSignal[] {
  const signals: ThreatSignal[] = [];

  let hasCrossOriginCredForm = false;
  let hasHiddenCredForm = false;
  let hasAnyCredForm = false;
  let maxSensitiveFields = 0;

  for (const form of snapshot.forms) {
    const isActiveOrCrossOrigin =
      form.isVisible !== false ||
      form.hasHiddenCredentialInput ||
      Boolean(
        form.actionUrl &&
          extractEtldPlusOne(form.actionUrl).etldPlusOne &&
          extractEtldPlusOne(form.actionUrl).etldPlusOne !== etldPlusOne,
      );

    if (isActiveOrCrossOrigin) {
      maxSensitiveFields = Math.max(maxSensitiveFields, form.sensitiveFieldCount);
    }

    if ((form.hasPasswordInput || form.sensitiveFieldCount > 0) && isActiveOrCrossOrigin) {
      hasAnyCredForm = true;
    }

    if (form.hasHiddenCredentialInput) {
      hasHiddenCredForm = true;
    }

    if (form.actionUrl && (form.hasPasswordInput || form.sensitiveFieldCount > 0)) {
      const actionInfo = extractEtldPlusOne(form.actionUrl);
      if (
        actionInfo.etldPlusOne &&
        actionInfo.etldPlusOne !== etldPlusOne &&
        !isDomainInList(actionInfo.hostname, TRUSTED_PAYMENT_GATEWAYS)
      ) {
        hasCrossOriginCredForm = true;
      }
    }
  }

  if (hasCrossOriginCredForm) {
    signals.push({
      id: 'dom.cross_origin_form',
      layer: 'dom',
      category: 'credential',
      severity: 'high',
      weight: 30,
      evidence: `Form submits outside ${etldPlusOne}`,
      i18nKey: 'signal.dom.crossOriginForm',
      i18nParams: { domain: etldPlusOne },
    });
  }

  if (hasHiddenCredForm) {
    signals.push({
      id: 'dom.hidden_credential_form',
      layer: 'dom',
      category: 'credential',
      severity: 'high',
      weight: 35,
      evidence: 'Hidden credential form',
      i18nKey: 'signal.dom.hiddenCredentialForm',
    });
  }

  if (maxSensitiveFields >= 3) {
    signals.push({
      id: 'dom.excessive_sensitive_fields',
      layer: 'dom',
      category: 'credential',
      severity: 'medium',
      weight: 25,
      evidence: `${maxSensitiveFields} sensitive fields`,
      i18nKey: 'signal.dom.sensitiveFields',
      i18nParams: { count: maxSensitiveFields },
    });
  }

  if (snapshot.hiddenExternalIframeCount > 0) {
    const highCount = snapshot.hiddenExternalIframeCount >= 3;
    signals.push({
      id: 'dom.hidden_external_iframe',
      layer: 'dom',
      category: 'phishing',
      severity: highCount ? 'medium' : 'low',
      weight: highCount ? 20 : 14,
      evidence: `${snapshot.hiddenExternalIframeCount} hidden iframe(s)`,
      i18nKey: 'signal.dom.hiddenIframe',
      i18nParams: { count: snapshot.hiddenExternalIframeCount },
    });
  }

  if (hasAnyCredForm && snapshot.deadLinkRatio !== undefined && snapshot.deadLinkRatio >= 0.7) {
    const pct = Math.round(snapshot.deadLinkRatio * 100);
    signals.push({
      id: 'dom.dead_link_credential_clone',
      layer: 'dom',
      category: 'phishing',
      severity: 'medium',
      weight: 22,
      evidence: `${pct}% dead links`,
      i18nKey: 'signal.dom.deadLinkClone',
      i18nParams: { percent: pct },
    });
  }

  if (snapshot.metaRefreshDelaySec !== null && snapshot.metaRefreshDelaySec < 1) {
    signals.push({
      id: 'dom.instant_meta_refresh',
      layer: 'dom',
      category: 'phishing',
      severity: 'medium',
      weight: 20,
      evidence: `${snapshot.metaRefreshDelaySec}s`,
      i18nKey: 'signal.dom.instantRedirect',
    });
  }

  if (snapshot.mixedContentCount > 0 && snapshot.protocol === 'https:') {
    signals.push({
      id: 'dom.mixed_content',
      layer: 'dom',
      category: 'malware',
      severity: 'low',
      weight: 10,
      evidence: `${snapshot.mixedContentCount} insecure resource(s)`,
      i18nKey: 'signal.dom.mixedContent',
      i18nParams: { count: snapshot.mixedContentCount },
    });
  }

  if (snapshot.hasFullscreenCredentialOverlay) {
    signals.push({
      id: 'dom.fullscreen_credential_overlay',
      layer: 'dom',
      category: 'credential',
      severity: 'medium',
      weight: 18,
      evidence: 'Fullscreen fixed login overlay',
      i18nKey: 'signal.dom.fullscreenOverlay',
    });
  }

  return signals;
}
