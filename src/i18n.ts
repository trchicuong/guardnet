import type { IconName } from "./icons";
import type {
  AlertLevelId,
  BrowserId,
  GuideTopicId,
  InstallMode,
  Lang,
} from "./types";

export interface GuideTopicCopy {
  id: GuideTopicId;
  label: string;
  shortDesc: string;
  extensionUrl?: string;
  callout: string;
  freshTitle: string;
  freshSteps: string[];
  updateTitle?: string;
  updateSteps?: string[];
  tipsTitle: string;
  tipsSteps: string[];
}

export interface ShowcaseSlideCopy {
  id: "blocked" | "runtime" | "downloads" | "network" | "family" | "pin";
  tabTitle: string;
  badge: string;
  domain: string;
  heading: string;
  description: string;
  bullets: string[];
  categoryChips?: string[];
  secondaryActionLabel?: string;
  actionLabel: string;
  extraNote: string;
}

export interface LandingCopy {
  meta: {
    homeTitle: string;
    downloadTitle: string;
    description: string;
  };
  nav: {
    home: string;
    features: string;
    howItWorks: string;
    installGuide: string;
    faq: string;
    downloadCta: string;
    menuLabel: string;
    themeToDark: string;
    themeToLight: string;
    langSwitchLabel: string;
    primaryNavLabel: string;
  };
  hero: {
    eyebrow: string;
    titleLead: string;
    titleAccent: string;
    subtitle: string;
    downloadPrimary: string;
    installGuideBtn: string;
    trustPills: string[];
    actionCard: {
      titleLead: string;
      titleAccent: string;
      desc: string;
      btnDownload: string;
      btnGuide: string;
      btnFeatures: string;
      btnSecurity: string;
    };
  };
  intro: {
    eyebrow: string;
    titleLead: string;
    titleAccent: string;
    desc: string;
    cta: string;
    highlights: string[];
    popupDemo: {
      domain: string;
      rescanLabel: string;
      lockLabel: string;
      verdictBadge: string;
      summary: string;
      trustSite: string;
      blockSite: string;
      controlsHeader: string;
      profileLabel: string;
      toggles: Array<{ label: string; enabled: boolean }>;
      toggledOnText: string;
      toggledOffText: string;
      scriptsLabel: string;
      scriptsValue: string;
      threatsLabel: string;
      threatsValue: string;
      manageFilters: string;
      openConsole: string;
    };
  };
  browsers: {
    heading: string;
    subheading: string;
    items: Array<{ id: BrowserId; name: string; tag: string }>;
  };
  howItWorks: {
    eyebrow: string;
    titleLead: string;
    titleAccent: string;
    radarLabel: string;
    desc: string;
    cta: string;
    levels: Record<
      AlertLevelId,
      {
        label: string;
        badge: string;
        domainSample: string;
        headline: string;
        detail: string;
        actionLabel: string;
      }
    >;
  };
  showcase: {
    eyebrow: string;
    titleLead: string;
    titleAccent: string;
    carouselLabel: string;
    prevSlide: string;
    nextSlide: string;
    chooseSlide: string;
    slideOf: string;
    slides: ShowcaseSlideCopy[];
    cards: Array<{
      icon: IconName;
      title: string;
      body: string;
      slideIndex: number;
    }>;
  };
  transparency: {
    eyebrow: string;
    titleLead: string;
    titleAccent: string;
    desc: string;
    githubCta: string;
    ringValue: string;
    ringLabel: string;
    metrics: Array<{ value: string; label: string }>;
    closingEyebrow: string;
    closingLead: string;
    closingAccent: string;
    closingDownload: string;
    closingGuide: string;
  };
  faq: {
    heading: string;
    items: Array<{ q: string; a: string }>;
  };
  quickLinks: {
    heading: string;
    items: Array<{
      icon: IconName;
      label: string;
      action: "download" | "releases" | "security" | "license";
    }>;
  };
  downloadPage: {
    backHome: string;
    title: string;
    subtitle: string;
    downloadCardTitle: string;
    downloadCardMeta: string;
    downloadBtn: string;
    downloadCardTitleFirefox: string;
    downloadCardMetaFirefox: string;
    downloadBtnFirefox: string;
    releaseLink: string;
    sidebarTitle: string;
    sidebarLabel: string;
    copyBtn: string;
    copiedBtn: string;
    extensionsUrlLabel: string;
    modeTabs: Record<InstallMode, string>;
    topics: Record<GuideTopicId, GuideTopicCopy>;
    resourcesTitle: string;
    resources: Array<{
      icon: IconName;
      label: string;
      action: "discord" | "github" | "releases" | "issues" | "security";
    }>;
  };
  footer: {
    brandSubtitle: string;
    socialLabels: {
      discord: string;
      github: string;
      releases: string;
      security: string;
      issues: string;
    };
    tagline: string;
    projectNote: string;
    colInfoTitle: string;
    colInfoRows: Array<{ icon: IconName; label: string; value: string }>;
    quickNavTitle: string;
    quickNav: Array<{
      label: string;
      target:
        | { type: "home"; section?: string }
        | { type: "download"; topic: GuideTopicId };
    }>;
    reportCard: {
      title: string;
      desc: string;
      ctaDiscord: string;
      ctaGithub: string;
    };
    copyright: string;
    privacyNote: string;
  };
}

export const COPY: Record<Lang, LandingCopy> = {
  vi: {
    meta: {
      homeTitle: "GuardNet — Lướt web an toàn và riêng tư mỗi ngày",
      downloadTitle:
        "Cài đặt GuardNet — Hướng dẫn dễ hiểu cho từng trình duyệt",
      description:
        "GuardNet tự động ngăn các trang giả mạo ngân hàng, bẫy đánh cắp mật khẩu, tệp tải xuống nguy hiểm và nội dung không phù hợp ngay trên trình duyệt — hoàn toàn miễn phí và riêng tư.",
    },
    nav: {
      home: "Trang chủ",
      features: "Tính năng",
      howItWorks: "Cách hoạt động",
      installGuide: "Hướng dẫn cài đặt",
      faq: "Hỏi đáp",
      downloadCta: "Tải về miễn phí",
      menuLabel: "Mở menu điều hướng",
      themeToDark: "Chuyển sang giao diện tối",
      themeToLight: "Chuyển sang giao diện sáng",
      langSwitchLabel: "Switch to English",
      primaryNavLabel: "Điều hướng chính",
    },
    hero: {
      eyebrow: "Miễn phí trọn đời · Mã nguồn mở · Không theo dõi bạn",
      titleLead: "BẠN CÓ ĐANG LƯỚT MẠNG",
      titleAccent: "AN TOÀN?",
      subtitle:
        "GuardNet tự động ngăn các trang giả mạo ngân hàng, bẫy đánh cắp mật khẩu, tệp tải xuống nguy hiểm và nội dung không phù hợp ngay trên trình duyệt — mọi thứ diễn ra trên máy bạn, hoàn toàn riêng tư.",
      downloadPrimary: "Tải GuardNet miễn phí",
      installGuideBtn: "Xem cách hoạt động",
      trustPills: [
        "Chạy ngay trên máy bạn",
        "Không lưu lịch sử web",
        "Không quảng cáo",
      ],
      actionCard: {
        titleLead: "BẢO VỆ BẢN THÂN",
        titleAccent: "NGAY HÔM NAY",
        desc: "Cài đặt một lần dùng lâu dài trên Chrome, Firefox, Edge, Cốc Cốc, Brave hoặc Arc để an tâm hơn khi giao dịch và lướt web.",
        btnDownload: "Tải & cài đặt ngay",
        btnGuide: "Khóa PIN & lọc gia đình",
        btnFeatures: "Xem các lớp bảo vệ",
        btnSecurity: "Cam kết quyền riêng tư",
      },
    },
    intro: {
      eyebrow: "TIỆN ÍCH MIỄN PHÍ",
      titleLead: "AN TOÀN",
      titleAccent: "TRONG TẦM TAY",
      desc: "Bảng điều khiển gọn nhẹ ngay trên thanh trình duyệt giúp bạn biết ngay trang web đang mở có an toàn hay không, bật tắt nhanh các lá chắn bảo vệ hoặc chọn tin cậy/chặn trang chỉ bằng một lần nhấn.",
      cta: "Cài đặt ngay",
      highlights: [
        "Không cần tạo tài khoản, không hiển thị quảng cáo làm phiền",
        "Nhận diện trang giả mạo 88 ngân hàng, ví điện tử, VNeID và dịch vụ quen thuộc",
        "Có 3 chế độ bảo vệ (Cân bằng, Gia đình, Bảo mật cao), 8 bộ lọc và khóa mã PIN riêng tư",
      ],
      popupDemo: {
        domain: "vietcombank.com.vn",
        rescanLabel: "Kiểm tra lại trang",
        lockLabel: "Khóa PIN đang bảo vệ cài đặt",
        verdictBadge: "An toàn · 100/100",
        summary:
          "Không phát hiện dấu hiệu lừa đảo trên trang này · 3 đã chặn trên trang này",
        trustSite: "Tin cậy trang",
        blockSite: "Chặn trang này",
        controlsHeader: "BẢO VỆ NHANH",
        profileLabel: "Chế độ: Cân bằng",
        toggles: [
          { label: "Chống lừa đảo & giả mạo", enabled: true },
          { label: "Chặn quảng cáo & theo dõi", enabled: true },
          { label: "Tự động chặn trang nguy hiểm", enabled: true },
        ],
        toggledOnText: "Đang bật",
        toggledOffText: "Đang tắt",
        scriptsLabel: "Quảng cáo & theo dõi đã chặn",
        scriptsValue: "1.248",
        threatsLabel: "Trang nguy hiểm đã ngăn",
        threatsValue: "37",
        manageFilters: "Bộ lọc nội dung (8)",
        openConsole: "Mở Cài đặt",
      },
    },
    browsers: {
      heading: "Dùng mượt mà trên các trình duyệt phổ biến",
      subheading:
        "Chọn trình duyệt bạn đang sử dụng để xem hướng dẫn cài đặt từng bước dễ hiểu",
      items: [
        { id: "chrome", name: "Google Chrome", tag: "Phổ biến nhất" },
        { id: "firefox", name: "Mozilla Firefox", tag: "Riêng tư, mã nguồn mở" },
        { id: "edge", name: "Microsoft Edge", tag: "Có sẵn trên Windows" },
        { id: "coccoc", name: "Cốc Cốc", tag: "Trình duyệt Việt Nam" },
        { id: "brave", name: "Brave", tag: "Ưu tiên riêng tư" },
        { id: "arc", name: "Arc Browser", tag: "Gọn gàng, hiện đại" },
      ],
    },
    howItWorks: {
      eyebrow: "CÁCH HOẠT ĐỘNG",
      titleLead: "AN TÂM TRÊN",
      titleAccent: "MỌI NGÕ NGÁCH",
      radarLabel: "3 MỨC CẢNH BÁO",
      desc: "Khi bạn mở một trang web, GuardNet kiểm tra nhanh địa chỉ, nội dung trang và cách trang phản hồi ngay trên máy bạn, rồi báo rõ bằng 3 mức rất dễ nhận biết.",
      cta: "Xem hướng dẫn cài đặt",
      levels: {
        safe: {
          label: "An toàn",
          badge: "Mức 1 · An toàn",
          domainSample: "vietcombank.com.vn",
          headline: "Trang web đáng tin cậy, không có dấu hiệu lừa đảo",
          detail:
            "Bạn thoải mái sử dụng bình thường. Ở phía sau, GuardNet vẫn âm thầm gạt bỏ quảng cáo gây phiền, trình theo dõi và mã độc đào tiền ảo.",
          actionLabel: "Truy cập bình thường · Bảo vệ ngầm luôn bật",
        },
        warning: {
          label: "Cần lưu ý",
          badge: "Mức 2 · Cần lưu ý",
          domainSample: "khuyenmai-quatang.pages.dev",
          headline:
            "Trang có dấu hiệu hơi lạ — nên kiểm tra kỹ trước khi nhập thông tin",
          detail:
            "Khi gặp trang dùng tên miền miễn phí hay bị kẻ xấu lợi dụng, chuyển hướng vòng vèo hoặc hỏi mật khẩu bất thường, GuardNet hiện một thanh nhắc nhỏ ở đầu trang để bạn cẩn trọng hơn.",
          actionLabel: "Hiện thanh nhắc nhẹ ở đầu trang để bạn chú ý",
        },
        danger: {
          label: "Nguy hiểm",
          badge: "Mức 3 · Đã chặn",
          domainSample: "vcb-xacminh.xyz",
          headline:
            "Chặn đứng trang giả mạo, trộm mật khẩu hoặc nội dung bạn đã khóa",
          detail:
            "GuardNet ngăn trang mở ra ngay trước khi bạn kịp nhập mật khẩu, mã OTP hay số thẻ. Nếu thật sự cần vào lại, bạn có thể xin mở tạm 15 phút (có hỏi mã PIN nếu đã bật).",
          actionLabel: "Chặn trang ngay · Giữ an toàn cho mật khẩu & tệp tải",
        },
      },
    },
    showcase: {
      eyebrow: "TÍNH NĂNG CHÍNH",
      titleLead: "MỘT TIỆN ÍCH",
      titleAccent: "NHIỀU LỚP BẢO VỆ",
      carouselLabel: "Xem các chức năng bảo vệ chính của GuardNet",
      prevSlide: "Xem chức năng trước",
      nextSlide: "Xem chức năng tiếp theo",
      chooseSlide: "Chọn chức năng hiển thị",
      slideOf: "Chức năng {n} / {total}",
      slides: [
        {
          id: "blocked",
          tabTitle: "Chặn trang giả mạo ngân hàng & thương hiệu",
          badge: "Nguy cơ cao 94/100",
          domain: "vcb-xacminh.xyz",
          heading: "GuardNet đã ngăn trang web này mở ra",
          description:
            "Phát hiện kịp thời các trang nhái tên miền gần giống, mạo danh giao diện của 88 ngân hàng, ví điện tử, VNeID và các dịch vụ quen thuộc trước khi bạn gõ mật khẩu hay mã OTP.",
          bullets: [
            "Tự nhận biết khi bạn đăng nhập chính thống qua Google, Facebook hay Microsoft để không chặn nhầm",
            "Hiển thị rõ lý do bị chặn để bạn dễ kiểm tra và chủ động quyết định",
          ],
          actionLabel: "Quay lại an toàn",
          secondaryActionLabel: "Cho phép truy cập trong 15 phút",
          extraNote:
            "Có nút quay lại trang an toàn hoặc mở tạm 15 phút khi thật sự cần.",
        },
        {
          id: "runtime",
          tabTitle: "Chặn trộm mật khẩu & bẫy dán mã độc hại",
          badge: "Bảo vệ tức thì",
          domain: "Bảo vệ mật khẩu",
          heading: "Ngăn trang web lén gửi mật khẩu hoặc lừa bạn dán lệnh lạ",
          description:
            "Kể cả với trang lừa đảo mới lập chưa ai kịp báo cáo, GuardNet vẫn để ý hành vi bất thường ngay trên trình duyệt để bảo vệ thông tin đăng nhập của bạn.",
          bullets: [
            "Chặn hành vi lén gửi mật khẩu, mã OTP ra bên ngoài qua Telegram, Discord hay các địa chỉ thu thập ẩn",
            'Ngăn các chiêu trò xác minh giả mạo ("Tôi không phải robot") lén chép mã lệnh độc hại vào bộ nhớ tạm',
          ],
          actionLabel: "Ngăn chặn trước khi dữ liệu bị gửi đi",
          extraNote:
            "Bảo vệ kịp thời ngay cả với những đường link lừa đảo mới xuất hiện.",
        },
        {
          id: "downloads",
          tabTitle: "Kiểm tra tệp tải về trước khi mở",
          badge: "An toàn tải xuống",
          domain: "hoa-don.pdf.exe",
          heading: "Tự tạm dừng tệp giả dạng tài liệu và phần mềm đáng ngờ",
          description:
            "Ngay khi một lượt tải xuống bắt đầu từ trang web lạ, GuardNet kiểm tra tên tệp và tự động tạm dừng những tệp ngụy trang như hóa đơn giả (.pdf.exe) hoặc bộ cài rủi ro cao.",
          bullets: [
            "Chỉ kiểm tra các tệp bạn mới bấm tải, tuyệt đối không làm phiền bằng thông báo các tệp cũ",
            "Tự động bỏ qua các trang tải uy tín và tệp bạn tự xuất ra từ trình duyệt",
          ],
          actionLabel: "Tạm dừng tải & báo ngay cho bạn",
          extraNote: "Bạn luôn là người quyết định giữ lại hay hủy bỏ tệp đó.",
        },
        {
          id: "network",
          tabTitle: "Chặn quảng cáo, theo dõi & cập nhật mỗi ngày",
          badge: "865.000+ trang xấu",
          domain: "Cập nhật mỗi ngày",
          heading:
            "Gạt bỏ quảng cáo phiền nhiễu và làm mới danh sách lừa đảo hàng ngày",
          description:
            "Ngăn sẵn các thành phần theo dõi thói quen duyệt web, mã đào tiền ảo chạy ngầm và quảng cáo làm chậm trang. Kho dữ liệu hơn 865.000 trang xấu được tự động làm mới mỗi ngày từ 10 nguồn Việt Nam & quốc tế uy tín.",
          bullets: [
            "Kể cả trên trang bạn chọn Tin cậy, các nguồn mã độc nguy hiểm vẫn luôn bị chặn ở tầng nền",
            "Chỉ tải danh sách trang xấu về máy — lịch sử truy cập của bạn không bao giờ bị gửi đi đâu",
          ],
          actionLabel: "Tự động cập nhật mỗi ngày",
          extraNote:
            'Bạn cũng có thể bấm "Cập nhật ngay" bất kỳ lúc nào trong phần Bảo vệ.',
        },
        {
          id: "family",
          tabTitle: "3 chế độ bảo vệ, 8 bộ lọc gia đình & từ khóa",
          badge: "Gia đình & Trẻ nhỏ",
          domain: "Cài đặt → Chặn & Bộ lọc",
          heading:
            "Giữ môi trường mạng lành mạnh cho con nhỏ và máy dùng chung",
          description:
            "Chọn chế độ Gia đình để bật đồng thời 4 bộ lọc bảo vệ trẻ nhỏ (18+, Cờ bạc, Bạo lực, Chất cấm), hoặc bật tắt từng nhóm và thêm từ khóa cấm chống viết tách chữ lách luật (như c.a.s.i.n.o).",
          bullets: [
            "Tự động tránh chặn nhầm khi từ khóa xuất hiện trên các trang tin tức, học tập chính thống",
            "Quản lý rõ ràng riêng biệt giữa Trang bị chặn, Trang tin cậy và Từ khóa cấm",
          ],
          categoryChips: [
            "Nội dung người lớn (18+)",
            "Cờ bạc & Cá cược",
            "Mạng xã hội",
            "Trò chơi điện tử",
            "Video & Xem phim",
            "Mua sắm trực tuyến",
            "Bạo lực cực đoan",
            "Ma túy & Chất cấm",
          ],
          actionLabel: "Linh hoạt theo từng gia đình",
          extraNote:
            "Trang trong danh sách Tin cậy luôn được ưu tiên mở bình thường.",
        },
        {
          id: "pin",
          tabTitle: "Khóa mã PIN, Nhật ký hoạt động & Sao lưu",
          badge: "Khóa PIN riêng tư",
          domain: "Cài đặt → Khóa bảo mật",
          heading: "Khóa cài đặt bằng mã PIN 4–6 số & theo dõi nhật ký gọn gàng",
          description:
            "Ngăn trẻ nhỏ hoặc người dùng chung tự ý tắt bảo vệ hay sửa bộ lọc. Tìm kiếm, lọc và xem theo trang tối đa 200 cảnh báo gần nhất ngay trên máy hoặc xuất tệp sao lưu bất kỳ lúc nào.",
          bullets: [
            "Luôn hỏi lại PIN cũ khi đổi PIN · Mở thao tác 5 phút và tự khóa tạm nếu nhập sai quá 5 lần · Kèm mã khôi phục 16 ký tự",
            "Tùy chọn hỏi mã PIN riêng cho từng nhóm thao tác; tệp sao lưu không bao giờ chứa mã PIN của bạn",
          ],
          actionLabel: "Mọi dữ liệu nằm gọn trên máy bạn",
          extraNote:
            "Dễ dàng chuyển toàn bộ bộ lọc sang máy tính mới chỉ với 1 tệp sao lưu.",
        },
      ],
      cards: [
        {
          icon: "shieldAlert",
          title: "Ngăn trang giả mạo 88 thương hiệu",
          body: "Nhận diện sớm trang nhái tên miền ngân hàng, ví điện tử, VNeID trước khi bạn nhập mật khẩu hay mã OTP.",
          slideIndex: 0,
        },
        {
          icon: "terminal",
          title: "Chặn trộm mật khẩu & lệnh giả",
          body: "Ngăn trang web lén gửi thông tin đăng nhập ra ngoài và chặn bẫy xác minh lừa dán lệnh độc vào máy.",
          slideIndex: 1,
        },
        {
          icon: "fileWarning",
          title: "Kiểm tra tệp tải về tức thì",
          body: "Tự động tạm dừng các tệp ngụy trang (như .pdf.exe) hoặc bộ cài đáng ngờ ngay khi vừa bắt đầu tải xuống.",
          slideIndex: 2,
        },
        {
          icon: "database",
          title: "Chặn theo dõi & Cập nhật mỗi ngày",
          body: "Gạt bỏ quảng cáo, trình theo dõi và cập nhật hơn 865.000 trang xấu hàng ngày từ 10 nguồn Việt Nam & quốc tế.",
          slideIndex: 3,
        },
        {
          icon: "sliders",
          title: "3 chế độ & 8 bộ lọc gia đình",
          body: "Chuyển nhanh chế độ bảo vệ hoặc bật bộ lọc nội dung và từ khóa cấm, nhưng vẫn giữ nguyên trang học tập và tin tức.",
          slideIndex: 4,
        },
        {
          icon: "lock",
          title: "Khóa mã PIN & Nhật ký theo trang",
          body: "Đặt mã PIN 4–6 số giữ chặt bộ lọc, tìm kiếm theo trang 200 lịch sử gần nhất và xuất/nhập cài đặt dễ dàng.",
          slideIndex: 5,
        },
      ],
    },
    transparency: {
      eyebrow: "MINH BẠCH & ĐÁNG TIN CẬY",
      titleLead: "AN TOÀN ĐẾN TỪ",
      titleAccent: "SỰ MINH BẠCH",
      desc: "GuardNet hoàn toàn không có hộp đen hay máy chủ theo dõi ẩn nào. Toàn bộ mã nguồn được công khai trên GitHub để cộng đồng có thể tự kiểm tra bất kỳ lúc nào.",
      githubCta: "Xem mã nguồn trên GitHub",
      ringValue: "100%",
      ringLabel: "Kiểm tra trực tiếp trên máy bạn — không gửi lịch sử đi đâu",
      metrics: [
        { value: "0 dữ liệu", label: "Lịch sử web gửi ra ngoài" },
        { value: "88", label: "Ngân hàng & thương hiệu được bảo vệ" },
        { value: "865.000+", label: "Trang xấu Việt Nam & quốc tế" },
        { value: "< 1 phút", label: "Thời gian cài đặt xong" },
      ],
      closingEyebrow: "HOÀN TOÀN MIỄN PHÍ · KHÔNG QUẢNG CÁO",
      closingLead: "BẢO VỆ TRÌNH DUYỆT",
      closingAccent: "NGAY HÔM NAY",
      closingDownload: "Tải & cài đặt ngay",
      closingGuide: "Xem mã nguồn GitHub",
    },
    faq: {
      heading: "Câu hỏi thường gặp",
      items: [
        {
          q: "GuardNet có hoàn toàn miễn phí và không quảng cáo không?",
          a: "Đúng vậy. GuardNet là tiện ích mã nguồn mở miễn phí 100%, không chèn quảng cáo, không bán dữ liệu và không yêu cầu bạn tạo tài khoản.",
        },
        {
          q: "Lịch sử lướt web của tôi có bị gửi đi đâu không?",
          a: "Không bao giờ. Mọi bước kiểm tra trang web, bảo vệ mật khẩu và lọc nội dung đều diễn ra ngay trên máy tính của bạn. Tiện ích chỉ tải về danh sách các trang web độc hại công khai mỗi ngày nếu bạn bật tự cập nhật.",
        },
        {
          q: "GuardNet lấy danh sách trang xấu từ đâu và có an toàn không?",
          a: "Danh sách hơn 865.000 trang lừa đảo và mã độc được tổng hợp mỗi ngày từ 10 nguồn an toàn mạng Việt Nam & quốc tế uy tín (Chống Lừa Đảo, VN Badsite Filter, CERT.PL, Phishing.Database, PhishDestroy, OpenPhish, URLhaus, Phishing Filter, Phishing.Army, HaGeZi) và được kiểm tra chữ ký an toàn tự động trước khi cập nhật vào máy bạn.",
        },
        {
          q: "Tôi có thể cài GuardNet trên những trình duyệt nào?",
          a: "Bạn có thể dùng GuardNet trên Google Chrome, Mozilla Firefox (từ bản 140 trở lên), Microsoft Edge, Cốc Cốc, Brave và Arc Browser bản máy tính.",
        },
        {
          q: "Khi có phiên bản mới, cập nhật có bị mất cài đặt cũ và mã PIN không?",
          a: "Không. Trong mục Cài đặt chung của GuardNet có sẵn nút kiểm tra và tự chọn đúng gói cài đặt cho trình duyệt bạn đang dùng (Chrome/Edge hay Firefox). Toàn bộ bộ lọc, trang tin cậy và mã PIN vẫn giữ nguyên. Bạn cũng có thể sao lưu ra một tệp cài đặt bất cứ lúc nào.",
        },
        {
          q: "Nếu lỡ quên mã PIN khóa cài đặt thì phải làm sao?",
          a: 'Ngay khi bạn tạo mã PIN 4–6 chữ số, GuardNet sẽ hiện ra một mã khôi phục 16 ký tự (chỉ dùng một lần) để bạn lưu lại. Khi lỡ quên PIN, bạn chỉ cần bấm "Quên mã PIN? Dùng mã khôi phục" và nhập mã đó để mở khóa an toàn.',
        },
      ],
    },
    quickLinks: {
      heading: "Xem Thêm",
      items: [
        { icon: "bookOpen", label: "Hướng dẫn cài đặt", action: "download" },
        { icon: "refresh", label: "Các bản phát hành", action: "releases" },
        { icon: "shieldCheck", label: "Cam kết bảo mật", action: "security" },
        { icon: "github", label: "Giấy phép mã nguồn mở", action: "license" },
      ],
    },
    downloadPage: {
      backHome: "Quay về trang chủ",
      title: "Hướng dẫn tải & cài đặt GuardNet",
      subtitle:
        "Tải gói cài đặt chính thức từ GitHub và thêm vào trình duyệt chỉ trong 4 bước đơn giản.",
      downloadCardTitle: "Bộ cài đặt GuardNet cho trình duyệt máy tính",
      downloadCardMeta:
        "Miễn phí trọn đời · Không cần tài khoản · Dùng cho Chrome, Firefox, Edge, Cốc Cốc, Brave, Arc",
      downloadBtn: "Tải gói .zip mới nhất",
      downloadCardTitleFirefox: "Bộ cài đặt GuardNet dành riêng cho Firefox",
      downloadCardMetaFirefox:
        "Miễn phí trọn đời · Không cần tài khoản · Dùng cho Mozilla Firefox (từ bản 140 trở lên)",
      downloadBtnFirefox: "Tải gói Firefox (.zip)",
      releaseLink: "Xem ghi chú phiên bản",
      sidebarTitle: "Chọn trình duyệt hoặc tính năng",
      sidebarLabel: "Danh mục hướng dẫn cài đặt",
      copyBtn: "Sao chép đường dẫn",
      copiedBtn: "Đã sao chép",
      extensionsUrlLabel: "Đường dẫn mở trang tiện ích:",
      modeTabs: {
        fresh: "Cài đặt lần đầu",
        update: "Cập nhật bản mới",
      },
      topics: {
        chrome: {
          id: "chrome",
          label: "Google Chrome",
          shortDesc: "Trình duyệt phổ biến trên Windows, macOS và Linux",
          extensionUrl: "chrome://extensions",
          callout:
            "GuardNet phát hành trực tiếp trên GitHub để ai cũng có thể yên tâm về độ minh bạch. Bạn chỉ mất chưa đầy 1 phút để tải về, giải nén và bật lên trong Google Chrome.",
          freshTitle: "4 bước cài đặt GuardNet trên Google Chrome",
          freshSteps: [
            'Nhấn nút "Tải gói .zip mới nhất" ở phía trên để lưu tệp GuardNet về máy.',
            "Giải nén tệp .zip vào một thư mục cố định dễ nhớ (ví dụ: Documents\\GuardNet) và giữ nguyên thư mục này trên máy.",
            'Mở tab mới trong Chrome, truy cập chrome://extensions rồi bật công tắc "Chế độ dành cho nhà phát triển" ở góc trên bên phải.',
            'Nhấn "Tải tiện ích đã giải nén" và chọn đúng thư mục GuardNet bạn vừa giải nén.',
          ],
          updateTitle: "Cập nhật bản mới trên Google Chrome",
          updateSteps: [
            "Mở Cài đặt chung trong GuardNet và bấm nút tải bản mới (hoặc tải tệp .zip ngay ở đầu trang này).",
            "Giải nén và chọn chép đè vào đúng thư mục GuardNet đã dùng trước đó — đừng bấm Xóa tiện ích cũ.",
            "Vào chrome://extensions và nhấn biểu tượng xoay vòng (Tải lại) trên thẻ GuardNet.",
          ],
          tipsTitle: "Nên làm ngay sau khi cài xong",
          tipsSteps: [
            "Nhấn biểu tượng mảnh ghép trên thanh công cụ Chrome rồi ghim GuardNet lại để tiện theo dõi trang web.",
            'Mở mục Chi tiết của GuardNet và bật "Cho phép ở chế độ ẩn danh" nếu muốn được bảo vệ cả khi mở cửa sổ ẩn danh.',
            "Mở Cài đặt của GuardNet để chọn 8 nhóm lọc gia đình hoặc tạo mã PIN khóa cài đặt nếu dùng chung máy tính.",
          ],
        },
        firefox: {
          id: "firefox",
          label: "Mozilla Firefox",
          shortDesc: "Trình duyệt mã nguồn mở từ phiên bản 140+",
          extensionUrl: "about:debugging#/runtime/this-firefox",
          callout:
            "GuardNet có gói cài đặt riêng tối ưu cho Mozilla Firefox (từ bản 140 trở lên). Mọi lá chắn chống lừa đảo, lọc gia đình và khóa PIN đều chạy mượt mà ngay trên máy bạn.",
          freshTitle: "4 bước cài đặt GuardNet trên Firefox",
          freshSteps: [
            'Nhấn nút "Tải gói Firefox (.zip)" ở phía trên để lưu bộ cài dành riêng cho Firefox về máy.',
            "Giải nén tệp .zip vào một thư mục cố định dễ nhớ (hoặc giữ nguyên tệp .zip vừa tải).",
            "Mở tab mới trong Firefox và truy cập địa chỉ about:debugging#/runtime/this-firefox.",
            'Nhấn "Tải tiện ích tạm thời..." (Load Temporary Add-on...) rồi chọn tệp manifest.json trong thư mục vừa giải nén (hoặc chọn thẳng tệp .zip).',
          ],
          updateTitle: "Cập nhật bản mới trên Firefox",
          updateSteps: [
            "Mở Cài đặt chung trong GuardNet để tải gói Firefox mới nhất (hoặc tải ngay ở đầu trang này).",
            "Giải nén ghi đè vào thư mục GuardNet đang dùng.",
            'Mở about:debugging#/runtime/this-firefox và nhấn "Tải lại" (Reload) trên thẻ GuardNet (hoặc cài đè trong about:addons nếu dùng gói đã ký).',
          ],
          tipsTitle: "Mẹo sử dụng tốt trên Firefox",
          tipsSteps: [
            "Nhấn biểu tượng mảnh ghép trên thanh công cụ Firefox và ghim GuardNet ra ngoài để xem nhanh mức an toàn.",
            "Vào about:addons → chọn GuardNet → bật quyền chạy trong cửa sổ riêng tư để bảo vệ cả khi duyệt ẩn danh.",
            "Nếu cài dạng tạm thời qua about:debugging, khi mở lại Firefox bạn chỉ cần nạp lại tệp một chạm là dùng tiếp ngay.",
          ],
        },
        edge: {
          id: "edge",
          label: "Microsoft Edge",
          shortDesc: "Trình duyệt tích hợp sẵn trên Windows 10 / 11",
          extensionUrl: "edge://extensions",
          callout:
            "Trên Microsoft Edge, cách cài đặt giống hệt Chrome, chỉ khác ở địa chỉ edge://extensions và nút Chế độ nhà phát triển thường nằm ở cột bên trái.",
          freshTitle: "4 bước cài đặt GuardNet trên Microsoft Edge",
          freshSteps: [
            'Nhấn nút "Tải gói .zip mới nhất" ở phía trên để tải tệp về máy.',
            "Giải nén tệp .zip vào một thư mục cố định trên máy tính của bạn.",
            'Mở edge://extensions trong Edge và bật "Chế độ nhà phát triển".',
            'Nhấn "Tải giải nén" và chọn thư mục GuardNet vừa giải nén.',
          ],
          updateTitle: "Cập nhật bản mới trên Microsoft Edge",
          updateSteps: [
            "Tải tệp .zip phiên bản mới nhất về máy.",
            "Giải nén ghi đè toàn bộ tệp vào thư mục GuardNet hiện tại.",
            'Mở edge://extensions và nhấn "Tải lại" ở thẻ GuardNet.',
          ],
          tipsTitle: "Mẹo dùng tốt trên Edge",
          tipsSteps: [
            "Cho hiện biểu tượng GuardNet trên thanh công cụ từ menu Tiện ích để dễ kiểm tra nhanh.",
            'Trong phần Chi tiết tiện ích, bật thêm "Cho phép trong InPrivate" để giữ lá chắn ở cửa sổ riêng tư.',
            "Đặt mã PIN trong Cài đặt chung của GuardNet nếu nhà có trẻ nhỏ dùng chung máy.",
          ],
        },
        coccoc: {
          id: "coccoc",
          label: "Cốc Cốc",
          shortDesc: "Trình duyệt quen thuộc tại Việt Nam",
          extensionUrl: "coccoc://extensions",
          callout:
            "Cốc Cốc tương thích hoàn toàn với GuardNet, giúp bạn và gia đình tránh các đường link giả mạo ngân hàng Việt Nam, MoMo, ZaloPay và VNeID.",
          freshTitle: "4 bước cài đặt GuardNet trên Cốc Cốc",
          freshSteps: [
            'Nhấn "Tải gói .zip mới nhất" để tải bộ cài chính thức về máy.',
            "Giải nén toàn bộ tệp trong gói .zip vào một thư mục cố định.",
            'Mở Cốc Cốc, gõ coccoc://extensions vào thanh địa chỉ và bật "Chế độ dành cho nhà phát triển" ở góc trên phải.',
            'Nhấn "Tải tiện ích đã giải nén" và chọn thư mục GuardNet vừa giải nén.',
          ],
          updateTitle: "Cập nhật bản mới trên Cốc Cốc",
          updateSteps: [
            "Tải tệp .zip mới về máy tính.",
            "Giải nén đè lên thư mục GuardNet trước đó.",
            "Mở coccoc://extensions và nhấn nút làm mới trên thẻ GuardNet.",
          ],
          tipsTitle: "Gợi ý thiết lập trên Cốc Cốc",
          tipsSteps: [
            "Ghim biểu tượng GuardNet lên thanh công cụ để xem nhanh mức độ an toàn của từng trang.",
            "Bật thêm tùy chọn bảo vệ trong cửa sổ ẩn danh tại mục Chi tiết của tiện ích.",
            "Giữ mục tự động cập nhật danh sách trang xấu mỗi ngày luôn bật để được bảo vệ trước bẫy mới.",
          ],
        },
        brave: {
          id: "brave",
          label: "Brave",
          shortDesc: "Trình duyệt gọn nhẹ chú trọng riêng tư",
          extensionUrl: "brave://extensions",
          callout:
            "GuardNet kết hợp rất mượt cùng Brave, bổ sung lớp phát hiện giả mạo 88 thương hiệu, chặn lén gửi mật khẩu và lọc nội dung gia đình.",
          freshTitle: "4 bước cài đặt GuardNet trên Brave",
          freshSteps: [
            "Tải tệp .zip mới nhất của GuardNet về máy.",
            "Giải nén vào một thư mục cố định (tránh để trong thư mục Tải xuống hay bị dọn dẹp).",
            'Mở brave://extensions và bật "Chế độ nhà phát triển" (Developer mode) ở góc trên bên phải.',
            'Nhấn "Tải giải nén" (Load unpacked) và chọn thư mục GuardNet vừa giải nén.',
          ],
          updateTitle: "Cập nhật bản mới trên Brave",
          updateSteps: [
            "Tải bản .zip mới nhất ở đầu trang hoặc ngay trong Cài đặt GuardNet.",
            "Giải nén đè vào đúng thư mục GuardNet đang dùng.",
            "Mở brave://extensions và nhấn nút Tải lại trên thẻ GuardNet.",
          ],
          tipsTitle: "Mẹo sử dụng với Brave",
          tipsSteps: [
            "Ghim GuardNet lên thanh công cụ để bật tắt nhanh hoặc quét lại trang bất cứ lúc nào.",
            'Bật "Cho phép trong cửa sổ riêng tư" ở mục Chi tiết nếu cần.',
            "Có thể xuất tệp sao lưu cài đặt trong GuardNet để chuyển cấu hình sang máy tính khác.",
          ],
        },
        arc: {
          id: "arc",
          label: "Arc Browser",
          shortDesc: "Trình duyệt gọn gàng cho macOS và Windows",
          extensionUrl: "arc://extensions",
          callout:
            "Arc hỗ trợ đầy đủ tiện ích mở rộng giống Chrome. Bạn chỉ cần vào arc://extensions và thêm thư mục đã giải nén của GuardNet.",
          freshTitle: "4 bước cài đặt GuardNet trên Arc Browser",
          freshSteps: [
            "Tải gói .zip mới nhất về máy tính.",
            "Giải nén tệp .zip vào một thư mục cố định (ví dụ: Documents/GuardNet).",
            'Mở arc://extensions bằng phím tắt mở tab nhanh (Cmd/Ctrl + T) và bật "Chế độ nhà phát triển" (Developer mode).',
            'Nhấn "Tải tiện ích đã giải nén" (Load unpacked) và chọn thư mục GuardNet vừa giải nén.',
          ],
          updateTitle: "Cập nhật bản mới trên Arc",
          updateSteps: [
            "Tải tệp .zip mới nhất về máy.",
            "Giải nén ghi đè vào thư mục GuardNet hiện đang dùng.",
            "Mở arc://extensions và nhấn nút Tải lại (Reload) trên thẻ GuardNet.",
          ],
          tipsTitle: "Mẹo dùng trên Arc",
          tipsSteps: [
            "Mở menu tiện ích ở góc thanh địa chỉ để xem nhanh trạng thái bảo vệ của GuardNet.",
            'Bật "Cho phép ở chế độ ẩn danh" (Allow in Incognito) trong mục Chi tiết nếu bạn thường dùng cửa sổ ẩn danh.',
            "Đặt mã PIN trong Cài đặt chung để bảo vệ bộ lọc của gia đình.",
          ],
        },
        update: {
          id: "update",
          label: "Cập nhật & Sao lưu cài đặt",
          shortDesc: "Lên bản mới không mất bộ lọc & mã PIN",
          callout:
            "Mỗi khi có phiên bản mới, GuardNet sẽ tự báo ngay trong phần Cài đặt chung với nút kiểm tra và tải trực tiếp. Bạn chỉ cần chép đè thư mục cũ là toàn bộ danh sách chặn và mã PIN vẫn giữ nguyên.",
          freshTitle: "Cách cập nhật an toàn không mất dữ liệu",
          freshSteps: [
            "Mở Cài đặt chung trong GuardNet → mục Cập nhật GuardNet để bấm tải bản mới đã được tự kiểm tra an toàn (hoặc nhấn nút tải ở đầu trang này).",
            "Giải nén và chọn chép đè toàn bộ tệp vào đúng thư mục GuardNet cũ — tuyệt đối không bấm Xóa tiện ích cũ trước khi cập nhật.",
            'Mở trang Tiện ích của trình duyệt (hoặc bấm nút "Mở trang Tiện ích" có sẵn trong cài đặt) rồi nhấn Tải lại.',
            "Kiểm tra số phiên bản mới hiển thị trên thẻ GuardNet — mọi quy tắc lọc và mã PIN của bạn vẫn còn nguyên.",
          ],
          tipsTitle: "Sao lưu & Chuyển sang máy khác",
          tipsSteps: [
            'Vào Cài đặt chung → Sao lưu & Khôi phục rồi bấm "Xuất cài đặt" bất kỳ lúc nào để lưu danh sách trang tin cậy, trang chặn và từ khóa ra một tệp riêng.',
            "Vì lý do an toàn, mã PIN và lịch sử lướt web sẽ không xuất vào tệp sao lưu này.",
            'Khi cài lại trên máy tính mới, chỉ cần bấm "Nhập cài đặt" và chọn tệp đó là khôi phục xong ngay.',
          ],
        },
        pin: {
          id: "pin",
          label: "Khóa mã PIN & Lọc gia đình",
          shortDesc: "Bảo vệ trẻ nhỏ & máy tính dùng chung",
          callout:
            "Tính năng lọc nội dung theo 8 nhóm chủ đề và khóa mã PIN chạy hoàn toàn trên máy bạn, giúp phụ huynh yên tâm hơn khi giao máy tính cho con nhỏ hoặc dùng chung.",
          freshTitle: "Bật lọc gia đình & tạo mã PIN 4–6 chữ số",
          freshSteps: [
            "Mở GuardNet → chọn Mở Cài đặt → vào mục Chặn & Bộ lọc để bật trong 8 nhóm nội dung (18+, Cờ bạc, Mạng xã hội, Game, Phim ảnh...) hoặc thêm từ khóa riêng.",
            'Chuyển sang mục Cài đặt chung → Khóa bảo mật (PIN), nhấn "Thiết lập mã PIN" và đặt mã gồm 4–6 chữ số.',
            "Lưu lại Mã khôi phục 16 ký tự (dạng XXXX-XXXX-XXXX-XXXX) ở nơi an toàn vì mã này chỉ hiện một lần duy nhất.",
            "Chọn những thao tác cần hỏi mã PIN: tắt công tắc bảo vệ, sửa danh sách chặn, xin mở tạm 15 phút trên trang bị khóa, hoặc xóa lịch sử.",
          ],
          tipsTitle: "Cách hoạt động thực tế của mã PIN",
          tipsSteps: [
            "Mỗi lần nhập đúng PIN, bạn có 5 phút để điều chỉnh cài đặt mà không bị hỏi lại nhiều lần, hoặc bấm Khóa ngay khi xong việc.",
            "Nếu có ai cố tình nhập sai 5 lần liên tiếp, hệ thống sẽ tự tạm khóa một lúc để chống dò mã.",
            'Nên bật thêm "Cho phép ở chế độ ẩn danh" trong phần Chi tiết tiện ích của trình duyệt để tránh việc mở tab ẩn danh nhằm vượt bộ lọc.',
          ],
        },
      },
      resourcesTitle: "Cộng đồng & Thông tin chính thức",
      resources: [
        {
          icon: "discord",
          label: "Tham gia Discord GuardNet",
          action: "discord",
        },
        { icon: "github", label: "Mã nguồn GitHub", action: "github" },
        { icon: "refresh", label: "Các bản phát hành", action: "releases" },
        { icon: "bug", label: "Báo lỗi GitHub Issues", action: "issues" },
        { icon: "shieldCheck", label: "Cam kết bảo mật", action: "security" },
      ],
    },
    footer: {
      brandSubtitle: "An toàn & Riêng tư",
      socialLabels: {
        discord: "Discord GuardNet",
        github: "Mã nguồn GitHub",
        releases: "Các bản phát hành",
        security: "Cam kết bảo mật",
        issues: "Báo lỗi GitHub Issues",
      },
      tagline:
        "Tiện ích mã nguồn mở miễn phí giúp bảo vệ bạn và gia đình an toàn, riêng tư khi lướt web mỗi ngày.",
      projectNote:
        "Miễn phí trọn đời · Không quảng cáo · Không thu thập lịch sử duyệt web.",
      colInfoTitle: "THÔNG TIN DỰ ÁN",
      colInfoRows: [
        {
          icon: "github",
          label: "MÃ NGUỒN MỞ",
          value: "github.com/trchicuong/guardnet",
        },
        {
          icon: "shieldCheck",
          label: "BẢO VỆ",
          value: "Chống lừa đảo, trộm mật khẩu, lọc gia đình & khóa PIN",
        },
        {
          icon: "eyeOff",
          label: "RIÊNG TƯ",
          value: "100% xử lý trên máy · Không gửi lịch sử web",
        },
        {
          icon: "globe",
          label: "TRÌNH DUYỆT",
          value: "Chrome, Firefox, Edge, Cốc Cốc, Brave, Arc",
        },
      ],
      quickNavTitle: "KHÁM PHÁ NHANH",
      quickNav: [
        { label: "Trang chủ", target: { type: "home" } },
        {
          label: "Cách hoạt động",
          target: { type: "home", section: "how-it-works" },
        },
        {
          label: "Tính năng bảo vệ",
          target: { type: "home", section: "showcase" },
        },
        {
          label: "Hướng dẫn cài đặt",
          target: { type: "download", topic: "chrome" },
        },
        {
          label: "Khóa PIN & lọc gia đình",
          target: { type: "download", topic: "pin" },
        },
        {
          label: "Câu hỏi thường gặp",
          target: { type: "home", section: "faq" },
        },
      ],
      reportCard: {
        title: "Báo web giả mạo hoặc cần hỗ trợ?",
        desc: "Nhắn trực tiếp trên Discord GuardNet (nhanh nhất) hoặc gửi góp ý qua GitHub Issues.",
        ctaDiscord: "Báo trên Discord",
        ctaGithub: "GitHub Issues",
      },
      copyright: "Bản quyền © GuardNet Contributors",
      privacyNote: "Phát hành miễn phí trên GitHub · Giấy phép mã nguồn mở MIT",
    },
  },
  en: {
    meta: {
      homeTitle: "GuardNet — Safer, Private Everyday Web Browsing",
      downloadTitle: "Install GuardNet — Easy Setup Guide by Browser",
      description:
        "GuardNet automatically blocks fake banking sites, password-stealing traps, risky downloads, and unwanted content right inside your browser — free forever and 100% private.",
    },
    nav: {
      home: "Home",
      features: "Features",
      howItWorks: "How it works",
      installGuide: "Install guide",
      faq: "FAQ",
      downloadCta: "Download Free",
      menuLabel: "Toggle navigation menu",
      themeToDark: "Switch to dark theme",
      themeToLight: "Switch to light theme",
      langSwitchLabel: "Chuyển sang Tiếng Việt",
      primaryNavLabel: "Primary navigation",
    },
    hero: {
      eyebrow: "Free Forever · Open Source · Zero Tracking",
      titleLead: "ARE YOU BROWSING",
      titleAccent: "SAFELY TODAY?",
      subtitle:
        "GuardNet automatically stops fake banking portals, password-stealing traps, risky downloads, and unwanted content right inside your browser — everything stays strictly on your device.",
      downloadPrimary: "Download GuardNet Free",
      installGuideBtn: "See How It Works",
      trustPills: [
        "Runs right on your device",
        "Zero browsing history saved",
        "No ads ever",
      ],
      actionCard: {
        titleLead: "PROTECT YOURSELF",
        titleAccent: "STARTING TODAY",
        desc: "Set up once on Chrome, Firefox, Edge, Cốc Cốc, Brave, or Arc and browse, shop, and bank with greater peace of mind.",
        btnDownload: "Download & Setup",
        btnGuide: "PIN Lock & Family Filter",
        btnFeatures: "See All Shields",
        btnSecurity: "Privacy & Security",
      },
    },
    intro: {
      eyebrow: "FREE EXTENSION",
      titleLead: "PROTECTION",
      titleAccent: "AT YOUR FINGERTIPS",
      desc: "A clean control panel right in your toolbar lets you see any site’s safety score at a glance, toggle protection switches, and trust or block sites with a single click.",
      cta: "Install Now",
      highlights: [
        "No account required and zero intrusive ads",
        "Spots fake sites mimicking 88 familiar banks, e-wallets, and global services",
        "Offers 3 protection modes (Balanced, Family, High Security), 8 filters, and a private PIN lock",
      ],
      popupDemo: {
        domain: "vietcombank.com.vn",
        rescanLabel: "Check page again",
        lockLabel: "PIN Lock is protecting settings",
        verdictBadge: "Safe · 100/100",
        summary: "No threats found on this page · 3 blocked on this page",
        trustSite: "Trust Website",
        blockSite: "Block Website",
        controlsHeader: "QUICK PROTECTION",
        profileLabel: "Mode: Balanced",
        toggles: [
          { label: "Fake Site & Scam Shield", enabled: true },
          { label: "Ads & Tracker Blocker", enabled: true },
          { label: "Auto-Block Dangerous Sites", enabled: true },
        ],
        toggledOnText: "On",
        toggledOffText: "Off",
        scriptsLabel: "Ads & Trackers Blocked",
        scriptsValue: "1,248",
        threatsLabel: "Harmful Sites Stopped",
        threatsValue: "37",
        manageFilters: "Content Filters (8)",
        openConsole: "Open Settings",
      },
    },
    browsers: {
      heading: "Works smoothly on your favorite browsers",
      subheading:
        "Pick your browser below for simple step-by-step installation instructions",
      items: [
        { id: "chrome", name: "Google Chrome", tag: "Most popular" },
        { id: "firefox", name: "Mozilla Firefox", tag: "Open-source privacy" },
        { id: "edge", name: "Microsoft Edge", tag: "Built into Windows" },
        { id: "coccoc", name: "Cốc Cốc", tag: "Popular in Vietnam" },
        { id: "brave", name: "Brave", tag: "Built for privacy" },
        { id: "arc", name: "Arc Browser", tag: "Clean & modern" },
      ],
    },
    howItWorks: {
      eyebrow: "HOW IT WORKS",
      titleLead: "PEACE OF MIND IN",
      titleAccent: "EVERY CORNER",
      radarLabel: "3 ALERT LEVELS",
      desc: "Each time you visit a site, GuardNet quickly inspects its address, layout, and behavior directly on your computer and summarizes it into 3 clear alert levels.",
      cta: "View Setup Guide",
      levels: {
        safe: {
          label: "Safe",
          badge: "Level 1 · Safe",
          domainSample: "vietcombank.com.vn",
          headline: "Trusted website with no scam indicators",
          detail:
            "Browse comfortably as usual. Behind the scenes, GuardNet keeps clearing annoying ads, trackers, and hidden coin-mining scripts.",
          actionLabel: "Browse smoothly · Background shields stay active",
        },
        warning: {
          label: "Be Careful",
          badge: "Level 2 · Caution Advised",
          domainSample: "promo-reward.pages.dev",
          headline:
            "Unusual signals spotted — double check before entering personal info",
          detail:
            "When a page sits on a frequently abused free host, redirects oddly, or asks for sensitive inputs unexpectedly, GuardNet shows a gentle top banner reminding you to stay cautious.",
          actionLabel: "Shows a subtle top reminder bar while you browse",
        },
        danger: {
          label: "High Risk",
          badge: "Level 3 · Blocked",
          domainSample: "vcb-xacminh.xyz",
          headline:
            "Stops impersonation scams, password leaks, and blocked categories",
          detail:
            "GuardNet blocks the page immediately before you type passwords, OTP codes, or card numbers. If you truly need access, you can authorize a 15-minute temporary pass (PIN-protected when enabled).",
          actionLabel: "Blocked immediately · Passwords & downloads protected",
        },
      },
    },
    showcase: {
      eyebrow: "KEY CAPABILITIES",
      titleLead: "ONE EXTENSION",
      titleAccent: "COMPLETE PROTECTION",
      carouselLabel: "Explore GuardNet main protection features",
      prevSlide: "Previous feature",
      nextSlide: "Next feature",
      chooseSlide: "Choose a feature slide",
      slideOf: "Feature {n} of {total}",
      slides: [
        {
          id: "blocked",
          tabTitle: "Stop Fake Banking & Brand Portals",
          badge: "High Risk 94/100",
          domain: "vcb-xacminh.xyz",
          heading: "GuardNet stopped this page from opening",
          description:
            "Catches look-alike domains and fake login pages mimicking 88 banks, e-wallets, government portals, and popular global platforms before you type a password or OTP.",
          bullets: [
            "Recognizes genuine Google, Facebook, and Microsoft sign-in buttons so normal logins never break",
            "Explains clearly why a site was flagged right on the block screen",
          ],
          actionLabel: "Go Back to Safety",
          secondaryActionLabel: "Allow for 15 minutes",
          extraNote:
            "Includes a 15-minute temporary pass option whenever you truly need it.",
        },
        {
          id: "runtime",
          tabTitle: "Stop Secret Password Theft & Copy-Paste Traps",
          badge: "Instant Guard",
          domain: "Password Shield",
          heading:
            "Blocks pages from quietly stealing passwords or tricking your clipboard",
          description:
            "Even if a phishing site was created minutes ago and is not on any scam list yet, GuardNet watches for risky behavior right inside your browser.",
          bullets: [
            "Stops websites from secretly sending passwords or OTP codes to Telegram, Discord, or hidden collectors",
            'Blocks fake "Verify you are human" tricks that try to sneak harmful commands onto your clipboard',
          ],
          actionLabel: "Stopped before data leaves your page",
          extraNote:
            "Protects against brand-new scam links before scam lists catch up.",
        },
        {
          id: "downloads",
          tabTitle: "Check Downloads Before You Open Them",
          badge: "Download Guard",
          domain: "invoice.pdf.exe",
          heading:
            "Automatically pauses disguised documents and risky installers",
          description:
            "As soon as a download starts from an unfamiliar site, GuardNet checks the file and automatically pauses disguised traps (like invoice.pdf.exe) or risky installers.",
          bullets: [
            "Checks only fresh downloads as you click them — never replays old alerts when reopening your browser",
            "Automatically spares trusted official sites and files you export locally",
          ],
          actionLabel: "Paused safely with a clear alert",
          extraNote: "You always stay in control to cancel or keep any file.",
        },
        {
          id: "network",
          tabTitle: "Block Ads, Trackers & Refresh Threat Data Daily",
          badge: "865,000+ Known Threats",
          domain: "Updated Daily",
          heading:
            "Keeps pages cleaner while updating over 865,000 threat entries every day",
          description:
            "Blocks intrusive ads, activity trackers, and background coin miners automatically. Its database of 865,000+ harmful sites refreshes daily from 10 trusted Vietnamese & global safety lists.",
          bullets: [
            "Even on sites you mark as Trusted, known malicious script sources stay blocked automatically",
            "Only fetches public threat lists to your device — your visited URLs stay private",
          ],
          actionLabel: "Refreshed automatically every day",
          extraNote:
            'You can also click "Update Now" anytime inside Protection settings.',
        },
        {
          id: "family",
          tabTitle: "3 Protection Modes, 8 Family Filters & Keywords",
          badge: "Family & Kids",
          domain: "Settings → Blocking & Filters",
          heading: "Keep shared and family computers safe for everyone",
          description:
            "Pick Family mode to turn on 4 child-safe filters at once (Adult, Gambling, Violence, Drugs), or toggle any of the 8 categories and add blocked words that catch disguised spellings (like c.a.s.i.n.o).",
          bullets: [
            "Smart context checks avoid accidental blocks on news articles and school resources",
            "Separate lists let you manage Blocked Sites, Trusted Sites, and Keywords cleanly",
          ],
          categoryChips: [
            "Adult Content",
            "Gambling & Betting",
            "Social Media",
            "Gaming",
            "Video & Streaming",
            "Shopping",
            "Violence & Gore",
            "Drugs & Substances",
          ],
          actionLabel: "Flexible rules per household",
          extraNote: "Websites in your trusted list always take top priority.",
        },
        {
          id: "pin",
          tabTitle: "PIN Lock, Activity Log & Easy Backups",
          badge: "Private PIN Lock",
          domain: "Settings → Security Lock",
          heading:
            "Lock settings with a 4–6 digit PIN & browse paginated activity cleanly",
          description:
            "Stop kids or anyone sharing the PC from turning off shields or clearing blocked sites. Search, filter, and page through your last 200 alerts locally, or save a backup file anytime.",
          bullets: [
            "Always verifies your current PIN before changing it · 5-minute unlock window · Brief cooldown after 5 wrong tries · 16-character recovery code",
            "Choose exactly which actions require your PIN; exported backup files never include your PIN",
          ],
          actionLabel: "Stored 100% on your computer",
          extraNote:
            "Move your rules cleanly to another computer using a single backup file.",
        },
      ],
      cards: [
        {
          icon: "shieldAlert",
          title: "Guards Against 88 Brand Fakes",
          body: "Catches fake banking, e-wallet, and service login pages before you enter your password or OTP.",
          slideIndex: 0,
        },
        {
          icon: "terminal",
          title: "Stops Secret Credential Leaks",
          body: "Blocks websites from sneaking form data out or planting harmful commands on your clipboard.",
          slideIndex: 1,
        },
        {
          icon: "fileWarning",
          title: "Safe Real-Time Download Checks",
          body: "Auto-pauses disguised .pdf.exe files and untrusted installers as soon as downloads begin.",
          slideIndex: 2,
        },
        {
          icon: "database",
          title: "Cleaner Web & Daily Threat Updates",
          body: "Blocks ads and trackers while refreshing 865,000+ known scam sites daily from 10 Vietnamese & global sources.",
          slideIndex: 3,
        },
        {
          icon: "sliders",
          title: "3 Modes & 8 Family Filters",
          body: "Switch modes or filter entire categories and disguised keywords effortlessly while sparing news and study sites.",
          slideIndex: 4,
        },
        {
          icon: "lock",
          title: "PIN Lock & One-File Backups",
          body: "Protect settings with a 4–6 digit PIN, browse your last 200 local alerts by page, and export rules anytime.",
          slideIndex: 5,
        },
      ],
    },
    transparency: {
      eyebrow: "TRANSPARENT & VERIFIABLE",
      titleLead: "TRUST BUILT ON",
      titleAccent: "OPENNESS",
      desc: "No black boxes and no hidden tracking servers. Every line of GuardNet is open source on GitHub so anyone can verify how it keeps you safe.",
      githubCta: "Inspect Source on GitHub",
      ringValue: "100%",
      ringLabel: "Checked right inside your browser — nothing sent out",
      metrics: [
        { value: "0 data", label: "Browsing history uploaded" },
        { value: "88", label: "Banks & global brands shielded" },
        { value: "865,000+", label: "VN & global threat entries" },
        { value: "< 1 min", label: "Quick setup time" },
      ],
      closingEyebrow: "COMPLETELY FREE · ZERO ADS",
      closingLead: "PROTECT YOUR BROWSING",
      closingAccent: "STARTING TODAY",
      closingDownload: "Download & Setup",
      closingGuide: "View Source on GitHub",
    },
    faq: {
      heading: "Frequently asked questions",
      items: [
        {
          q: "Is GuardNet completely free and ad-free?",
          a: "Yes. GuardNet is free open-source software forever, with zero ads, zero tracking, and no account required.",
        },
        {
          q: "Is my browsing history ever sent anywhere?",
          a: "Never. All site checks, password guards, and family filters run directly on your computer. Only public lists of harmful websites are downloaded daily if auto-update is enabled.",
        },
        {
          q: "Where does GuardNet get its list of harmful websites, and is it safe?",
          a: "GuardNet combines 10 respected Vietnamese and global security lists every day (including Chống Lừa Đảo, VN Badsite Filter, CERT.PL, Phishing.Database, PhishDestroy, OpenPhish, URLhaus, Phishing Filter, Phishing.Army, and HaGeZi) and automatically verifies safety signatures before applying updates on your device.",
        },
        {
          q: "Which browsers support GuardNet?",
          a: "GuardNet works on desktop versions of Google Chrome, Mozilla Firefox (140+), Microsoft Edge, Cốc Cốc, Brave, and Arc Browser.",
        },
        {
          q: "Will updating erase my filters or PIN?",
          a: "No. GuardNet Settings even includes a built-in update button that automatically picks the right package for your browser (Chromium or Firefox). All your rules, trusted sites, and PIN stay intact, and you can export a backup file anytime.",
        },
        {
          q: "What happens if I forget my Security PIN?",
          a: 'When you create a 4–6 digit PIN, GuardNet gives you a single-use 16-character recovery code to keep safe. Click "Forgot PIN? Use Recovery Code" on the PIN prompt to unlock safely.',
        },
      ],
    },
    quickLinks: {
      heading: "Explore More",
      items: [
        { icon: "bookOpen", label: "Setup Guide", action: "download" },
        { icon: "refresh", label: "Releases", action: "releases" },
        {
          icon: "shieldCheck",
          label: "Privacy & Security",
          action: "security",
        },
        { icon: "github", label: "Open-Source License", action: "license" },
      ],
    },
    downloadPage: {
      backHome: "Back to Home",
      title: "Download & Install GuardNet",
      subtitle:
        "Download the official package from GitHub and add it to your browser in 4 simple steps.",
      downloadCardTitle: "GuardNet Desktop Browser Package",
      downloadCardMeta:
        "Free forever · No sign-up · Chrome, Firefox, Edge, Cốc Cốc, Brave & Arc",
      downloadBtn: "Download Latest .zip",
      downloadCardTitleFirefox: "GuardNet Package for Mozilla Firefox",
      downloadCardMetaFirefox:
        "Free forever · No sign-up · Built for Mozilla Firefox (140+)",
      downloadBtnFirefox: "Download Firefox (.zip)",
      releaseLink: "View Release Notes",
      sidebarTitle: "Choose browser or feature",
      sidebarLabel: "Installation guide navigation",
      copyBtn: "Copy URL",
      copiedBtn: "Copied",
      extensionsUrlLabel: "Extensions page URL:",
      modeTabs: {
        fresh: "First-time install",
        update: "Update existing",
      },
      topics: {
        chrome: {
          id: "chrome",
          label: "Google Chrome",
          shortDesc: "Most popular desktop browser",
          extensionUrl: "chrome://extensions",
          callout:
            "GuardNet is distributed directly from GitHub so everything stays open and transparent. Installing takes less than a minute in Google Chrome.",
          freshTitle: "4 steps to install GuardNet on Chrome",
          freshSteps: [
            'Click "Download Latest .zip" above to save the GuardNet archive to your computer.',
            "Unzip it into a permanent folder (for example, Documents\\GuardNet) and keep that folder where it is.",
            'Open chrome://extensions in a new tab and switch on "Developer mode" at the top right.',
            'Click "Load unpacked" and choose the unzipped GuardNet folder.',
          ],
          updateTitle: "Update GuardNet on Chrome",
          updateSteps: [
            "Open GuardNet Settings and use the built-in update button (or download the latest .zip above).",
            "Unzip and overwrite the files inside your existing GuardNet folder without removing the extension.",
            "Visit chrome://extensions and click the Reload icon on GuardNet.",
          ],
          tipsTitle: "Helpful next steps",
          tipsSteps: [
            "Click Chrome’s puzzle icon and Pin GuardNet to your toolbar to see live site safety scores.",
            'Open GuardNet Details and enable "Allow in Incognito" so private tabs stay protected too.',
            "Open GuardNet Settings to toggle the 8 family categories or set up a personal PIN lock.",
          ],
        },
        firefox: {
          id: "firefox",
          label: "Mozilla Firefox",
          shortDesc: "Open-source desktop browser (140+)",
          extensionUrl: "about:debugging#/runtime/this-firefox",
          callout:
            "GuardNet ships a dedicated package built specifically for Mozilla Firefox (140+). Every phishing shield, family filter, and PIN lock runs smoothly right on your device.",
          freshTitle: "4 steps to install GuardNet on Firefox",
          freshSteps: [
            'Click "Download Firefox (.zip)" above to save the dedicated Firefox package.',
            "Unzip the .zip file into a permanent folder (or keep the downloaded .zip ready).",
            "Open a new Firefox tab and go to about:debugging#/runtime/this-firefox.",
            'Click "Load Temporary Add-on..." and select manifest.json inside the unzipped folder (or select the .zip file directly).',
          ],
          updateTitle: "Update GuardNet on Firefox",
          updateSteps: [
            "Open GuardNet Settings to download the latest Firefox package (or download it above).",
            "Extract and overwrite your existing GuardNet folder.",
            'Open about:debugging#/runtime/this-firefox and click "Reload" on GuardNet (or install over the existing add-on in about:addons).',
          ],
          tipsTitle: "Tips for Firefox users",
          tipsSteps: [
            "Click Firefox’s puzzle icon on the toolbar and pin GuardNet for instant safety checks.",
            "Open about:addons → select GuardNet → allow running in Private Windows so private tabs stay protected.",
            "When loaded temporarily via about:debugging, you can quickly reload the file anytime after restarting Firefox.",
          ],
        },
        edge: {
          id: "edge",
          label: "Microsoft Edge",
          shortDesc: "Built into Windows 10 & 11",
          extensionUrl: "edge://extensions",
          callout:
            "Microsoft Edge follows the exact same 4 steps using edge://extensions, with the Developer mode switch usually on the left panel.",
          freshTitle: "4 steps to install GuardNet on Edge",
          freshSteps: [
            "Download the latest .zip archive using the button above.",
            "Unzip the folder into a permanent location on your PC.",
            'Open edge://extensions and switch on "Developer mode".',
            'Click "Load unpacked" and select the unzipped GuardNet folder.',
          ],
          updateTitle: "Update GuardNet on Edge",
          updateSteps: [
            "Download the newer .zip package from Settings or above.",
            "Unzip and overwrite your existing GuardNet folder.",
            "Visit edge://extensions and click Reload on GuardNet.",
          ],
          tipsTitle: "Tips for Edge users",
          tipsSteps: [
            "Pin GuardNet to the toolbar from Edge’s Extensions menu.",
            'Turn on "Allow in InPrivate" under extension Details if desired.',
            "Set a PIN inside GuardNet Settings on shared family PCs.",
          ],
        },
        coccoc: {
          id: "coccoc",
          label: "Cốc Cốc",
          shortDesc: "Popular desktop browser in Vietnam",
          extensionUrl: "coccoc://extensions",
          callout:
            "Cốc Cốc works seamlessly with GuardNet, protecting users from fake Vietnamese bank pages, e-wallet scams, and disguised downloads.",
          freshTitle: "4 steps to install GuardNet on Cốc Cốc",
          freshSteps: [
            'Click "Download Latest .zip" above to download the official release.',
            "Unzip the archive into a permanent folder.",
            'Open coccoc://extensions and switch on "Developer mode" at the top right.',
            'Click "Load unpacked" and select the unzipped folder.',
          ],
          updateTitle: "Update GuardNet on Cốc Cốc",
          updateSteps: [
            "Download the newest .zip archive.",
            "Extract over your existing GuardNet folder.",
            "Open coccoc://extensions and click Reload on GuardNet.",
          ],
          tipsTitle: "Recommended setup",
          tipsSteps: [
            "Pin GuardNet to the toolbar for quick safety checks.",
            "Enable Incognito protection under extension Details.",
            "Keep daily threat list updates enabled inside Protection settings.",
          ],
        },
        brave: {
          id: "brave",
          label: "Brave",
          shortDesc: "Privacy-oriented desktop browser",
          extensionUrl: "brave://extensions",
          callout:
            "GuardNet pairs cleanly with Brave to add phishing checks for 88 brands, secret password-leak blocking, and 8 family content categories.",
          freshTitle: "4 steps to install GuardNet on Brave",
          freshSteps: [
            "Download the latest GuardNet .zip archive above.",
            "Unzip it into a permanent folder.",
            'Visit brave://extensions and toggle "Developer mode" on.',
            'Click "Load unpacked" and pick the unzipped folder.',
          ],
          updateTitle: "Update GuardNet on Brave",
          updateSteps: [
            "Download the latest .zip release.",
            "Overwrite your existing GuardNet folder with the unzipped files.",
            "Open brave://extensions and click Reload on GuardNet.",
          ],
          tipsTitle: "Brave setup tips",
          tipsSteps: [
            "Pin GuardNet to your toolbar to see blocked trackers or check any page again anytime.",
            'Enable "Allow in Private" inside Details if needed.',
            "Export a settings backup file anytime if moving to another PC.",
          ],
        },
        arc: {
          id: "arc",
          label: "Arc Browser",
          shortDesc: "Clean browser for macOS & Windows",
          extensionUrl: "arc://extensions",
          callout:
            "Arc supports standard browser extensions right through arc://extensions.",
          freshTitle: "4 steps to install GuardNet on Arc",
          freshSteps: [
            "Download the latest .zip package above.",
            "Unzip it into a permanent folder.",
            'Open arc://extensions from the command bar and enable "Developer mode".',
            'Click "Load unpacked" and choose the unzipped GuardNet folder.',
          ],
          updateTitle: "Update GuardNet on Arc",
          updateSteps: [
            "Download the newest .zip archive.",
            "Extract over your existing GuardNet folder.",
            "Open arc://extensions and click Reload.",
          ],
          tipsTitle: "Arc tips",
          tipsSteps: [
            "Open GuardNet’s Popup from Arc’s Extensions menu on the address bar.",
            'Enable "Allow in Incognito" inside Details if needed.',
            "Set a 4–6 digit PIN in GuardNet Settings to protect your filters.",
          ],
        },
        update: {
          id: "update",
          label: "Updates & Backups",
          shortDesc: "Keep your filters and PIN intact",
          callout:
            "Whenever a new release arrives, GuardNet lets you know right inside Settings with a safe download button. Unzipping over the same folder preserves every rule and PIN.",
          freshTitle: "How to update safely without losing settings",
          freshSteps: [
            "Open GuardNet Settings → App Updates and click the update download button (or download the latest .zip above).",
            "Unzip and overwrite files inside your existing GuardNet folder — never click Remove before updating.",
            'Open your browser’s extensions page (or click "Open Extensions Page" in Settings) and click Reload.',
            "Confirm the updated version number appears — all filters and your PIN stay intact.",
          ],
          tipsTitle: "Easy backups across devices",
          tipsSteps: [
            'Go to Settings → Backup & Restore ("Export Settings") anytime to save your rules and trusted sites to one file.',
            "For safety, your PIN and local browsing alerts are never included in exported files.",
            'On a new computer, click "Import Settings" to bring back your configuration in seconds.',
          ],
        },
        pin: {
          id: "pin",
          label: "PIN Lock & Family Filter",
          shortDesc: "Protect kids and shared computers",
          callout:
            "Family categories and PIN protection work completely locally on your computer so nobody can quietly turn off shields or open blocked websites.",
          freshTitle: "Set up family filters & a 4–6 digit PIN",
          freshSteps: [
            "Open GuardNet → Open Settings → Blocking & Filters to turn on any of the 8 categories or add custom blocked keywords.",
            'Go to Settings → Security Lock (PIN), click "Set Up PIN", and enter a 4–6 digit PIN.',
            "Write down the 16-character recovery code shown once in case you ever forget your PIN.",
            "Choose which actions require a PIN: turning off protection, editing filters, 15-minute temporary passes, or clearing history.",
          ],
          tipsTitle: "How the PIN lock behaves",
          tipsSteps: [
            "Each correct PIN unlock keeps settings open for 5 minutes so you can make changes smoothly, or click Lock Now anytime.",
            "Five wrong PIN guesses trigger a brief cooldown to stop guessing.",
            "Enable Incognito access in your browser’s extension Details so private windows remain filtered too.",
          ],
        },
      },
      resourcesTitle: "Community & Official GuardNet Links",
      resources: [
        { icon: "discord", label: "Join GuardNet Discord", action: "discord" },
        { icon: "github", label: "GitHub Repository", action: "github" },
        { icon: "refresh", label: "All Releases", action: "releases" },
        { icon: "bug", label: "GitHub Issues", action: "issues" },
        { icon: "shieldCheck", label: "Security Policy", action: "security" },
      ],
    },
    footer: {
      brandSubtitle: "Safe & Private",
      socialLabels: {
        discord: "GuardNet Discord",
        github: "GitHub Repository",
        releases: "Releases",
        security: "Security Policy",
        issues: "GitHub Issues",
      },
      tagline:
        "Free open-source browser extension keeping you and your family safer and private online every day.",
      projectNote: "Free forever · Zero ads · No browsing history collected.",
      colInfoTitle: "PROJECT INFO",
      colInfoRows: [
        {
          icon: "github",
          label: "SOURCE",
          value: "github.com/trchicuong/guardnet",
        },
        {
          icon: "shieldCheck",
          label: "PROTECTION",
          value: "Anti-phishing, password guard, family filters & PIN lock",
        },
        {
          icon: "eyeOff",
          label: "PRIVACY",
          value: "100% runs on your device · 0 history uploaded",
        },
        {
          icon: "globe",
          label: "BROWSERS",
          value: "Chrome, Firefox, Edge, Cốc Cốc, Brave, Arc",
        },
      ],
      quickNavTitle: "QUICK NAVIGATION",
      quickNav: [
        { label: "Home", target: { type: "home" } },
        {
          label: "How it works",
          target: { type: "home", section: "how-it-works" },
        },
        {
          label: "Protection features",
          target: { type: "home", section: "showcase" },
        },
        {
          label: "Install guide",
          target: { type: "download", topic: "chrome" },
        },
        {
          label: "PIN lock & family filter",
          target: { type: "download", topic: "pin" },
        },
        { label: "FAQ", target: { type: "home", section: "faq" } },
      ],
      reportCard: {
        title: "Spotted a scam site or need help?",
        desc: "Reach out directly on GuardNet Discord (fastest) or open an issue on GitHub.",
        ctaDiscord: "Report on Discord",
        ctaGithub: "GitHub Issues",
      },
      copyright: "Copyright © GuardNet Contributors",
      privacyNote: "Official free release on GitHub · MIT License",
    },
  },
};
