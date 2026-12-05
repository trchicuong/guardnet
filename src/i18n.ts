import type { IconName } from './icons';

export type Lang = 'vi' | 'en';
export type PreviewTab = 'blocked' | 'popup';

export interface LandingCopy {
  nav: {
    features: string;
    install: string;
    faq: string;
    download: string;
  };
  hero: {
    title: string;
    subtitle: string;
    downloadPrimary: string;
    viewGitHub: string;
    metaLine: string;
    previewTabs: Record<PreviewTab, string>;
    previewBlockedTitle: string;
    previewBlockedDesc: string;
    previewBlockedDomain: string;
    previewBlockedReasons: string[];
    previewBlockedBack: string;
    previewPopupTitle: string;
    previewPopupStatus: string;
    previewPopupToggles: string[];
  };
  benefits: {
    heading: string;
    subheading: string;
    items: Array<{ icon: IconName; title: string; body: string }>;
  };
  install: {
    heading: string;
    subheading: string;
    steps: Array<{ title: string; body: string }>;
    note: string;
  };
  faq: {
    heading: string;
    items: Array<{ q: string; a: string }>;
  };
  footer: {
    tagline: string;
    github: string;
    releases: string;
    privacy: string;
    license: string;
  };
}

export const COPY: Record<Lang, LandingCopy> = {
  vi: {
    nav: {
      features: 'Tính năng',
      install: 'Cài đặt',
      faq: 'Hỏi đáp',
      download: 'Tải về',
    },
    hero: {
      title: 'Lướt web an toàn hơn mỗi ngày.',
      subtitle:
        'GuardNet tự động ngăn chặn trang web giả mạo ngân hàng, đường dẫn lừa đảo và nội dung không mong muốn ngay trên trình duyệt mà không theo dõi bạn.',
      downloadPrimary: 'Tải GuardNet miễn phí',
      viewGitHub: 'Xem trên GitHub',
      metaLine: 'Miễn phí · Dùng cho Chrome, Edge, Brave, Cốc Cốc · Không thu thập dữ liệu',
      previewTabs: {
        blocked: 'Khi chặn trang xấu',
        popup: 'Kiểm tra nhanh',
      },
      previewBlockedTitle: 'GuardNet đã ngăn trang web này mở ra',
      previewBlockedDesc: 'Trang web có dấu hiệu giả mạo dịch vụ ngân hàng để lấy cắp thông tin.',
      previewBlockedDomain: 'xacnhan-taikhoan.top',
      previewBlockedReasons: [
        'Sử dụng tên và giao diện giống trang ngân hàng chính chủ',
        'Yêu cầu nhập mật khẩu và mã xác thực bất thường',
      ],
      previewBlockedBack: 'Quay lại an toàn',
      previewPopupTitle: 'Trang web này an toàn',
      previewPopupStatus: 'Không có dấu hiệu lừa đảo · Đã chặn 3 quảng cáo & trình theo dõi',
      previewPopupToggles: [
        'Chống trang giả mạo & lừa đảo',
        'Chặn quảng cáo & mã theo dõi',
        'Tự động ngăn trang nguy hiểm',
      ],
    },
    benefits: {
      heading: 'Bảo vệ nhẹ nhàng, dễ dùng cho mọi người.',
      subheading:
        'Chỉ cần cài đặt một lần, GuardNet âm thầm giữ an toàn cho bạn và gia đình trong mọi lần truy cập web.',
      items: [
        {
          icon: 'shieldAlert',
          title: 'Ngăn chặn trang giả mạo trước khi quá muộn',
          body: 'Phát hiện kịp thời các trang mạo danh ngân hàng, ví điện tử, VNeID hoặc bẫy trúng thưởng trước khi bạn nhập mật khẩu hay mã OTP.',
        },
        {
          icon: 'sliders',
          title: 'Lọc nội dung theo nhu cầu gia đình',
          body: 'Bật nhanh chế độ chặn nội dung người lớn, cờ bạc, mạng xã hội hoặc trang web tùy chọn, đồng thời không chặn nhầm trang tin tức hay học tập.',
        },
        {
          icon: 'lock',
          title: 'Khóa cài đặt bằng mã PIN',
          body: 'Đặt mã PIN bảo vệ để tránh trẻ nhỏ hoặc người khác tự ý tắt lá chắn hay mở các trang web đã bị bạn khóa.',
        },
        {
          icon: 'eyeOff',
          title: 'Riêng tư tuyệt đối trên máy tính của bạn',
          body: 'Mọi kiểm tra đều xử lý trực tiếp trên trình duyệt. Lịch sử lướt web của bạn không bao giờ được gửi về bất kỳ máy chủ nào.',
        },
      ],
    },
    install: {
      heading: 'Cài đặt trong chưa đầy 1 phút.',
      subheading:
        'Tải trực tiếp gói cài đặt chính thức từ GitHub và thêm vào trình duyệt chỉ với 3 thao tác đơn giản.',
      steps: [
        {
          title: 'Tải gói cài đặt',
          body: 'Nhấn nút Tải GuardNet miễn phí ở đầu trang để tải tệp .zip mới nhất về máy.',
        },
        {
          title: 'Giải nén thư mục',
          body: 'Mở tệp .zip vừa tải và giải nén vào một thư mục cố định trên máy tính của bạn.',
        },
        {
          title: 'Bật trong trình duyệt',
          body: 'Vào chrome://extensions, bật Chế độ dành cho nhà phát triển, chọn Tải tiện ích đã giải nén rồi chọn thư mục vừa giải nén.',
        },
      ],
      note: 'Khi có phiên bản mới, GuardNet sẽ tự báo trong phần Cài đặt kèm nút mở thư mục và hướng dẫn cập nhật giữ nguyên mọi dữ liệu cũ.',
    },
    faq: {
      heading: 'Câu hỏi thường gặp',
      items: [
        {
          q: 'GuardNet có miễn phí và quảng cáo không?',
          a: 'GuardNet hoàn toàn miễn phí, không chứa quảng cáo và không yêu cầu đăng ký tài khoản.',
        },
        {
          q: 'Dữ liệu lướt web của tôi có bị lưu lại ở đâu không?',
          a: 'Không. Toàn bộ việc kiểm tra trang web diễn ra ngay trên máy tính của bạn. Chỉ duy nhất danh sách trang web lừa đảo mới được cập nhật hằng ngày.',
        },
        {
          q: 'GuardNet có làm chậm trình duyệt không?',
          a: 'Không. Tiện ích chỉ chạy kiểm tra nhẹ nhàng trong tích tắc khi bạn mở trang mới, không ảnh hưởng tới tốc độ xem phim hay làm việc.',
        },
        {
          q: 'Có thể dùng trên những trình duyệt nào?',
          a: 'Bạn có thể cài GuardNet trên Google Chrome, Microsoft Edge, Brave, Cốc Cốc, Arc và hầu hết trình duyệt phổ biến trên máy tính.',
        },
      ],
    },
    footer: {
      tagline: 'Tiện ích miễn phí giúp bảo vệ trình duyệt an toàn và riêng tư.',
      github: 'GitHub',
      releases: 'Bản phát hành',
      privacy: 'Bảo mật',
      license: 'Giấy phép MIT',
    },
  },
  en: {
    nav: {
      features: 'Features',
      install: 'Install',
      faq: 'FAQ',
      download: 'Download',
    },
    hero: {
      title: 'Browse safer, every day.',
      subtitle:
        'GuardNet automatically stops fake banking pages, online scams, and unwanted websites right inside your browser without tracking you.',
      downloadPrimary: 'Download GuardNet Free',
      viewGitHub: 'View on GitHub',
      metaLine: 'Free · Works with Chrome, Edge, Brave, Arc · Zero tracking',
      previewTabs: {
        blocked: 'When a threat is stopped',
        popup: 'Quick check',
      },
      previewBlockedTitle: 'GuardNet stopped this page from opening',
      previewBlockedDesc:
        'This website looks like an impersonated banking page trying to collect login details.',
      previewBlockedDomain: 'verify-bank-login.top',
      previewBlockedReasons: [
        'Page mimics an official bank login on an unfamiliar domain',
        'Asks for passwords and verification codes unexpectedly',
      ],
      previewBlockedBack: 'Go Back to Safety',
      previewPopupTitle: 'This website looks safe',
      previewPopupStatus: 'No threats found · 3 trackers blocked on this page',
      previewPopupToggles: [
        'Phishing & Scam Protection',
        'Ad & Tracker Blocker',
        'Auto-Block Dangerous Sites',
      ],
    },
    benefits: {
      heading: 'Quiet protection built for everyone.',
      subheading:
        'Set it up once and GuardNet stays out of your way, stepping in only when something puts you at risk.',
      items: [
        {
          icon: 'shieldAlert',
          title: 'Stops fake websites before you click through',
          body: 'Catches impersonated banking pages, giveaway traps, and suspicious links before you type your password or card details.',
        },
        {
          icon: 'sliders',
          title: 'Keep browsing family-friendly',
          body: 'Block adult sites, gambling, social feeds, or specific words in one click without accidentally blocking news or school websites.',
        },
        {
          icon: 'lock',
          title: 'Lock settings with a PIN',
          body: 'Protect your filter rules with a personal PIN so nobody can turn off protection or bypass blocked sites without permission.',
        },
        {
          icon: 'eyeOff',
          title: 'Private on your own device',
          body: 'Everything runs directly on your computer. Your browsing history never leaves your browser.',
        },
      ],
    },
    install: {
      heading: 'Up and running in under a minute.',
      subheading:
        'Download the official package from GitHub and add it to your browser in three easy steps.',
      steps: [
        {
          title: 'Download the package',
          body: 'Click Download GuardNet Free above to save the latest .zip file to your computer.',
        },
        {
          title: 'Unzip the folder',
          body: 'Extract the downloaded .zip file into a folder you want to keep on your computer.',
        },
        {
          title: 'Add to your browser',
          body: 'Open chrome://extensions, turn on Developer mode, click Load unpacked, and select the unzipped folder.',
        },
      ],
      note: 'Whenever a newer version arrives, GuardNet notifies you right inside Settings while keeping all your preferences intact.',
    },
    faq: {
      heading: 'Frequently asked questions',
      items: [
        {
          q: 'Is GuardNet completely free?',
          a: 'Yes. GuardNet is free, open source, and contains zero ads or paid tiers.',
        },
        {
          q: 'Does GuardNet collect or share my browsing history?',
          a: 'Never. All checks happen privately on your computer. Only the updated list of harmful websites is downloaded periodically.',
        },
        {
          q: 'Will it slow down my browser?',
          a: 'No. GuardNet runs quietly in the background and checks pages instantaneously without affecting video playback or normal browsing.',
        },
        {
          q: 'Which browsers work with GuardNet?',
          a: 'Google Chrome, Microsoft Edge, Brave, Coc Coc, Arc, and most Chromium-based desktop browsers.',
        },
      ],
    },
    footer: {
      tagline: 'Free, private browser protection for everyday browsing.',
      github: 'GitHub',
      releases: 'Releases',
      privacy: 'Security',
      license: 'MIT License',
    },
  },
};
