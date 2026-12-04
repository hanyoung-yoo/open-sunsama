import AppKit
import SwiftUI

@main
struct HyCalendarTimerApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate

    var body: some Scene {
        MenuBarExtra {
            MenuBarContent()
                .environmentObject(delegate.model)
                .environmentObject(delegate.ui)
        } label: {
            Image(systemName: "timer")
        }
    }
}

/// 플로팅 패널·설정 창을 여닫는다.
@MainActor
final class UIController: ObservableObject {
    @Published private(set) var floatingVisible = AppConfig.floatingVisible
    private var panel: FloatingPanel?
    private let model: AppModel
    private lazy var settings = SettingsWindowController(model: model)

    init(model: AppModel) { self.model = model }

    func setFloating(_ visible: Bool) {
        if visible {
            if panel == nil {
                panel = FloatingPanel(rootView: FloatingView(
                    onHide: { [weak self] in self?.setFloating(false) },
                    onSettings: { [weak self] in self?.showSettings() }
                ).environmentObject(model))
            }
            panel?.orderFrontRegardless()
        } else {
            panel?.orderOut(nil)
        }
        floatingVisible = visible
        AppConfig.floatingVisible = visible
    }

    func toggleFloating() { setFloating(!floatingVisible) }

    func showSettings() { settings.show() }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let model = AppModel()
    lazy var ui = UIController(model: model)
    private var hotKey: HotKey?

    func applicationDidFinishLaunching(_ notification: Notification) {
        // 중복 실행 방지: 이미 떠 있으면 그쪽을 앞으로 하고 끝낸다.
        let me = ProcessInfo.processInfo.processIdentifier
        if let bundleId = Bundle.main.bundleIdentifier,
           NSRunningApplication.runningApplications(withBundleIdentifier: bundleId).contains(where: { $0.processIdentifier != me }) {
            NSApp.terminate(nil)
            return
        }
        Notifier.setUp()
        model.startup()
        hotKey = HotKey { [weak self] in self?.ui.toggleFloating() }
        ui.setFloating(AppConfig.floatingVisible)
        if !model.isConfigured { ui.showSettings() }
    }
}

struct MenuBarContent: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var ui: UIController

    var body: some View {
        Button(ui.floatingVisible ? "플로팅 숨기기" : "플로팅 보이기") { ui.toggleFloating() }
            .keyboardShortcut("p", modifiers: [.command, .option])
        Divider()
        Menu("오늘 할 일에서 시작 (\(model.mode.label))") {
            if model.incompleteToday.isEmpty { Text(model.isConfigured ? "오늘 할 일이 없어요" : "설정이 필요해요") }
            ForEach(model.incompleteToday) { task in
                Button(task.title) { Task { await model.start(taskId: task.id) } }
            }
        }
        .disabled(!model.isConfigured)
        Button("정지") { Task { await model.stop() } }
            .disabled(!(model.isOwnedPomodoro || model.isTimerRunning) || model.isExternalPomodoro)
        Picker("모드", selection: Binding(get: { model.mode }, set: { model.setMode($0) })) {
            ForEach(TimerMode.allCases) { Text($0.label).tag($0) }
        }
        .disabled(model.isOwnedPomodoro)
        Divider()
        Button("설정…") { ui.showSettings() }
            .keyboardShortcut(",")
        Button("종료") { NSApp.terminate(nil) }
            .keyboardShortcut("q")
    }
}
