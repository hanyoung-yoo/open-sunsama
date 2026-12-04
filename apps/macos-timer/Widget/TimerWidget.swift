import AppIntents
import SwiftUI
import WidgetKit

private let brand = Color(red: 0xF9 / 255, green: 0x70 / 255, blue: 0x14 / 255)

struct TimerEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot?
}

struct TimerProvider: TimelineProvider {
    func placeholder(in context: Context) -> TimerEntry {
        var s = WidgetSnapshot()
        s.configured = true
        s.task = .init(id: "sample", title: "기획서 다듬기")
        s.mode = .pomodoro
        s.isRunning = true
        s.phase = "focus"
        s.phaseStart = Date()
        s.phaseEnd = Date().addingTimeInterval(25 * 60)
        s.today = [.init(id: "a", title: "메일 정리"), .init(id: "b", title: "리뷰 답장"), .init(id: "c", title: "운동")]
        return TimerEntry(date: Date(), snapshot: s)
    }

    func getSnapshot(in context: Context, completion: @escaping (TimerEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : TimerEntry(date: Date(), snapshot: WidgetSnapshot.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TimerEntry>) -> Void) {
        let now = Date()
        let snap = WidgetSnapshot.load()
        var entries = [TimerEntry(date: now, snapshot: snap)]
        var refresh = now.addingTimeInterval(15 * 60)
        // 구간이 끝나는 순간 카운트다운이 거꾸로 세지 않게 그 시각에 한 번 더 그린다.
        if let end = snap?.phaseEnd, end > now {
            var ended = snap
            ended?.isRunning = false
            entries.append(TimerEntry(date: end, snapshot: ended))
            refresh = min(refresh, end.addingTimeInterval(60))
        }
        completion(Timeline(entries: entries, policy: .after(refresh)))
    }
}

struct TimerWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TimerEntry

    var body: some View {
        Group {
            if let s = entry.snapshot, s.configured {
                if family == .systemMedium {
                    HStack(alignment: .top, spacing: 12) {
                        current(s)
                        Divider()
                        todayList(s)
                    }
                } else {
                    current(s)
                }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Image(systemName: "timer").foregroundStyle(brand)
                    Text("HyCalendar 타이머 앱을 실행하고 설정에서 API 키와 위젯 연결을 확인하세요")
                        .font(.caption)
                }
            }
        }
        .containerBackground(for: .widget) { Color(nsColor: .windowBackgroundColor) }
    }

    private func phaseLabel(_ s: WidgetSnapshot) -> String {
        switch s.mode {
        case .pomodoro: return s.phase == "break" ? "휴식" : "집중"
        case .externalPomodoro: return (s.phase == "break" ? "휴식" : "집중") + " · 웹"
        case .timer: return "기록 중"
        case .idle: return "대기"
        }
    }

    @ViewBuilder private func current(_ s: WidgetSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(phaseLabel(s)).font(.caption2.weight(.semibold)).foregroundStyle(brand)
            Text(s.task?.title ?? "할 일 없음")
                .font(.system(size: 13, weight: .medium)).lineLimit(2)
            Spacer(minLength: 0)
            timeView(s)
            HStack {
                if s.isRunning && s.mode != .externalPomodoro {
                    Button(intent: StopTimerIntent()) { Label("정지", systemImage: "stop.fill") }
                } else if let task = s.task, s.mode != .externalPomodoro {
                    Button(intent: StartTaskIntent(taskId: task.id)) { Label("시작", systemImage: "play.fill") }
                }
            }
            .font(.caption)
            .tint(brand)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder private func timeView(_ s: WidgetSnapshot) -> some View {
        let big = Font.system(size: 26, weight: .semibold, design: .rounded).monospacedDigit()
        if s.isRunning, let start = s.phaseStart, let end = s.phaseEnd, end > entry.date {
            Text(end, style: .timer).font(big)
            ProgressView(timerInterval: start...end, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                .tint(s.phase == "break" ? .green : brand)
        } else if s.phaseEnd != nil {
            Text("00:00").font(big)
        } else if s.isRunning, let ref = s.timerReference {
            Text(ref, style: .timer).font(big)
        } else {
            Text(TimerMath.format(s.elapsedSeconds)).font(big).foregroundStyle(.secondary)
        }
    }

    @ViewBuilder private func todayList(_ s: WidgetSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("오늘 할 일").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
            if s.today.isEmpty {
                Text("남은 할 일이 없어요").font(.caption).foregroundStyle(.secondary)
            }
            ForEach(s.today.prefix(3)) { task in
                HStack(spacing: 6) {
                    Button(intent: StartTaskIntent(taskId: task.id)) {
                        Image(systemName: "play.fill").font(.system(size: 9))
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(brand)
                    .disabled(s.mode == .externalPomodoro)
                    Text(task.title).font(.caption).lineLimit(1)
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct TimerWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: AppGroup.widgetKind, provider: TimerProvider()) { entry in
            TimerWidgetView(entry: entry)
        }
        .configurationDisplayName("HyCalendar 타이머")
        .description("지금 할 일과 타이머, 오늘 할 일을 바로 시작해요.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct HyCalendarTimerWidgets: WidgetBundle {
    var body: some Widget { TimerWidget() }
}
