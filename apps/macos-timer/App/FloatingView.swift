import SwiftUI

struct FloatingView: View {
    @EnvironmentObject var model: AppModel
    var onHide: () -> Void
    var onSettings: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            header
            Text(model.currentTitle ?? "할 일을 고르세요")
                .font(.system(size: 13, weight: .medium))
                .lineLimit(1)
                .truncationMode(.tail)
                .foregroundStyle(model.currentTitle == nil ? .secondary : .primary)
            TimelineView(.periodic(from: .now, by: 1)) { ctx in
                Text(model.bigNumber(at: ctx.date))
                    .font(.system(size: 38, weight: .semibold, design: .rounded).monospacedDigit())
                    .foregroundStyle(model.pomodoroDisplay.phase == .break ? Color.green : Color.primary)
            }
            controls
            if !model.isConfigured {
                Button("설정에서 API 키 입력…", action: onSettings)
                    .buttonStyle(.link).font(.caption)
            } else if let error = model.lastError {
                Text(error).font(.caption2).foregroundStyle(.red).lineLimit(2)
            }
        }
        .padding(12)
        .frame(width: 280, alignment: .leading)
        .background(DragHandle())
        .background(BlurBackground())
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(.white.opacity(0.12)))
    }

    private var header: some View {
        HStack(spacing: 6) {
            Circle().fill(model.isTimerRunning || model.pomodoroDisplay != .none ? Color.brand : Color.secondary)
                .frame(width: 7, height: 7)
            Text(model.statusLabel)
                .font(.caption.weight(.semibold))
                .foregroundStyle(model.isExternalPomodoro ? .secondary : Color.brand)
            if model.isExternalPomodoro {
                Text("읽기 전용").font(.caption2).padding(.horizontal, 4)
                    .background(.secondary.opacity(0.2), in: Capsule())
            }
            Spacer()
            Picker("", selection: Binding(get: { model.mode }, set: { model.setMode($0) })) {
                ForEach(TimerMode.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .controlSize(.mini)
            .frame(width: 100)
            .disabled(model.isOwnedPomodoro)
            Button(action: onHide) { Image(systemName: "xmark") }
                .buttonStyle(.plain).foregroundStyle(.secondary).help("숨기기 (⌥⌘P)")
        }
    }

    private var controls: some View {
        HStack(spacing: 10) {
            Menu {
                if model.incompleteToday.isEmpty { Text("오늘 할 일이 없어요") }
                ForEach(model.incompleteToday) { task in
                    Button(task.title) { Task { await model.start(taskId: task.id) } }
                }
            } label: {
                Label("할 일", systemImage: "list.bullet")
            }
            .menuStyle(.borderlessButton)
            .fixedSize()
            .disabled(!model.isConfigured)
            Spacer()
            if model.mode == .pomodoro || model.isOwnedPomodoro {
                iconButton(model.isOwnedPomodoro ? "play.fill" : "play.fill", help: "뽀모도로 시작",
                           disabled: model.isOwnedPomodoro || model.isExternalPomodoro) {
                    await model.playPause()
                }
                iconButton("forward.end.fill", help: "다음 구간으로 건너뛰기", disabled: !model.isOwnedPomodoro) {
                    await model.skip()
                }
            } else {
                iconButton(model.isTimerRunning ? "pause.fill" : "play.fill",
                           help: model.isTimerRunning ? "일시정지" : "시작", disabled: model.isExternalPomodoro) {
                    await model.playPause()
                }
            }
            iconButton("stop.fill", help: "정지",
                       disabled: model.isExternalPomodoro || !(model.isOwnedPomodoro || model.isTimerRunning)) {
                await model.stop()
            }
        }
        .disabled(!model.isConfigured)
    }

    private func iconButton(_ symbol: String, help: String, disabled: Bool, action: @escaping () async -> Void) -> some View {
        Button { Task { await action() } } label: {
            Image(systemName: symbol).font(.system(size: 14, weight: .semibold)).frame(width: 26, height: 22)
        }
        .buttonStyle(.borderless)
        .foregroundStyle(disabled ? Color.secondary : Color.brand)
        .disabled(disabled)
        .help(help)
    }
}
