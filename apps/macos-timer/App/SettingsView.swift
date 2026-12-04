import ServiceManagement
import SwiftUI

struct SettingsView: View {
    @EnvironmentObject var model: AppModel
    @State private var serverURL = AppConfig.serverURLString
    @State private var apiKey = ""
    @State private var message: String?
    @State private var launchAtLogin = SMAppService.mainApp.status == .enabled

    var body: some View {
        Form {
            Section("서버") {
                TextField("서버 주소", text: $serverURL, prompt: Text(AppConfig.defaultServerURL))
                SecureField("API 키", text: $apiKey,
                            prompt: Text(model.hasKey ? "저장됨 (바꿀 때만 입력)" : "os_로 시작하는 키"))
                Text("API 키는 이 Mac의 Keychain에만 저장돼요. 필요한 권한: tasks:read, tasks:write")
                    .font(.caption).foregroundStyle(.secondary)
                HStack {
                    Button("저장") {
                        message = model.saveCredentials(serverURL: serverURL, apiKey: apiKey) ?? "저장했어요"
                        apiKey = ""
                    }
                    .keyboardShortcut(.defaultAction)
                    Button("연결 확인") { Task { message = await model.testConnection() } }
                    Spacer()
                    Button("키 삭제", role: .destructive) {
                        model.deleteKey()
                        message = "키를 지웠어요"
                    }
                    .disabled(!model.hasKey)
                }
                if let message { Text(message).font(.caption) }
            }
            Section("뽀모도로") {
                LabeledContent("집중 / 휴식", value: "\(model.settings.focusMins)분 / \(model.settings.breakMins)분")
                Text("길이는 웹 설정에서 바꿔요. 웹에서 시작한 뽀모도로는 여기서 읽기 전용으로 보여요.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("일반") {
                Toggle("로그인할 때 실행", isOn: $launchAtLogin)
                    .onChange(of: launchAtLogin) { _, on in
                        do {
                            if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
                        } catch {
                            message = "로그인 항목을 바꾸지 못했어요: \(error.localizedDescription)"
                        }
                    }
                LabeledContent("플로팅 보이기/숨기기", value: "⌥⌘P")
                LabeledContent("위젯 연결(App Group)", value: model.appGroupStatus)
                if let sync = model.lastSync {
                    LabeledContent("마지막 동기화", value: sync.formatted(date: .omitted, time: .standard))
                }
            }
        }
        .formStyle(.grouped)
        .frame(width: 460)
        .fixedSize(horizontal: false, vertical: true)
    }
}

/// 메뉴바 앱(LSUIElement)에서도 앞으로 오도록 설정 창을 직접 관리한다.
@MainActor
final class SettingsWindowController {
    private var window: NSWindow?
    private let model: AppModel

    init(model: AppModel) { self.model = model }

    func show() {
        if window == nil {
            let w = NSWindow(contentViewController: NSHostingController(rootView: SettingsView().environmentObject(model)))
            w.title = "HyCalendar 타이머 설정"
            w.styleMask = [.titled, .closable]
            w.isReleasedWhenClosed = false
            w.center()
            window = w
        }
        NSApp.activate(ignoringOtherApps: true)
        window?.makeKeyAndOrderFront(nil)
    }
}
