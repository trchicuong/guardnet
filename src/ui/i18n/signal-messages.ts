export const SIGNAL_MESSAGES_EN: Record<string, string> = {
  'signal.policy.whitelist': 'Domain {domain} is on your trusted whitelist',
  'signal.policy.sessionBypass': 'Temporary 15-minute access granted for {domain}',
  'signal.policy.blacklist': 'Domain {domain} is on your blocklist',
  'signal.policy.blockedKeyword': 'Blocked keyword "{keyword}" matched in URL',
  'signal.policy.categoryBlocked': 'Domain {domain} belongs to blocked category "{category}"',
  'signal.bloom.threatFeedHit': 'Domain {domain} matched verified local threat intelligence',
  'signal.url.ipHost': 'URL uses a raw IP address ({host}) instead of a domain name',
  'signal.url.atAuthority': 'URL contains an "@" credential obfuscation pattern',
  'signal.url.excessiveSubdomains': 'URL contains an unusual number of subdomains ({count})',
  'signal.url.excessiveHyphens': 'Hostname contains excessive hyphens ({count})',
  'signal.url.highEntropy': 'Domain name appears randomly generated',
  'signal.url.riskyTld': 'Domain uses a high-risk top-level domain ({tld})',
  'signal.url.insecureHttp': 'Connection is not encrypted with HTTPS',
  'signal.url.httpWithSensitiveForm': 'Page requests sensitive credentials over unencrypted HTTP',
  'signal.url.openRedirect': 'URL embeds an open-redirect trap toward external domain {target}',
  'signal.url.dangerousDownload': 'Suspicious direct executable or APK download path detected',
  'signal.url.homograph': 'Domain {domain} uses lookalike Unicode characters (IDN homograph)',
  'signal.url.punycode': 'Internationalized Punycode domain detected ({domain})',
  'signal.url.typosquatting': 'Domain {domain} closely resembles {brand} (possible typosquatting)',
  'signal.dom.brandMismatch': 'Page impersonates {brand} with a credential form on {domain}',
  'signal.dom.crossOriginForm': 'Form submits credentials outside {domain}',
  'signal.dom.hiddenCredentialForm': 'Hidden form with credential inputs detected',
  'signal.dom.sensitiveFields': 'Page requests {count} sensitive personal or payment fields',
  'signal.dom.hiddenIframe': 'Detected {count} hidden external iframe(s)',
  'signal.dom.instantRedirect': 'Page performs an instant automatic redirect',
  'signal.dom.mixedContent': 'HTTPS page loads {count} insecure HTTP resource(s)',
  'signal.dom.fullscreenOverlay': 'Full-screen fixed credential overlay detected',
  'signal.content.urgency': 'Detected {count} high-pressure urgency phrase(s)',
  'signal.content.scam': 'Detected {count} common scam or bait phrase(s)',
  'signal.content.credentialSolicitation':
    'Page solicits sensitive secrets or OTP codes ({count} match)',
  'signal.ml.phishingProbability':
    'Local ML classifier flagged high phishing similarity ({percent}%)',
};

export const SIGNAL_MESSAGES_VI: Record<string, string> = {
  'signal.policy.whitelist': 'Tên miền {domain} nằm trong danh sách tin cậy của bạn',
  'signal.policy.sessionBypass': 'Đã cấp quyền truy cập tạm thời 15 phút cho {domain}',
  'signal.policy.blacklist': 'Tên miền {domain} nằm trong danh sách chặn của bạn',
  'signal.policy.blockedKeyword': 'URL chứa từ khóa bị chặn "{keyword}"',
  'signal.policy.categoryBlocked': 'Tên miền {domain} thuộc nhóm nội dung bị chặn "{category}"',
  'signal.bloom.threatFeedHit': 'Tên miền {domain} trùng khớp cơ sở dữ liệu mối đe dọa cục bộ',
  'signal.url.ipHost': 'URL dùng địa chỉ IP trực tiếp ({host}) thay cho tên miền',
  'signal.url.atAuthority': 'URL chứa ký tự "@" nhằm che giấu tên miền đích',
  'signal.url.excessiveSubdomains': 'URL chứa quá nhiều tên miền phụ ({count})',
  'signal.url.excessiveHyphens': 'Tên miền chứa nhiều dấu gạch ngang bất thường ({count})',
  'signal.url.highEntropy': 'Tên miền có cấu trúc ký tự ngẫu nhiên bất thường',
  'signal.url.riskyTld': 'Tên miền sử dụng đuôi miền có tỷ lệ rủi ro cao ({tld})',
  'signal.url.insecureHttp': 'Kết nối không được mã hóa bằng HTTPS',
  'signal.url.httpWithSensitiveForm': 'Trang yêu cầu nhập thông tin nhạy cảm qua HTTP không mã hóa',
  'signal.url.openRedirect': 'URL chứa tham số chuyển hướng ra tên miền ngoài ({target})',
  'signal.url.dangerousDownload': 'Phát hiện đường dẫn tải tệp thực thi hoặc APK đáng ngờ',
  'signal.url.homograph': 'Tên miền {domain} dùng ký tự Unicode giả mạo (IDN homograph)',
  'signal.url.punycode': 'Phát hiện tên miền quốc tế hóa Punycode ({domain})',
  'signal.url.typosquatting': 'Tên miền {domain} gần giống thương hiệu {brand} (nghi vấn giả mạo)',
  'signal.dom.brandMismatch': 'Trang giả mạo {brand} kèm biểu mẫu đăng nhập trên {domain}',
  'signal.dom.crossOriginForm': 'Biểu mẫu gửi dữ liệu nhạy cảm ra ngoài tên miền {domain}',
  'signal.dom.hiddenCredentialForm': 'Phát hiện biểu mẫu ẩn chứa trường nhập thông tin đăng nhập',
  'signal.dom.sensitiveFields': 'Trang yêu cầu {count} trường dữ liệu nhạy cảm hoặc thẻ thanh toán',
  'signal.dom.hiddenIframe': 'Phát hiện {count} iframe ẩn trỏ ra tên miền ngoài',
  'signal.dom.instantRedirect': 'Trang thực hiện chuyển hướng tự động tức thì',
  'signal.dom.mixedContent': 'Trang HTTPS đang tải {count} tài nguyên HTTP không an toàn',
  'signal.dom.fullscreenOverlay': 'Phát hiện lớp phủ đăng nhập toàn màn hình bất thường',
  'signal.content.urgency': 'Phát hiện {count} cụm từ tạo áp lực khẩn cấp',
  'signal.content.scam': 'Phát hiện {count} dấu hiệu nội dung lừa đảo hoặc bẫy thưởng',
  'signal.content.credentialSolicitation':
    'Trang yêu cầu cung cấp mã bí mật hoặc mã OTP ({count} dấu hiệu)',
  'signal.ml.phishingProbability': 'Mô hình ML cục bộ đánh giá xác suất giả mạo cao ({percent}%)',
};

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
      template = template.replaceAll(`{${k}}`, String(val));
    }
  }
  return template;
}
