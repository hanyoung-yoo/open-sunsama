import type { InstallPlatform } from "@/lib/pwa";

/** How one browser's "Add to Home Screen" flow looks, for the animated guide. */
export interface InstallGuide {
  /** Where the browser keeps its address bar and menu button. */
  toolbar: "top" | "bottom";
  menuIcon: "dots" | "kebab" | "share" | "burger";
  /** iOS opens a sheet from the bottom; Android drops a menu from the top. */
  menuStyle: "sheet" | "dropdown";
  menuItems: string[];
  target: string;
  confirm: { title: string; action: string; style: "ios" | "android" };
  steps: { text: string; detail?: string }[];
  /** Name of the menu button, for the step text and screen readers. */
  menuName: string;
}

const iosShareItems = ["복사", "즐겨찾기에 추가", "홈 화면에 추가", "페이지에서 찾기"];

const guides: Record<Exclude<InstallPlatform, "desktop">, InstallGuide> = {
  "ios-safari": {
    toolbar: "bottom",
    menuIcon: "dots",
    menuName: "···",
    menuStyle: "sheet",
    menuItems: iosShareItems,
    target: "홈 화면에 추가",
    confirm: { title: "홈 화면에 추가", action: "추가", style: "ios" },
    steps: [
      {
        text: "Safari 도구 막대에서 ···를 탭하세요",
        detail: "그다음 공유를 탭하세요. 오래된 iPhone에서는 공유 버튼을 바로 탭하세요.",
      },
      { text: "“홈 화면에 추가”를 탭하세요", detail: "보이지 않으면 목록을 아래로 스크롤하세요." },
      { text: "“추가”를 탭하세요", detail: "HyCalendar가 홈 화면에 추가돼요." },
    ],
  },
  "ios-chrome": {
    toolbar: "top",
    menuIcon: "share",
    menuName: "공유",
    menuStyle: "sheet",
    menuItems: iosShareItems,
    target: "홈 화면에 추가",
    confirm: { title: "홈 화면에 추가", action: "추가", style: "ios" },
    steps: [
      { text: "주소 표시줄의 공유를 탭하세요", detail: "오른쪽 위의 화살표가 있는 네모 아이콘이에요." },
      { text: "“홈 화면에 추가”를 탭하세요", detail: "보이지 않으면 목록을 아래로 스크롤하세요." },
      { text: "“추가”를 탭하세요", detail: "HyCalendar가 홈 화면에 추가돼요." },
    ],
  },
  "ios-other": {
    toolbar: "bottom",
    menuIcon: "share",
    menuName: "공유",
    menuStyle: "sheet",
    menuItems: iosShareItems,
    target: "홈 화면에 추가",
    confirm: { title: "홈 화면에 추가", action: "추가", style: "ios" },
    steps: [
      { text: "브라우저의 공유를 탭하세요", detail: "또는 이 페이지를 Safari에서 여세요." },
      { text: "“홈 화면에 추가”를 탭하세요" },
      { text: "“추가”를 탭하세요", detail: "HyCalendar가 홈 화면에 추가돼요." },
    ],
  },
  "android-chrome": {
    toolbar: "top",
    menuIcon: "kebab",
    menuName: "⋮",
    menuStyle: "dropdown",
    menuItems: ["새 탭", "방문 기록", "북마크", "홈 화면에 추가", "설정"],
    target: "홈 화면에 추가",
    confirm: { title: "앱 설치", action: "설치", style: "android" },
    steps: [
      { text: "오른쪽 위의 ⋮를 탭하세요", detail: "주소 표시줄 옆의 점 세 개 메뉴예요." },
      { text: "“홈 화면에 추가”를 탭하세요", detail: "기기에 따라 “앱 설치”로 표시돼요." },
      { text: "“설치”를 탭하세요", detail: "HyCalendar가 홈 화면에 추가돼요." },
    ],
  },
  "android-samsung": {
    toolbar: "bottom",
    menuIcon: "burger",
    menuName: "≡",
    menuStyle: "sheet",
    menuItems: ["북마크", "방문 기록", "페이지 추가 위치", "설정"],
    target: "페이지 추가 위치",
    confirm: { title: "홈 화면에 추가", action: "추가", style: "android" },
    steps: [
      { text: "하단 바의 ≡를 탭하세요" },
      { text: "“페이지 추가 위치” → “홈 화면”을 탭하세요" },
      { text: "“추가”를 탭하세요", detail: "HyCalendar가 홈 화면에 추가돼요." },
    ],
  },
  "android-firefox": {
    toolbar: "top",
    menuIcon: "kebab",
    menuName: "⋮",
    menuStyle: "dropdown",
    menuItems: ["새 탭", "방문 기록", "북마크", "앱을 홈 화면에 추가", "설정"],
    target: "앱을 홈 화면에 추가",
    confirm: { title: "홈 화면에 추가", action: "추가", style: "android" },
    steps: [
      { text: "주소 표시줄 옆의 ⋮를 탭하세요" },
      { text: "“앱을 홈 화면에 추가”를 탭하세요" },
      { text: "“추가”를 탭하세요", detail: "HyCalendar가 홈 화면에 추가돼요." },
    ],
  },
  "android-other": {
    toolbar: "top",
    menuIcon: "kebab",
    menuName: "⋮",
    menuStyle: "dropdown",
    menuItems: ["새 탭", "방문 기록", "북마크", "홈 화면에 추가", "설정"],
    target: "홈 화면에 추가",
    confirm: { title: "홈 화면에 추가", action: "추가", style: "android" },
    steps: [
      { text: "브라우저 메뉴를 여세요", detail: "보통 주소 표시줄 옆의 ⋮ 또는 ≡예요." },
      { text: "“홈 화면에 추가”를 탭하세요", detail: "또는 “앱 설치”를 선택하세요." },
      { text: "확인", detail: "HyCalendar가 홈 화면에 추가돼요." },
    ],
  },
};

export function installGuideFor(platform: InstallPlatform): InstallGuide {
  // Desktop visitors (e.g. the More menu on a narrow window) see the iPhone flow.
  return platform === "desktop" ? guides["ios-safari"] : guides[platform];
}
