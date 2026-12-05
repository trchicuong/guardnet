export const SIGNAL_MESSAGES_EN: Record<string, string> = {
  'signal.policy.whitelist': 'Domain {domain} is on your trusted whitelist',
  'signal.policy.sessionBypass': 'Temporary 15-minute access granted for {domain}',
  'signal.policy.blacklist': 'Domain {domain} is on your blocklist',
  'signal.policy.blockedKeyword': 'Blocked keyword "{keyword}" matched',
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
  'signal.url.suspiciousRedirectChain': 'Page reached login via {hops} suspicious redirect hop(s)',
  'signal.url.abusedHostingCredential':
    'Credential form hosted on free/shared platform ({platform})',
  'signal.url.abusedHostingBrand': 'Brand references hosted on free/shared platform ({platform})',
  'signal.url.homograph': 'Domain {domain} uses lookalike Unicode characters (IDN homograph)',
  'signal.url.punycode': 'Internationalized Punycode domain detected ({domain})',
  'signal.url.typosquatting': 'Domain {domain} closely resembles {brand} (possible typosquatting)',
  'signal.dom.brandMismatch': 'Page impersonates {brand} with a credential form on {domain}',
  'signal.dom.faviconBrandMismatch': 'Page uses {brand} favicon on unofficial domain {domain}',
  'signal.dom.deadLinkClone':
    'Login page has {percent}% non-functional links (typical cloned template)',
  'signal.dom.crossOriginForm': 'Form submits credentials outside {domain}',
  'signal.dom.hiddenCredentialForm': 'Hidden form with credential inputs detected',
  'signal.dom.sensitiveFields': 'Page requests {count} sensitive personal or payment fields',
  'signal.dom.hiddenIframe': 'Detected {count} hidden external iframe(s)',
  'signal.dom.instantRedirect': 'Page performs an instant automatic redirect',
  'signal.dom.mixedContent': 'HTTPS page loads {count} insecure HTTP resource(s)',
  'signal.dom.fullscreenOverlay': 'Full-screen fixed credential overlay detected',
  'signal.dom.exfilSinkScript': 'Page scripts reference external credential dropbox ({target})',
  'signal.dom.clickfixLure':
    'Page displays fake verification instructions to run clipboard commands',
  'signal.content.urgency': 'Detected {count} high-pressure urgency phrase(s)',
  'signal.content.scam': 'Detected {count} common scam or bait phrase(s)',
  'signal.content.credentialSolicitation':
    'Page solicits sensitive secrets or OTP codes ({count} match)',
  'signal.ml.phishingProbability':
    'Local ML classifier flagged high phishing similarity ({percent}%)',
  'signal.runtime.telegramExfil':
    'Blocked live credential exfiltration attempt to Telegram Bot API ({target})',
  'signal.runtime.webhookExfil':
    'Blocked live credential exfiltration attempt to external webhook ({target})',
  'signal.runtime.clickfixClipboard':
    'Blocked hidden shell command injection into clipboard ({indicator})',
  'signal.download.doubleExtension': 'Paused disguised double-extension executable download',
  'signal.download.riskyExecutable': 'Flagged executable or APK download from an untrusted source',
};

export const SIGNAL_MESSAGES_VI: Record<string, string> = {
  'signal.policy.whitelist': 'Tên miền {domain} nằm trong danh sách tin cậy của bạn',
  'signal.policy.sessionBypass': 'Đã cấp quyền truy cập tạm thời 15 phút cho {domain}',
  'signal.policy.blacklist': 'Tên miền {domain} nằm trong danh sách chặn của bạn',
  'signal.policy.blockedKeyword': 'Phát hiện từ khóa bị chặn "{keyword}"',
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
  'signal.url.suspiciousRedirectChain': 'Trang đăng nhập đi qua {hops} bước chuyển hướng đáng ngờ',
  'signal.url.abusedHostingCredential':
    'Biểu mẫu đăng nhập đặt trên nền tảng lưu trữ miễn phí ({platform})',
  'signal.url.abusedHostingBrand':
    'Nội dung nhắc đến thương hiệu trên nền tảng lưu trữ miễn phí ({platform})',
  'signal.url.homograph': 'Tên miền {domain} dùng ký tự Unicode giả mạo (IDN homograph)',
  'signal.url.punycode': 'Phát hiện tên miền quốc tế hóa Punycode ({domain})',
  'signal.url.typosquatting': 'Tên miền {domain} gần giống thương hiệu {brand} (nghi vấn giả mạo)',
  'signal.dom.brandMismatch': 'Trang giả mạo {brand} kèm biểu mẫu đăng nhập trên {domain}',
  'signal.dom.faviconBrandMismatch':
    'Trang dùng biểu tượng (favicon) của {brand} trên tên miền lạ {domain}',
  'signal.dom.deadLinkClone':
    'Trang đăng nhập có {percent}% liên kết chết (dấu hiệu trang nhân bản)',
  'signal.dom.crossOriginForm': 'Biểu mẫu gửi dữ liệu nhạy cảm ra ngoài tên miền {domain}',
  'signal.dom.hiddenCredentialForm': 'Phát hiện biểu mẫu ẩn chứa trường nhập thông tin đăng nhập',
  'signal.dom.sensitiveFields': 'Trang yêu cầu {count} trường dữ liệu nhạy cảm hoặc thẻ thanh toán',
  'signal.dom.hiddenIframe': 'Phát hiện {count} iframe ẩn trỏ ra tên miền ngoài',
  'signal.dom.instantRedirect': 'Trang thực hiện chuyển hướng tự động tức thì',
  'signal.dom.mixedContent': 'Trang HTTPS đang tải {count} tài nguyên HTTP không an toàn',
  'signal.dom.fullscreenOverlay': 'Phát hiện lớp phủ đăng nhập toàn màn hình bất thường',
  'signal.dom.exfilSinkScript':
    'Mã nguồn trang chứa liên kết gửi dữ liệu ra dịch vụ trung gian ({target})',
  'signal.dom.clickfixLure':
    'Trang hiển thị hướng dẫn giả mạo dụ người dùng chạy lệnh từ bộ nhớ tạm',
  'signal.content.urgency': 'Phát hiện {count} cụm từ tạo áp lực khẩn cấp',
  'signal.content.scam': 'Phát hiện {count} dấu hiệu nội dung lừa đảo hoặc bẫy thưởng',
  'signal.content.credentialSolicitation':
    'Trang yêu cầu cung cấp mã bí mật hoặc mã OTP ({count} dấu hiệu)',
  'signal.ml.phishingProbability': 'Mô hình ML cục bộ đánh giá xác suất giả mạo cao ({percent}%)',
  'signal.runtime.telegramExfil':
    'Đã chặn hành vi gửi lén thông tin đăng nhập qua Telegram Bot API ({target})',
  'signal.runtime.webhookExfil':
    'Đã chặn hành vi gửi lén thông tin đăng nhập qua webhook ngoài ({target})',
  'signal.runtime.clickfixClipboard':
    'Đã chặn mã độc tự động chèn lệnh thực thi vào bộ nhớ tạm ({indicator})',
  'signal.download.doubleExtension': 'Đã tạm dừng tệp thực thi giả dạng hai phần mở rộng nguy hiểm',
  'signal.download.riskyExecutable':
    'Cảnh báo tệp cài đặt hoặc APK tải xuống từ nguồn chưa tin cậy',
};

const SIGNAL_SUMMARIES_EN: Record<string, string> = {
  'signal.policy.whitelist': 'Trusted by user whitelist',
  'signal.policy.sessionBypass': 'Temporary 15-minute access granted',
  'signal.policy.blacklist': 'Blocked by user blocklist',
  'signal.policy.blockedKeyword': 'Matched a blocked keyword rule',
  'signal.policy.categoryBlocked': 'Matched a blocked content category',
  'signal.bloom.threatFeedHit': 'Matched verified local threat database',
  'signal.url.ipHost': 'URL uses a raw IP address instead of a domain name',
  'signal.url.excessiveSubdomains': 'URL contains an unusual number of subdomains',
  'signal.url.excessiveHyphens': 'Hostname contains excessive hyphens',
  'signal.url.riskyTld': 'Domain uses a high-risk top-level domain',
  'signal.url.openRedirect': 'URL embeds an open-redirect trap toward an external domain',
  'signal.url.suspiciousRedirectChain': 'Login reached via suspicious redirect chain',
  'signal.url.abusedHostingCredential': 'Credential form hosted on a free/shared platform',
  'signal.url.abusedHostingBrand': 'Brand references hosted on a free/shared platform',
  'signal.url.homograph': 'Lookalike Unicode characters detected (IDN homograph)',
  'signal.url.punycode': 'Internationalized Punycode domain detected',
  'signal.url.typosquatting': 'Domain closely resembles a protected brand',
  'signal.dom.brandMismatch': 'Page impersonates a known brand with a credential form',
  'signal.dom.faviconBrandMismatch': 'Page uses a brand favicon on an unofficial domain',
  'signal.dom.deadLinkClone': 'Login page has mostly non-functional links',
  'signal.dom.crossOriginForm': 'Form submits credentials outside the current domain',
  'signal.dom.sensitiveFields': 'Page requests multiple sensitive personal or payment fields',
  'signal.dom.hiddenIframe': 'Detected hidden external iframe(s)',
  'signal.dom.mixedContent': 'HTTPS page loads insecure HTTP resource(s)',
  'signal.dom.exfilSinkScript': 'Page scripts reference an external credential webhook',
  'signal.dom.clickfixLure': 'Page attempts fake verification Run-dialog lure',
  'signal.content.urgency': 'Detected high-pressure urgency language',
  'signal.content.scam': 'Detected common scam or bait language',
  'signal.content.credentialSolicitation': 'Page solicits sensitive secrets or OTP codes',
  'signal.ml.phishingProbability': 'Local ML classifier flagged high phishing similarity',
  'signal.runtime.telegramExfil': 'Blocked live credential exfiltration to Telegram Bot API',
  'signal.runtime.webhookExfil': 'Blocked live credential exfiltration to external webhook',
  'signal.runtime.clickfixClipboard': 'Blocked malicious clipboard command injection',
  'signal.download.doubleExtension': 'Paused disguised double-extension executable download',
  'signal.download.riskyExecutable': 'Flagged executable or APK download from untrusted source',
};

const SIGNAL_SUMMARIES_VI: Record<string, string> = {
  'signal.policy.whitelist': 'Thuộc danh sách tin cậy của bạn',
  'signal.policy.sessionBypass': 'Đã cấp quyền truy cập tạm thời 15 phút',
  'signal.policy.blacklist': 'Thuộc danh sách chặn của bạn',
  'signal.policy.blockedKeyword': 'Trùng khớp từ khóa bị chặn',
  'signal.policy.categoryBlocked': 'Thuộc danh mục nội dung bị chặn',
  'signal.bloom.threatFeedHit': 'Trùng khớp cơ sở dữ liệu mối đe dọa cục bộ',
  'signal.url.ipHost': 'URL dùng địa chỉ IP trực tiếp thay cho tên miền',
  'signal.url.excessiveSubdomains': 'URL chứa quá nhiều tên miền phụ',
  'signal.url.excessiveHyphens': 'Tên miền chứa nhiều dấu gạch ngang bất thường',
  'signal.url.riskyTld': 'Tên miền sử dụng đuôi miền có tỷ lệ rủi ro cao',
  'signal.url.openRedirect': 'URL chứa tham số chuyển hướng ra tên miền ngoài',
  'signal.url.suspiciousRedirectChain': 'Trang đăng nhập đi qua chuỗi chuyển hướng đáng ngờ',
  'signal.url.abusedHostingCredential': 'Biểu mẫu đăng nhập đặt trên nền tảng lưu trữ miễn phí',
  'signal.url.abusedHostingBrand': 'Nội dung nhắc đến thương hiệu trên nền tảng miễn phí',
  'signal.url.homograph': 'Tên miền dùng ký tự Unicode giả mạo (IDN homograph)',
  'signal.url.punycode': 'Phát hiện tên miền quốc tế hóa Punycode',
  'signal.url.typosquatting': 'Tên miền gần giống thương hiệu (nghi vấn giả mạo)',
  'signal.dom.brandMismatch': 'Trang giả mạo thương hiệu kèm biểu mẫu đăng nhập',
  'signal.dom.faviconBrandMismatch': 'Trang dùng biểu tượng (favicon) thương hiệu trên tên miền lạ',
  'signal.dom.deadLinkClone': 'Trang đăng nhập có nhiều liên kết chết (nghi vấn nhân bản)',
  'signal.dom.crossOriginForm': 'Biểu mẫu gửi dữ liệu nhạy cảm ra tên miền ngoài',
  'signal.dom.sensitiveFields': 'Trang yêu cầu nhiều trường dữ liệu nhạy cảm hoặc thẻ thanh toán',
  'signal.dom.hiddenIframe': 'Phát hiện iframe ẩn trỏ ra tên miền ngoài',
  'signal.dom.mixedContent': 'Trang HTTPS đang tải tài nguyên HTTP không an toàn',
  'signal.dom.exfilSinkScript': 'Mã nguồn trang chứa liên kết gửi dữ liệu ra webhook ngoài',
  'signal.dom.clickfixLure': 'Trang dụ người dùng chạy lệnh giả mạo xác minh',
  'signal.content.urgency': 'Phát hiện ngôn từ tạo áp lực khẩn cấp',
  'signal.content.scam': 'Phát hiện dấu hiệu nội dung lừa đảo hoặc bẫy thưởng',
  'signal.content.credentialSolicitation': 'Trang yêu cầu cung cấp mã bí mật hoặc mã OTP',
  'signal.ml.phishingProbability': 'Mô hình ML cục bộ đánh giá xác suất giả mạo cao',
  'signal.runtime.telegramExfil': 'Đã chặn gửi lén thông tin đăng nhập qua Telegram Bot API',
  'signal.runtime.webhookExfil': 'Đã chặn gửi lén thông tin đăng nhập qua webhook ngoài',
  'signal.runtime.clickfixClipboard': 'Đã chặn chèn lệnh độc hại vào bộ nhớ tạm',
  'signal.download.doubleExtension': 'Đã tạm dừng tệp thực thi giả dạng hai phần mở rộng',
  'signal.download.riskyExecutable': 'Cảnh báo tệp cài đặt hoặc APK từ nguồn chưa tin cậy',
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
