import type { ThreatSignal } from '../../core/engine/types';
import { en } from './en';
import { vi } from './vi';

export const SIGNAL_MESSAGES_EN: Record<string, string> = {
  'signal.policy.whitelist': 'Website {domain} is on your trusted list',
  'signal.policy.sessionBypass': 'Temporary 15-minute access granted for {domain}',
  'signal.policy.blacklist': 'Website {domain} is on your blocked list',
  'signal.policy.blockedKeyword': 'Blocked keyword "{keyword}" matched',
  'signal.policy.categoryBlocked': 'Website {domain} belongs to blocked category "{category}"',
  'signal.bloom.threatFeedHit': 'Website {domain} matched the verified database of harmful sites',
  'signal.url.ipHost':
    'Address uses a numeric server address ({host}) instead of a normal website name',
  'signal.url.atAuthority': 'Address uses an "@" disguise pattern to hide the real destination',
  'signal.url.excessiveSubdomains': 'Website address has an unusual number of levels ({count})',
  'signal.url.excessiveHyphens': 'Website name contains an unusual number of hyphens ({count})',
  'signal.url.highEntropy': 'Website name appears randomly generated',
  'signal.url.riskyTld': 'Website ends with an ending frequently abused for scams ({tld})',
  'signal.url.insecureHttp': 'Connection is not protected with encryption',
  'signal.url.httpWithSensitiveForm':
    'Page asks for passwords or sensitive details over an unencrypted connection',
  'signal.url.openRedirect': 'Link tries to redirect you away toward unfamiliar site {target}',
  'signal.url.dangerousDownload': 'Suspicious direct installer or app download link detected',
  'signal.url.suspiciousRedirectChain': 'Sign-in page arrived after {hops} unusual redirects',
  'signal.url.abusedHostingCredential':
    'Login form is hosted on a free website builder often abused for scams ({platform})',
  'signal.url.abusedHostingBrand': 'Brand references appear on a free shared platform ({platform})',
  'signal.url.homograph': 'Website {domain} uses lookalike foreign letters to imitate another name',
  'signal.url.punycode': 'Encoded lookalike domain detected ({domain})',
  'signal.url.typosquatting': 'Website {domain} looks suspiciously similar to {brand}',
  'signal.dom.brandMismatch':
    'Page looks like {brand} and asks to sign in on unofficial site {domain}',
  'signal.dom.faviconBrandMismatch': 'Page uses {brand} tab icon on unofficial site {domain}',
  'signal.dom.deadLinkClone':
    'Login page has {percent}% non-working buttons or links (common on copied scam pages)',
  'signal.dom.crossOriginForm': 'Form sends your login details outside {domain}',
  'signal.dom.hiddenCredentialForm': 'Hidden login or password form detected on this page',
  'signal.dom.sensitiveFields': 'Page asks for {count} sensitive personal or card fields',
  'signal.dom.hiddenIframe': 'Detected {count} hidden embedded frame(s) loading external content',
  'signal.dom.instantRedirect': 'Page triggers an immediate automatic redirect',
  'signal.dom.mixedContent': 'Protected page loads {count} unencrypted item(s)',
  'signal.dom.fullscreenOverlay':
    'Full-screen sign-in prompt covers the page without a close option',
  'signal.dom.exfilSinkScript': 'Page code links to an external data dropbox ({target})',
  'signal.dom.clickfixLure':
    'Page shows fake verification instructions asking you to paste hidden commands',
  'signal.content.urgency': 'Detected {count} urgent pressure phrase(s) rushing you to act',
  'signal.content.scam': 'Detected {count} common scam or prize-bait phrase(s)',
  'signal.content.credentialSolicitation':
    'Page asks for secret passcodes, seed phrases, or OTP codes ({count} match)',
  'signal.ml.phishingProbability':
    'On-device smart check flagged high scam similarity ({percent}%)',
  'signal.runtime.telegramExfil':
    'Blocked a hidden attempt to send login details to Telegram ({target})',
  'signal.runtime.webhookExfil':
    'Blocked a hidden attempt to send login details to an external collector ({target})',
  'signal.runtime.clickfixClipboard':
    'Blocked a hidden attempt to copy harmful commands into your clipboard ({indicator})',
  'signal.download.doubleExtension': 'Paused a disguised file pretending to be a normal document',
  'signal.download.riskyExecutable': 'Flagged a program or app installer from an untrusted website',
};

export const SIGNAL_MESSAGES_VI: Record<string, string> = {
  'signal.policy.whitelist': 'Trang web {domain} nằm trong danh sách tin cậy của bạn',
  'signal.policy.sessionBypass': 'Đã cho phép mở tạm 15 phút cho trang {domain}',
  'signal.policy.blacklist': 'Trang web {domain} nằm trong danh sách chặn của bạn',
  'signal.policy.blockedKeyword': 'Phát hiện từ khóa bị chặn "{keyword}"',
  'signal.policy.categoryBlocked': 'Trang web {domain} thuộc nhóm nội dung bị chặn "{category}"',
  'signal.bloom.threatFeedHit':
    'Trang web {domain} trùng khớp danh sách trang xấu đã được kiểm chứng',
  'signal.url.ipHost': 'Địa chỉ dùng dãy số trực tiếp ({host}) thay cho tên trang web thông thường',
  'signal.url.atAuthority': 'Địa chỉ chứa ký tự "@" nhằm che giấu trang đích thật sự',
  'signal.url.excessiveSubdomains': 'Địa chỉ chứa quá nhiều tên miền phụ bất thường ({count})',
  'signal.url.excessiveHyphens': 'Tên trang web chứa nhiều dấu gạch nối bất thường ({count})',
  'signal.url.highEntropy': 'Tên trang web có chuỗi ký tự ngẫu nhiên bất thường',
  'signal.url.riskyTld': 'Trang web dùng đuôi miền hay bị kẻ gian lợi dụng ({tld})',
  'signal.url.insecureHttp': 'Kết nối chưa được bảo vệ bằng mã hóa riêng tư',
  'signal.url.httpWithSensitiveForm':
    'Trang hỏi mật khẩu hoặc thông tin nhạy cảm trên kết nối không mã hóa',
  'signal.url.openRedirect': 'Liên kết tìm cách chuyển hướng bạn sang trang ngoài {target}',
  'signal.url.dangerousDownload': 'Phát hiện liên kết tải trực tiếp bộ cài hoặc ứng dụng đáng ngờ',
  'signal.url.suspiciousRedirectChain':
    'Trang đăng nhập đi qua {hops} lần chuyển hướng vòng vèo bất thường',
  'signal.url.abusedHostingCredential':
    'Khung đăng nhập đặt trên dịch vụ tạo web miễn phí ({platform})',
  'signal.url.abusedHostingBrand':
    'Nhắc đến thương hiệu quen thuộc trên trang tạo web miễn phí ({platform})',
  'signal.url.homograph':
    'Trang {domain} dùng ký tự nhìn giống hệt nhưng khác bảng chữ cái để đánh lừa',
  'signal.url.punycode': 'Phát hiện tên trang dùng mã ký tự đánh lừa thị giác ({domain})',
  'signal.url.typosquatting': 'Tên trang {domain} cố tình viết gần giống thương hiệu {brand}',
  'signal.dom.brandMismatch': 'Trang mang giao diện của {brand} nhưng mở trên địa chỉ lạ {domain}',
  'signal.dom.faviconBrandMismatch':
    'Trang lấy biểu tượng của {brand} đặt lên trang web lạ {domain}',
  'signal.dom.deadLinkClone':
    'Trang đăng nhập có {percent}% nút bấm không hoạt động (dấu hiệu trang sao chép)',
  'signal.dom.crossOriginForm': 'Khung đăng nhập gửi mật khẩu của bạn ra ngoài trang {domain}',
  'signal.dom.hiddenCredentialForm': 'Phát hiện khung nhập mật khẩu bị giấu kín trên trang',
  'signal.dom.sensitiveFields':
    'Trang yêu cầu {count} thông tin cá nhân hoặc thẻ thanh toán nhạy cảm',
  'signal.dom.hiddenIframe': 'Phát hiện {count} khung nhúng ẩn kết nối ra bên ngoài',
  'signal.dom.instantRedirect': 'Trang tự động chuyển sang địa chỉ khác ngay lập tức',
  'signal.dom.mixedContent': 'Trang bảo mật đang tải {count} thành phần thiếu mã hóa an toàn',
  'signal.dom.fullscreenOverlay':
    'Phát hiện khung đăng nhập phủ kín màn hình nhưng không có nút đóng',
  'signal.dom.exfilSinkScript':
    'Mã trang web có dấu hiệu kết nối tới nơi thu thập dữ liệu ngoài ({target})',
  'signal.dom.clickfixLure': 'Trang hiện hướng dẫn xác minh giả để dụ bạn dán lệnh lạ vào máy',
  'signal.content.urgency': 'Phát hiện {count} câu thúc giục khẩn cấp nhằm gây áp lực cho bạn',
  'signal.content.scam': 'Phát hiện {count} dấu hiệu nội dung lừa đảo hoặc bẫy nhận thưởng',
  'signal.content.credentialSolicitation':
    'Trang yêu cầu nhập mã OTP, mật khẩu ngân hàng hoặc cụm từ ví ({count} dấu hiệu)',
  'signal.ml.phishingProbability':
    'Kiểm tra thông minh trên máy đánh giá nguy cơ giả mạo cao ({percent}%)',
  'signal.runtime.telegramExfil':
    'Đã chặn hành vi lén gửi thông tin đăng nhập qua Telegram ({target})',
  'signal.runtime.webhookExfil':
    'Đã chặn hành vi lén gửi thông tin đăng nhập ra địa chỉ thu thập ngoài ({target})',
  'signal.runtime.clickfixClipboard':
    'Đã chặn hành vi tự động chép lệnh nguy hiểm vào bộ nhớ tạm ({indicator})',
  'signal.download.doubleExtension': 'Đã tạm dừng tệp cài đặt giả dạng tài liệu thông thường',
  'signal.download.riskyExecutable':
    'Cảnh báo tệp cài đặt hoặc ứng dụng tải về từ trang chưa đáng tin cậy',
};

const SIGNAL_SUMMARIES_EN: Record<string, string> = {
  'signal.policy.whitelist': 'In your trusted list',
  'signal.policy.sessionBypass': 'Temporary 15-minute access granted',
  'signal.policy.blacklist': 'In your blocked list',
  'signal.policy.blockedKeyword': 'Matched a blocked keyword',
  'signal.policy.categoryBlocked': 'Matched a blocked content category',
  'signal.bloom.threatFeedHit': 'Matched verified list of harmful sites',
  'signal.url.ipHost': 'Uses a numeric address instead of a website name',
  'signal.url.atAuthority': 'Uses a disguised "@" website address trick',
  'signal.url.excessiveSubdomains': 'Unusual website address structure',
  'signal.url.excessiveHyphens': 'Website name contains too many hyphens',
  'signal.url.highEntropy': 'Website name looks randomly generated',
  'signal.url.riskyTld': 'Uses a web ending often abused for scams',
  'signal.url.insecureHttp': 'Connection is not encrypted',
  'signal.url.httpWithSensitiveForm': 'Asks for passwords over an unencrypted connection',
  'signal.url.openRedirect': 'Link embeds an external redirect trap',
  'signal.url.dangerousDownload': 'Suspicious direct app or installer link',
  'signal.url.suspiciousRedirectChain': 'Sign-in reached via suspicious redirects',
  'signal.url.abusedHostingCredential': 'Login form hosted on a free website builder',
  'signal.url.abusedHostingBrand': 'Brand mentioned on a free shared platform',
  'signal.url.homograph': 'Lookalike characters disguised as a real brand',
  'signal.url.punycode': 'Encoded lookalike website name detected',
  'signal.url.typosquatting': 'Website name closely imitates a trusted brand',
  'signal.dom.brandMismatch': 'Impersonates a familiar brand with a sign-in form',
  'signal.dom.faviconBrandMismatch': 'Uses a familiar brand icon on an unfamiliar address',
  'signal.dom.deadLinkClone': 'Sign-in page has mostly non-working links',
  'signal.dom.crossOriginForm': 'Form sends passwords outside the current website',
  'signal.dom.hiddenCredentialForm': 'Hidden login form detected on page',
  'signal.dom.sensitiveFields': 'Asks for multiple sensitive personal or card fields',
  'signal.dom.hiddenIframe': 'Hidden external frame detected on page',
  'signal.dom.instantRedirect': 'Performs an instant automatic redirect',
  'signal.dom.mixedContent': 'Protected page loads unencrypted items',
  'signal.dom.fullscreenOverlay': 'Full-screen sign-in overlay without a close button',
  'signal.dom.exfilSinkScript': 'Page links to an external data collector',
  'signal.dom.clickfixLure': 'Shows a fake verification copy-paste command trap',
  'signal.content.urgency': 'Uses urgent pressure wording',
  'signal.content.scam': 'Contains common scam or prize-bait wording',
  'signal.content.credentialSolicitation': 'Asks for secret passcodes or OTP codes',
  'signal.ml.phishingProbability': 'On-device smart check flagged high scam similarity',
  'signal.runtime.telegramExfil': 'Blocked hidden password theft to Telegram',
  'signal.runtime.webhookExfil': 'Blocked hidden password theft to external collector',
  'signal.runtime.clickfixClipboard': 'Blocked harmful clipboard command injection',
  'signal.download.doubleExtension': 'Paused disguised document/installer download',
  'signal.download.riskyExecutable': 'Flagged installer download from untrusted site',
};

const SIGNAL_SUMMARIES_VI: Record<string, string> = {
  'signal.policy.whitelist': 'Thuộc danh sách tin cậy của bạn',
  'signal.policy.sessionBypass': 'Đã cho phép mở tạm 15 phút',
  'signal.policy.blacklist': 'Thuộc danh sách chặn của bạn',
  'signal.policy.blockedKeyword': 'Trùng khớp từ khóa bị chặn',
  'signal.policy.categoryBlocked': 'Thuộc danh mục nội dung bị chặn',
  'signal.bloom.threatFeedHit': 'Trùng khớp danh sách trang xấu đã kiểm chứng',
  'signal.url.ipHost': 'Dùng địa chỉ số trực tiếp thay cho tên trang web',
  'signal.url.atAuthority': 'Địa chỉ chứa ký tự che giấu trang đích',
  'signal.url.excessiveSubdomains': 'Địa chỉ web có nhiều lớp tên miền bất thường',
  'signal.url.excessiveHyphens': 'Tên trang web chứa nhiều dấu gạch nối bất thường',
  'signal.url.highEntropy': 'Tên trang web có cấu trúc ngẫu nhiên bất thường',
  'signal.url.riskyTld': 'Dùng đuôi miền hay bị kẻ gian lợi dụng',
  'signal.url.insecureHttp': 'Kết nối chưa được mã hóa an toàn',
  'signal.url.httpWithSensitiveForm': 'Hỏi mật khẩu qua kết nối chưa mã hóa',
  'signal.url.openRedirect': 'Liên kết chứa bẫy chuyển hướng ra trang ngoài',
  'signal.url.dangerousDownload': 'Đường dẫn tải tệp cài đặt đáng ngờ',
  'signal.url.suspiciousRedirectChain': 'Trang đăng nhập đi qua chuỗi chuyển hướng bất thường',
  'signal.url.abusedHostingCredential': 'Khung đăng nhập đặt trên dịch vụ tạo web miễn phí',
  'signal.url.abusedHostingBrand': 'Nhắc tên thương hiệu trên nền tảng tạo web miễn phí',
  'signal.url.homograph': 'Tên trang dùng ký tự nhìn giống hệt để đánh lừa',
  'signal.url.punycode': 'Phát hiện tên trang mã hóa đánh lừa thị giác',
  'signal.url.typosquatting': 'Tên trang gần giống thương hiệu quen thuộc',
  'signal.dom.brandMismatch': 'Giả mạo thương hiệu kèm khung đăng nhập',
  'signal.dom.faviconBrandMismatch': 'Dùng biểu tượng thương hiệu trên trang web lạ',
  'signal.dom.deadLinkClone': 'Trang đăng nhập có nhiều nút không hoạt động',
  'signal.dom.crossOriginForm': 'Khung đăng nhập gửi mật khẩu ra trang ngoài',
  'signal.dom.hiddenCredentialForm': 'Phát hiện khung đăng nhập bị giấu kín',
  'signal.dom.sensitiveFields': 'Hỏi nhiều thông tin cá nhân hoặc thẻ thanh toán',
  'signal.dom.hiddenIframe': 'Phát hiện khung nhúng ẩn kết nối ra bên ngoài',
  'signal.dom.instantRedirect': 'Tự động chuyển hướng tức thì',
  'signal.dom.mixedContent': 'Trang bảo mật tải thành phần chưa mã hóa',
  'signal.dom.fullscreenOverlay': 'Khung đăng nhập phủ toàn màn hình không có nút đóng',
  'signal.dom.exfilSinkScript': 'Trang web liên kết tới nơi thu thập dữ liệu ngoài',
  'signal.dom.clickfixLure': 'Hiển thị bẫy xác minh dụ dán lệnh lạ',
  'signal.content.urgency': 'Dùng ngôn từ thúc giục khẩn cấp bất thường',
  'signal.content.scam': 'Chứa dấu hiệu nội dung lừa đảo hoặc bẫy thưởng',
  'signal.content.credentialSolicitation': 'Yêu cầu nhập mã OTP hoặc mật khẩu nhạy cảm',
  'signal.ml.phishingProbability': 'Kiểm tra thông minh trên máy đánh giá nguy cơ cao',
  'signal.runtime.telegramExfil': 'Đã chặn gửi lén thông tin đăng nhập qua Telegram',
  'signal.runtime.webhookExfil': 'Đã chặn gửi lén thông tin đăng nhập ra ngoài',
  'signal.runtime.clickfixClipboard': 'Đã chặn chép lệnh nguy hiểm vào bộ nhớ tạm',
  'signal.download.doubleExtension': 'Đã tạm dừng tệp giả dạng tài liệu thông thường',
  'signal.download.riskyExecutable': 'Cảnh báo tệp cài đặt tải từ trang chưa tin cậy',
};

const REDUNDANT_PROSE_EVIDENCE_KEYS = new Set<string>([
  'signal.content.urgency',
  'signal.content.scam',
  'signal.content.credentialSolicitation',
  'signal.dom.hiddenCredentialForm',
  'signal.dom.fullscreenOverlay',
  'signal.dom.sensitiveFields',
  'signal.dom.hiddenIframe',
  'signal.dom.deadLinkClone',
  'signal.dom.mixedContent',
  'signal.dom.crossOriginForm',
  'signal.dom.instantRedirect',
  'signal.url.excessiveSubdomains',
  'signal.url.suspiciousRedirectChain',
  'signal.ml.phishingProbability',
]);

function localizeParamValue(key: string, val: string | number, lang: 'en' | 'vi'): string {
  const str = String(val);
  if (key === 'category') {
    const dict = lang === 'vi' ? vi : en;
    const catEntry =
      dict.options.blocking.categories[str as keyof typeof dict.options.blocking.categories];
    if (catEntry) {
      return catEntry.name;
    }
  }
  return str;
}

export function formatSignalMessage(
  key: string,
  lang: 'en' | 'vi',
  params?: Record<string, string | number>,
  fallback?: string,
): string {
  const table = lang === 'vi' ? SIGNAL_MESSAGES_VI : SIGNAL_MESSAGES_EN;
  let template = table[key] ?? SIGNAL_MESSAGES_EN[key] ?? fallback ?? key;
  if (params) {
    for (const [k, val] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, localizeParamValue(k, val, lang));
    }
  }
  return template;
}

export function formatSignalEvidence(sig: ThreatSignal, _lang: 'en' | 'vi'): string | null {
  if (!sig.evidence) return null;
  if (REDUNDANT_PROSE_EVIDENCE_KEYS.has(sig.i18nKey)) {
    return null;
  }
  if (sig.i18nKey === 'signal.policy.categoryBlocked') {
    if (sig.evidence in en.options.blocking.categories) {
      return null;
    }
    return sig.evidence;
  }
  if (
    (sig.i18nKey === 'signal.dom.brandMismatch' ||
      sig.i18nKey === 'signal.dom.faviconBrandMismatch') &&
    sig.i18nParams?.brand &&
    sig.i18nParams?.domain
  ) {
    return `${sig.i18nParams.brand} · ${sig.i18nParams.domain}`;
  }
  return sig.evidence;
}

export function formatActivitySignal(key: string, lang: 'en' | 'vi', domain?: string): string {
  const summaryTable = lang === 'vi' ? SIGNAL_SUMMARIES_VI : SIGNAL_SUMMARIES_EN;
  if (summaryTable[key]) {
    return summaryTable[key]!;
  }
  const msg = formatSignalMessage(
    key,
    lang,
    domain ? { domain } : undefined,
    SIGNAL_SUMMARIES_EN[key] ?? key,
  );
  if (/\{[a-zA-Z0-9_]+\}/.test(msg)) {
    return SIGNAL_SUMMARIES_EN[key] ?? msg.replace(/\s*[("]?\{[a-zA-Z0-9_]+\}[)"]?/g, '').trim();
  }
  return msg;
}
